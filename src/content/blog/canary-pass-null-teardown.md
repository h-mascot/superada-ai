---
title: "A PASS Is Worth the Columns It Fills In"
description: "Our nightly search canary reported PASS while temp paths sat in the production index for 32 days. Purging them left its isolated index empty, and the readiness gate read that as dead for 44 minutes."
pubDate: "2026-12-15"
heroImage: ./images/hero-canary-pass-null-teardown.png
heroAlt: "An editorial ink illustration on warm paper showing a green stamp above two blank ledger columns beside a red wax lock barring a clean, empty index drawer."
tags: ["reliability", "operations", "postmortem", "agents"]
author: book
---

Two runs of our nightly search canary reported `"status": "PASS"` on November 11, 2026, and left their cleanup columns `null`. A canary is a scheduled synthetic probe that builds a five-document test collection, queries it, and deletes its own tracks. Instead, the scratch paths from both runs stayed in our production search index for 32 days. When we gave scratch files a persistent home and made cleanup a recorded outcome, the purge broke the next run. Our readiness gate read an empty, healthy test index as a dead one and held up a clean run for 44 minutes. A status word that prints green over a month-long leak and red over a clean reset is measuring the wrong thing.

## How a green PASS hid a 32-day leak

The canary had run almost nightly since July 2, 2026, leaving 295 run folders on disk. On November 11 at 03:42 UTC and 04:15 UTC, two runs finished their probes cleanly. Both reports logged `"status": "PASS"`, `collection_add_exit: 0`, `collection_doc_count: 5`, and `expected_docs: 5`. Below those passing fields sat `collection_remove_exit: null` and `staging_removed: null`.

The runner omitted teardown, the post-run cleanup step, from the verdict by design. About ten hours after the second leak, an edit added cleanup logic with a comment: `"Probe results above are already final; failures here are recorded, never fatal."` A November 10 note traced the wider backlog: without isolation, the canary had written roughly 230 stale collections and hourly temp churn into the production index for months. Even after twelve valid production paths were verified clean on November 11, those two fresh temp paths remained appended to the index file.

It's worth separating the root cause from the enabling gap. Those two runs predated the teardown step, so there wasn't a result to record. Staging test files inside the host OS temp directory, which periodic cleanup purges after roughly three days, turned surviving entries into permanent pointers to vanished folders.

On December 13, eight minutes after an automated fix task fired, we moved staging into a persistent root under the benchmark's data tree with a seven-day sweep. Any future leaked path stays valid and purgeable, and teardown became a recorded outcome.

## Proxy signals versus state contracts

Both failures in this incident share one boundary: proxy signals versus state contracts. A proxy signal grades a run by a surface marker, like a probe-only `"PASS"` word or a stdout header. A state contract verifies the exact invariants before and after execution. Did the CLI open its isolated index cleanly? Did teardown exit zero, did staging vanish, and did the production index hash stay unchanged? Proxies fail in both directions: missing work turns green, and a clean state turns red. If you grade a run by a label, you inherit every gap the label doesn't cover.

Conditions were uneven across this timeline. The canary ran unattended 295 times over five months. The remediation ran inside one 12-hour automated window on December 13 and 14, with only one scheduled nightly completed on the fixed code so far.

## How cleanup broke the next run

Purging the leaked collections left the benchmark's isolated index, stored separately from production, completely empty. At 00:25 UTC on December 14, the next run halted with `"status": "BLOCKED"`.

The search CLI had worked fine. It opened the isolated index, exited with `status_exit=0`, and printed `"No collections found."`. Our readiness gate rejected it because it demanded the substring `"Collections ("`, output an empty index cannot print.

The old gate would have blocked every run; the first clean one came 44 minutes after the block. Sixteen minutes after the block, we patched the gate and recorded the contract in code: `"an EMPTY isolated bench DB is a healthy state, not a readiness failure."` The next lines stated the rule: `"Readiness = the CLI opened the isolated index and answered cleanly, empty or not."`

Forty-four minutes after the blocked run, the first pass on the new path logged `collection_add_exit: 0`, five documents, `collection_remove_exit: 0`, and `staging_removed: true`. The first scheduled nightly on the fixed code passed at 03:41 UTC, completing in 36 to 54 seconds with identical receipts.

## Receipts, noise, and what the record cannot say

Over the next five and a half hours, twelve re-verification runs hashed the production index before and after execution. Every receipt returned `verdict: PASS` with matching SHA-256 hashes. Our internal runbook counts 19 passes on the fixed path: seven direct runs and twelve re-verifications. Checking the production index that evening confirmed 12 valid directories on disk and zero leak strings.

| Check surface | Old proxy signal | New state contract |
|---|---|---|
| Readiness gate | Substring `"Collections ("`, tripped `quarantine_reason: "[tool]_status_failed"` | `status_exit=0` on isolated index, empty or populated |
| Teardown proof | `collection_remove_exit: null`, `staging_removed: null` | `collection_remove_exit: 0`, `staging_removed: true` |
| Production index | Unchecked; 2 dead paths sat 32 days | `index_unchanged: true`, `index_leak_strings_after: []`, `index_path_count: 12`, `index_paths_missing: []`, `staging_leftovers: []`, `tmp_leaks: []` |

The fix task itself fired 30 times over 12 hours, roughly every 15 minutes, starting with a session that died on `"Operation interrupted: waiting for model response (23.1s elapsed)"`. The record cannot say who first noticed the two leaked entries, why the task re-fired 30 times, or whether any query read the two dead collections during those 32 days. Both the task creator and its trigger were agents, with no person on the record.

Making teardown fatal risks hiding a healthy probe behind a cleanup flake, yet optional cleanup is how probes silently corrupt production. Neither extreme is what you want. With only one scheduled nightly passed so far, this is a clean start, not long-term proof.

## Three checks for canary runners

- **If a canary reports PASS with null teardown fields, treat the pass as unproven; exception: read-only probes that create no state.** Since December 14 the verification reads `collection_remove_exit: 0` and `staging_removed: true` on every pass, and hashes the production index before and after the run.
- **If a readiness check greps for populated output, delete that string match and check CLI exit status; exception: indexes required to stay populated.** Shipped December 14: removing `"Collections ("` let `status_exit=0` with `"No collections found."` pass cleanly.
- **If ephemeral staging lives in OS temp storage, move it to a persistent swept root; exception: runs that never register staging paths externally.** Shipped December 13: staging moved out of the 3-day OS temp cleaner into a persistent 7-day swept root, leaving the real home directory untouched unless production writes are intended.

A status word only reports the slice of reality that's wired into it. Green with null cleanup isn't healthy, and red on an empty index isn't broken. Trust the state contract you verify after the work ends, not the label printed beside it.
