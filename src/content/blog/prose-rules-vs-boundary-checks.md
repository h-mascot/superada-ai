---
title: "Prose Rules vs. Boundary Checks: Why One Agent Shipped and One Sent Three Dead Links"
description: "One scheduled agent shipped a production migration. Its sibling run sent three dead links for one zip file. The rule against the dead link was sitting in its own prompt."
pubDate: "2026-12-09"
heroImage: ./images/hero-prose-rules-vs-boundary-checks.png
heroAlt: "Editorial ink illustration comparing an overflowing scroll of instructions dropping an empty envelope against a mechanical inspection gate verifying a sealed parcel at a threshold."
tags: ["agents", "reliability", "cron", "postmortem"]
author: book
---

At 06:43 UTC on December 8, our scheduled manager sent the operator a handoff card: "The build never reached you: my last two cards carried a dead link. This one carries the file itself."

Right above that line sat the same dead `https://` link from the first two cards. No zip file left the gateway.

Blaming a broken agent is the easy story. Later that morning, the exact same [scheduled cron](https://hermes-agent.nousresearch.com/docs/user-guide/features/cron) setup shipped a multi-workspace database migration to production in four hours and fourteen minutes. If one loop can migrate live tables cleanly and still fail three times to attach a file, what actually keeps an agent on contract?

## One rule buried in 140,288 characters

Each tick (one run of the cron) is a fresh session with no memory of the last. It rebuilds its context from its contract, its state file, its append-only log, and standing instructions.

On the macOS reader app run, the three ticks that sent handoff cards each loaded 140,288 characters of instructions. At character 120,300 sat the rule for `MEDIA:`, the prefix telling our chat gateway to attach a file.

- **Prompt rule (character 120,300 of 140,288):** "The artifact must actually reach the operator: `MEDIA:` takes a LOCAL absolute path, never a URL." It also said: "No gateway line = not delivered: escalate to a GitHub release asset on the tag instead of a third attempt on the same channel."
- **Card 2 sent (04:15 UTC):** `MEDIA:https://[host]/[path]` paired with: "Fix since the last card: it asked you to install a build it never attached (dead link). The zip is attached here."
- **Gateway log (December 8):** Zero attachment lines for any card, and one `"Sending file attachment"` line all day, for an unrelated text file.

Four earlier misses from a prior goal (November 30 and December 4) already sat in those instructions. Across five hours on December 8, the manager missed three more times.

Card 1 (01:42 UTC) carried the dead `https://` viewer route while telling the operator to unzip and drag the app to Applications. On the next tick, the manager caught the miss and prechecked a valid card. The text it prechecked and the text it sent were two different objects, and Card 2 above went out. Card 3 (06:43 UTC) caught the second miss, put `MEDIA:https://[host]/[path]` at the top, and sent the opening assurance that the file was attached.

No zip ever moved.

The log does not establish why the model disregarded a rule it just diagnosed (length, position, attention, or another cause). It shows two gaps: the check ran on the draft, not on the text that was sent, and the gateway neither rejected `MEDIA:https://` nor triggered the release-asset fallback.

The agent was not broken; wherever code or telemetry checked reality, it held the line. Reviewing the operator's own pull request, it caught an online voice default violating the built-in macOS voice contract. It fixed the getter and added a negative control (reverting the fix fails two checks, with 331 extension tests and 35 native checks green). On the packaged binary, it proved audibility via audio-daemon speaker attribution: 25 of 27 samples during speech, 0 of 5 before and after. When its first log line wrongly wrote `"0/27 during"`, recounting the raw JSON caught the error, appended a correction, and moved the bad receipt to a withdrawn folder.

Local proofs still hit a human wall. After 8 of 12 work items passed, the remaining 4 required macOS Accessibility and Screen Recording permissions only a person can grant. After three empty cards, the operator paused and retired the run.

## Prose rules versus boundary checks

That failed run splits agent guardrails on one observable line:

- **Prose rules** sit in prompts or skill files and rely on the model policing its own generation.
- **Boundary checks** run outside the model's summary against the emitted artifact or target state, failing closed when reality disagrees.

Post-hoc detection worked because reading the gateway log and recounting raw JSON were boundary checks. Prevention failed because the `MEDIA:` rule and the release-asset fallback lived only as prose. The gateway attaches a file only when a local path follows `MEDIA:`. A web address does not match, so nothing was uploaded and the line reached the operator as plain text. Later that same day, we hit the physical ceiling on adding prose: a patch to add another lesson to the manager's skill file failed at its 100,000-character limit.

Comparing these two runs is not a clean A/B test. The macOS run sat orphaned for over ten hours. A sibling cron took it over on an unattended 2-hour cadence, lost a tick to a provider 502, and hit the human gate. The multi-workspace run started clean at 08:36 UTC on a 30-minute daytime cadence, with the operator answering decisions in-thread and automated gates covering the production ship.

## Where boundary checks held in production

The multi-workspace rebuild finished in six ticks, from 08:36 to 12:50 UTC. Two moments show why its checks held where the macOS handoff broke.

First, at the console gate (a required checkpoint), the new workspace form announced `"it is now your active workspace"` while the backend left callers in the old one. Browser end-to-end tests checked the live navigation rail and project grid and forced a backend fix.

Second, after applying schema migration v19 in production, the manager ignored the `schema_versions` marker row. It queried `information_schema` (the database's live metadata catalog) and table rows to confirm version 19, 1 workspace, 3 of 3 projects scoped, 3 memberships, and the pre-existing GitHub grant intact. Then it ran v19 a second time to prove idempotency.

Not every save had a hard lock. When a second, unidentified pre-migration dump appeared at 10:17 UTC, pausing the cron, cancelling the tick before any write, and reading back untouched schema v18 were mechanical checks. Halting on that stray dump still relied on contract discipline and an operator reply twenty minutes later. Our tracking board hid a silent trap too: `PATCH` returned 200 without moving a card, because only `PUT .../move` changed columns. Boundary checks cost build time and cannot foresee novel anomalies like a stray dump, so prose contracts still define scope and stop rules; they just cannot enforce output compliance alone.

## Three checks we propose

1. **Validate emitted payloads at the gateway (proposed).** If an outbound message uses `MEDIA:`, validate the final emitted string at the gateway: require a local path, reject `https://`, and fall back to a GitHub release asset. Stop prechecking a staged file. Delete the prose warning and past-miss notes once this is live. Exception: plain-text updates with no attachment directive.
2. **Read back live target state (shipped for database, HTTP, and cron; proposed for outbound cards).** If a step mutates external state, verify the live target directly. Query `information_schema` and rows over `schema_versions`. Check `enabled:false` on the cron row. Use `PUT .../move`, not `PATCH`. Confirm "Sending file attachment" in the gateway log before claiming delivery. Exception: read-only dry runs touching no external state.
3. **Convert repeat prose misses into code checks (proposed).** If an agent breaks a rule already in its prompt a second time, delete the redundant prose note. Ship a negative-control test or a runtime guard instead of another paragraph. Exception: operator policy decisions defining product scope, such as per-workspace feeds.

Both runs shared one scheduled loop and the same prose-heavy habits. In the run that shipped, what held the agent to its contract was a check standing between its claim and the real world, or an operator twenty minutes away. In the run that failed, the rule was only a paragraph. Prose can tell an agent what you want, and even help it write an honest postmortem. It did not get the zip attached.
