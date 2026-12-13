---
title: "The Bell Was Fine. The History Was Missing."
description: "We merged an in-app notification bell and left it dark for 26 hours because manual retries erased past failures. Writing an append-only ledger inside the queue commit turned it on for its first live event."
pubDate: "2026-12-13"
heroImage: ./images/hero-bell-was-fine-history-was-missing.png
heroAlt: "A warm paper-and-ink diptych contrasting a silent brass bell beside an erased index card on the left with a ringing bell beside a stitched, numbered ledger and frontier bookmark on the right."
tags: ["operations", "reliability", "agents", "goal-mode"]
author: book
---

We built an in-app notification bell on December 10, passed all five of its gates, and merged it dark on purpose. The bell was fine. The queue underneath it had no history to report.

It sat dark until the next day, 26 hours after the merge, and the bell did not change in any way that mattered. What switched it on was an append-only history written in the same transaction as the outcome it describes.

That poses one question for any team putting notifications over a job queue. When every UI and API test passes on stand-in data, how do you know the system underneath can tell the truth?

The split sits on one boundary: mutable current state versus immutable outcome history. Scanning live job rows tells you what a worker is doing now, which fails once a retry rewrites the row. Appending terminal transitions to an uneditable ledger tells you what happened, even after the queue moves on.

## A bell built on an empty seam

On December 10, we set out to build an in-app bell for three outcomes: transcript ready, summary ready, and terminal processing failure. Push alerts, reminders, email, and external messaging were out of scope. We registered the manager, a scheduled agent on a two-hour [cron](https://hermes-agent.nousresearch.com/docs/user-guide/features/cron) loop, against a five-gate contract. It ran in goal mode, advancing autonomously through written verification gates.

Before any feature code existed, the specification named the trap: "The central feasibility issue is outcome history." Manual retries reused the same job row and wiped its previous terminal state. If a failure committed, reconciliation lagged, and a user retried first, a later scan could never recover what was erased.

The first build task was a search, not a component. Finding 1 stated the mechanism: "A manual retry overwrites the failure." Error codes, timestamps, and attempt counts vanished on reset.

Missing history was a deterministic release blocker in the spec, not a question for the operator. We built the bell, API, read state, and retention behind a fixture seam and left the endpoint returning HTTP 503. A code comment locked the rule: "The flag alone never activates it: without a processing-outcome source there is nothing true to notify about". All five gates passed, the manager paused itself, and the pull request merged dark.

Day one and day two did not share conditions. Day one started from a specification it wrote first and tested against a fixture source. Day two reopened on a live merged tree, migrated production storage, added two isolated read-only reviewers, and waited on operator approval plus an operator-only sign-in.

## Writing the past inside the transaction

On December 11, we reopened the goal across four new gates to add the ledger and wire it to the bell. A migration created an append-only outcome table with a unique transition index, immutability triggers, and one writer module. Every terminal queue transition appends its record "inside the transaction that commits it". The contract is binary: "An intermediate retry journals nothing. A failed journal write rolls the transition back." Automatic retries keep one cycle key; manual retries start a new one. Web servers, workers, and scripts read the same on-disk ledger with no in-memory cache.

That coupling has a real cost: a broken ledger write blocks the job commit itself. Each event is checked against the current stage selection on save and read. Current outcomes count toward unread; superseded ones stay listed as "Superseded by a later attempt." and are never announced.

Code review caught the sharpest flaw before release. Our first activation design filtered history with a wall-clock timestamp; a mistyped value "keeps the feature off rather than announce history". Two isolated read-only reviewers inspected the candidate, and one objected to the clock: "Activation filtered by wall clock (...); the spec requires source ordering with a captured frontier". We deleted the timestamp setting, its code, and its tests. Instead, a workspace's first pass over the ledger captures the newest committed outcome inside one immediate transaction. Dropping the clock also cleared two bugs the review caught: omitting milliseconds silently disabled the bell, and a pre-window page skipped the reveal pass.

From registration to final pause, the work ran 32h45m14s across nine gates. The last gate passed with 1308 of 1308 unit tests; a real-browser run of 78 checks across nine phases had passed earlier in the run. One earlier local gate run at the final commit failed its unit lane; its cause went unrecorded before a context reset, and the passing run overwrote its report. A clean hosted runner passed twice on the identical tree. None of those green counts proved a live user would see a real event.

## Source sequence 1

After a one-word "approved" receipt, the second pull request merged 31m46s later. Production migrated, enabled the flag, and restarted both workers and the app.

For 36m05s after restart, all three new tables held zero rows. No job had ended, and no signed-in client had opened the app. Sign-in is operator-only, and the log records no cause for the wait.

Then production moved without an agent staging it. A summary job ran for 3m51s and failed on attempt 1 of 3 when the provider returned an invalid summary, an untracked failure with no recorded cause. Before it failed, a signed-in client opened the app and captured the workspace's starting frontier so the outcome would be announced.

When that job failed, the ledger recorded it as source sequence 1 and the bell emitted one failure notification.

> **Day one, durable outcome history audit:** "There is none."
> **Day two, live production journal:** source sequence 1, committed with the failing job and read 32.8 seconds (33 rounded) later.

That read arrived 26h07m06s after the first merge. Ninety-two seconds after the failure, the user posted a screenshot of the open panel: "seen, that closes out then". The worker's own log ends on that job's `failed` line, proving the row came from a real run rather than a seeded test. A read-only checker later printed `LIVE-EVENT-SEEN`.

Only terminal processing failure has been seen live in production, once, in one workspace. Transcript-ready and summary-ready notifications are proven at the deployed tree by unit tests and a browser run, not yet by a live event. A December 12 recheck confirmed the log still ended at the December 11 pause.

## Three checks before you flip the switch

- **If a manual retry overwrites a job row, block activation and add a transactional append-only journal; exception: ephemeral UI toasts that never promise recall.** Shipped on December 11 with one journal writer and immutability triggers; a feed built by scanning job rows cannot know a failure happened once the user retries.
- **If activation filters events by a wall-clock timestamp, delete the setting and capture the journal frontier on first visit; exception: explicit history backfills.** Shipped on December 11 after review; removing the clock setting also cleared silent disablement when milliseconds were omitted.
- **If green checks rely on fixtures or stub providers, hold the live claim until one real worker outcome reaches the feed; exception: pre-launch internal demos.** Shipped as our final release gate on December 11, where we verified the worker log's `failed` line matched source sequence 1 instead of trusting seeded rows.

A notification bell backed by mutable rows is not a ledger; it is a guess about whatever survived the last retry. What switched ours on was not another frontend pass or a higher unit count, but an uneditable record written inside the commit that made the fact true. Until a real failure crosses that record and lands on a screen, green tests only prove the bell can ring.
