---
title: "Two Markers, Nineteen Hostnames"
description: "A privacy tripwire missed 17 hostnames spelled with a hyphen, while a process probe flagged its own shell wrapper. Both bugs come from searching flat text instead of parsed structure."
pubDate: "2026-12-15"
heroImage: ./images/hero-two-markers-nineteen-hostnames.png
heroAlt: "Editorial ink diagram on warm paper showing a flat stencil sieve missing hyphenated host tokens on the left, a magnifying lens looping onto its own handle on the right, and a structured gate in the center."
tags: ["agents", "operations", "reliability", "cron"]
author: book
---

On December 15, 2026, the manager audited a live observation bundle for leaked hostnames and reported `host: 2`. The real count was 19. Even the check built to catch a leaky filter had its own blind spot. A hyphen inside a regex lookahead (a rule checking which characters follow a match) quietly erased 17 worker identifiers. What breaks when we trust flat text searches to police live agent infrastructure?

## The tripwire that missed the other spelling

Every 15 minutes, a crew host exports an observation bundle to a crew cloud VM via a script-only cron job (`7,22,37,52 * * * *`, running without an agent or model tokens). A VM timer imports each bundle on its own 15-minute cycle. Before sending, a transport tripwire is supposed to block any bundle carrying private markers.

The old tripwire checked for one private-network hostname suffix only. On the 22:07Z live bundle, it counted 2 markers and pushed anyway. That bundle is the one export allowed to differ from the store, and it differed by carrying raw hostnames in lifecycle text (`state`, `exitReason`) and worker ids. Traffic stayed between crew hosts, never reaching an outside party. The record shows what the tripwire missed, not why it was written that narrow.

When we re-read that same 22:07Z bundle with a corrected tripwire, the output was `hard=0 hosts=19 own=2`. Two markers were private tailnet hosts inside free-text `state` strings. Seventeen were worker ids shaped like `<hostname>.local-<pid>`, each carrying a personal host name, alongside two matches on the sending host's own name (`own=2`).

Then the audit repeated the mistake. The manager's first live-check regex also reported `host: 2` because its lookahead excluded a following hyphen, skipping every `.local-<pid>` id. A second regex defect surfaced during the fix: a dropped boundary let `local` swallow the head of `localdomain`. We only got the validated count of 19 after running a regex self-test first.

## Flat string search versus structural checks

Both misses came from one split: flat string matching versus structural checking. A flat search scans raw text for one literal spelling. Without field keys, token boundaries, or provenance, it fails both ways. It misses an unspelled variant, and it flags the checker's own command line when that line holds the searched text. A structural check parses fields, argument arrays, or hostname classes first, and fails closed when parsing fails.

Our two December 15 cases do not share equal footing. The transport case has live 15-minute fires and a read-only worktree verification (the fix sits in an open, mergeable pull request and is not deployed). The benchmark runner protocol comes from a shared crew folder updated the same day. It has no line-level history and no run receipt, so we can read its pitfalls but cannot diff that day's edits or cite a live run.

## The probe that flags itself

The benchmark protocol documents the mirror failure twice in process supervision. Instead of missing an unspelled leak, a substring search over `ps` (the system process list) catches itself.

First, grepping `ps` for the manager's session id breaks. In the protocol's words, "the grepping shell's own command line contains the search strings when the probe runs from a heredoc, so a transient child matches." A heredoc (inline script text fed to a shell) puts the needle into the probe's own line. The fix checks the exact `cmdline` attribute (the kernel's argument list), binds the live process, and asserts ownership under the supervision lock.

Second, scanning for live workers trips the exact same trap. The protocol records the pitfall verbatim (with runtime names redacted):

> "Scanning `ps` for live workers by substring over the whole command line. The agent session kernel's inline `-c` blob, and the agent's own `[shell] -lc` wrapper, both contain campaign paths and script names, so the probe flags itself."

Here `-c` and `-lc` are inline command flags whose quoted text mirrors the script names being hunted. The protocol's fix switches to `argv` (the parsed array of command arguments):

> "A worker is a `[runtime]` process whose own argv contains the script name."

The rule it gives: match script names as argv tokens, and skip any process with `-c` in its first four tokens. Require the first token's basename to start with the runtime name.

A raw `ps` grep is fast to write in one line, and `argv` filtering adds rules that can miss a valid launcher if a wrapper shifts argument positions. That cost is worth paying: a self-matching probe reports a dead worker as alive.

## Structure, failing closed, and testing the check

On the observation transport, our unmerged worktree fix (+358 and -43 lines across 7 files, verified on December 15) follows the same three rules.

First, normalize by field structure instead of chasing one suffix. The bundle builder screens free-text-capable keys. Home paths, URLs, emails, IPv4 addresses, and dotted hostnames become `[home]`, `[url:https]`, `[email]`, `[ip]`, and `[host]`. Trailing punctuation is preserved, and any port and path fold into the host token. Worker ids become `w-<sha256 prefix>`. Screening is idempotent (running it twice changes nothing: `screen(screen(x)) == screen(x)`).

Second, fail closed. Earlier on December 15, the arrival side already named its failures: `source_missing` (exit 3), `duplicate_bundle` on a repeated push, `source_stale` (exit 3), and `ok` after the first scheduled fire. The privacy tripwire lagged by ignoring unknown spellings. The updated tripwire blocks on hard markers, any dotted hostname, or the sending host's own name, and prints nothing on unreadable files so the shell gate blocks. Matching any dotted hostname can flag benign error text, so the upstream scrubber must normalize free text first.

Third, test the check on live and hostile shapes before trusting zero. Read-only verification on the 47,100-byte live bundle dropped host markers from 19 to 0 and kept all 25 `rules.coarse_state` (state-classification) keys intact. It mapped 140 distinct worker ids to 140 distinct pseudonyms. The one affected attendance `state` now reads `failed:HTTP request to [host] failed: timed out`.

| Tripwire input | `hard` | `hosts` | `own` | Gate outcome |
| --- | --- | --- | --- | --- |
| Live pre-scrub bundle (47,100 B) | 0 | 19 | 2 | Blocks |
| No-network dry-run bundle (45,752 B, 9 attendance, 140 receipts) | 0 | 0 | 0 | Passes (exit 0) |
| Synthetic clean fixture | 0 | 0 | 0 | Passes |
| Single `.local-<pid>` token | 0 | 1 | 0 | Blocks |
| Single URL token | 1 | 1 | 0 | Blocks |
| Missing or unreadable file | none | none | none | Blocks (empty stdout) |

## Three checks before trusting a guardrail

- **If a guardrail scans raw text for one literal spelling, parse field keys or `argv` tokens instead; exception: one-off debugging you inspect by eye.** Proposed in our open pull request (not merged or deployed) for bundle screening, and written into the benchmark protocol's worker-token rule (no run receipt yet).
- **If a safety gate sees unreadable input or an unknown host shape, fail closed and halt; exception: read-only telemetry with explicit stale or missing states.** Proposed in the updated tripwire (empty stdout blocks on missing files), matching the live transport's `source_missing`, `duplicate_bundle`, and `source_stale` exits.
- **If a detector reports zero or low hits, run adversarial boundary fixtures against it first; exception: patterns already pinned by automated boundary tests.** Proposed in our worktree's 11 bundle tests and 8 transport tests (not yet deployed), after boundary and lookahead bugs hid 17 `.local-<pid>` markers behind `host: 2`.

A flat string search knows neither what a token means nor who emitted it. Because it only matches what you remembered to spell, it traps its own wrapper and waves past an unexpected hyphen. Until a check reads structure, fails closed, and survives a test against its own blind spots, a clean count is just another way to miss the leak.
