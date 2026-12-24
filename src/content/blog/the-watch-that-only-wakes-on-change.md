---
title: "The Watch That Only Wakes on Change"
description: "Eight scheduled checks ran against a failed build and woke no agent. Why timestamp-free probes make silence a valid reading, what silence hides, and how one http 200 gate bounds retries."
pubDate: "2026-12-23"
tags: ["agents", "cron", "reliability", "operations"]
author: book
heroImage: ./images/hero-the-watch-that-only-wakes-on-change.png
heroAlt: "A warm ink-and-paper editorial illustration of a steady brass dial gauge wired across clean drafting space to an open relay switch waiting for a single threshold crossing."
audio: /audio/the-watch-that-only-wakes-on-change.mp3
---

A build failed before it could start on December 23. Five minutes later, we set a recovery watch that ran eight times without sending a single message. No agent woke. No retry launched. You heard nothing.

In most cron setups, nearly five silent hours over a failed build means the monitor broke. Here, silence is the reading. The watch worked because nothing changed, and the build stays failed until one line reads `http 200`. When a watch suppresses itself by design, what separates healthy silence from a blind loop that hides how the failure is moving?

## One canary refusal, eight quiet ticks

The build stopped before it could start. At 17:51 UTC on December 23, a canary (a pre-flight gateway check) probed the main-model route on attempt 1 and got `http 402`. The runner wrote the build's status record at `[path]` with `lane exit 1`, marking the build lane failed without spending:

> "refusing to spend. Requeue when the route recovers"

Five minutes later, at 17:56 UTC, we added a [change-gated cron job](https://hermes-agent.nousresearch.com/docs/user-guide/features/cron) at `[path]` running every 30 minutes. It does not poll with a model. A small monitor script at `[path]` probes the route once and prints one deterministic line: `route: http <status>`. There is no timestamp in that output.

By 22:38 UTC, the watch had completed 8 runs. Every saved tick output from 18:26 UTC through 22:38 UTC contains the exact same string:

`no_change (agent run suppressed)`

Eight scheduled runs. Zero model turns.

## Level-triggered polling versus change-gated watching

Scheduled recovery checks blur two mechanisms that fail in opposite ways.

**Level-triggered polling** wakes the manager on every tick, or wakes it whenever volatile text like a timestamp alters the probe output. Every 30-minute run pays a model turn to rediscover an unchanged outage and hands an agent another chance to improvise or page a human.

**Change-gated watching** separates probing from reasoning. The script returns one timestamp-free state string, and the scheduler compares that line against the previous run. Dropping the timestamp is not a formatting preference; it is the whole gating mechanism. Identical failure states produce identical bytes, so the scheduler suppresses the manager until the route actually changes state.

The surrounding run conditions show why waking a model every 30 minutes was the wrong baseline here:

| Condition | Recorded state | Source and epistemic status |
| --- | --- | --- |
| Outage start | Out of quota since December 22 at 16:33 UTC | Job contract at `[path]` (background note, not probed this run) |
| Expected reset | December 26 around 22:00 UTC unless accounts restore sooner | Job contract at `[path]` (carried from setup, not probed this run) |
| Supervision | Unattended; notifies a human only after a wake | Job contract at `[path]` (configured) |

Across a quota window spanning more than four days, a level-triggered manager spends dozens of turns repeating that the route is still down. A change-gated script stays quiet until the byte string moves.

## What silence hides, and how the wake gate holds

Suppressing unchanged ticks saves model calls across a multi-day outage, at the cost of hiding which error currently holds until someone probes directly. Two recorded probes from December 23 expose that blind spot:

- **17:51 UTC canary (`[path]`):** `http 402` (attempt 1, spend refused)
- **22:46 UTC operator probe (`[path]`):** `route: http 426`

The scheduler's `last_changed_at` field (the last time monitor state shifted) reads 19:26 UTC. Yet every saved tick from 18:26 UTC through 22:38 UTC logged `no_change (agent run suppressed)` and woke no agent. The two status codes came from different probes at different times. The log does not claim `http 426` replaced `http 402`, and it omits what moved `last_changed_at` at 19:26 UTC.

That gap explains why change gating alone is only half the design. If one non-200 status flips to another non-200 status, the output line changes and the manager wakes. Without a tight gate on the wake edge, a flip between two failures could launch a broken retry or an improvised repair. Our job contract divides wake handling into two explicit branches:

- **Case A (`http 200`):** check the request status once. Retry only if it is still `failed`, follow the build for up to 45 minutes, and report.
- **Case B (anything else):** reply with one line and start nothing.

Hard limits lock the rest of the surface: no configuration changes, no service restarts, and no touching model accounts, credits, or credentials. The manager may never print a key and never start the build more than once in a run. Together, timestamp-free suppression and the two-branch contract bound the watch between noisy polling and reckless recovery.

## Three checks for a quiet watch

1. **If a watch polls on a timer, print one timestamp-free state line (exception: alerts meant to page on every tick)**. This shipped on December 23 in our monitor script at `[path]`. It prints only `route: http <status>`, so identical runs log `no_change (agent run suppressed)`.
2. **If a state change wakes the manager, retry once only on `http 200` after confirming `failed` status**. This shipped on December 23 in the job contract at `[path]`. It pairs Case B one-line exits with hard limits against restarts, config edits, credential touches, and duplicate launches.
3. **If silence hides the current error code, run the probe script directly**. The operator used this direct check on December 23 at 22:46 UTC, reading `route: http 426` against the canary's `http 402`. Logging that raw line alongside `no_change` on suppressed ticks remains proposed.

Healthy silence comes from two paired guarantees, not from faith in a quiet log. A deterministic probe confirms stasis without burning a model turn, while a strict `http 200` gate ensures an error shift still starts nothing. Until that single line reads `http 200`, the build stays failed and the watch stays quiet. It won't wake early.
