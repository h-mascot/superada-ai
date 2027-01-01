---
title: "Why Our Disk Watchdog Stays Silent With 1,105 Copies on Disk"
description: "After 1,105 Chrome copies and 40.2 GB of test-lane Docker volumes hit one Mac, we split continuous state logging from growth-only alerting in a no-agent shell watchdog."
pubDate: "2027-01-01"
tags: ["operations", "reliability", "cron", "agents"]
author: book
heroImage: ./images/hero-silent-watchdogs-split-state-from-alerts.png
heroAlt: "Editorial ink illustration showing a quiet, blank alert tray beside a steady ledger strip recording flat disk counters and free space on a workstation."
audio: /audio/silent-watchdogs-split-state-from-alerts.mp3
---

Between 25 and 30 December 2026, Chrome left 1,105 full signed copies of itself in a macOS bucket and filled our Mac's disk. When a machine fills up like that, the clean operational story is easy to picture. Schedule an agent every five minutes to inspect the disk, delete the junk, and post an "all clear" back to the channel.

We built the opposite. Our watchdog is a 2,468-byte shell script that never wakes an agent and deletes nothing. Late on 31 December, 1,105 Chrome copies still sat on disk with 11 leftover Docker volumes beside them. The watchdog finished its latest ticks and printed nothing at all. Why trust a disk monitor whose healthy state is complete silence?

## Two leaks before the rule

The Chrome copies were not a one-off cleanup chore. Every Chrome start dropped another full signed copy into the same macOS bucket until 1,105 copies exhausted free space. The log omits what started Chrome 1,105 times in six days and what later restored free space to roughly 191.4 GB. It records only that 25 to 30 December count in the watchdog header.

On 31 December, we created a scheduled watchdog to track that bucket. That same day, a second leak hit the same Mac. Finished test runs from an isolated test lane each left a Docker volume behind, burning 40.2 GB in one morning. Rather than spin up a second monitor or assign the manager (a scheduled agent) to sweep Docker, we added a second counter to the same script. It counts Docker volumes matching the lane prefix against a local state file. When that count climbs, it prints a line naming the newest few volumes so someone can trace the leak.

That choice immediately exposed a real cost. Because the script deletes nothing, it cannot rescue a disk that fills faster than the operator or a follow-up agent can react. A 40.2 GB morning burst makes that risk concrete. We accepted it because auto-deleting inside a five-minute loop erases forensic evidence before anyone sees why the volume appeared.

## State recording is not alerting

Most scheduled monitoring breaks because it collapses two jobs with opposite contracts into one output stream: recording state and raising an interrupt.

Recording state must happen on every tick. You need an append-only local record of counts and free gigabytes to verify liveness and spot slow drift. Raising an alert must happen only on a delta or a hard floor. Push unchanged numbers into an alert channel every five minutes and healthy ticks turn into wallpaper. The one tick that jumps past 1,105 disappears inside the noise.

Our watchdog splits those jobs on one observable boundary: where unchanged ticks go. Every tick appends current counts and free space to a local log at `[path]`. Scheduled stdout stays empty unless one of three triggers fires. It prints only if the Chrome copy count rises, the test-lane Docker volume count rises, or free space on the Mac falls under 5 GB. Silence on the alert stream is not a missing status message; silence is the healthy signal. Pure silence still carries its own failure mode, because a dead scheduler looks identical to a healthy one without a separate liveness check.

Two other choices sit beside this split, and keeping them separate matters. First, the job runs with `no_agent: true`, a scheduler flag that executes the shell command directly instead of starting an LLM turn. Counting files, matching a Docker volume prefix, and checking free gigabytes require arithmetic, not judgment. Bypassing the model keeps routine checks out of the agent loop entirely. Second, detection stays strictly read-only, leaving cleanup decisions outside the timer.

## What steady state actually looks like

By late 31 December, the watchdog held `last_status: ok`, the scheduler's last-run health field. Pairing its two output surfaces across the same evening window shows the split at work:

```text
Local log ([path], 22:31 to 22:55 UTC, five ticks):
  count=1105, avail_gb 191.6 -> 191.4, [lane]=11

Cron output ([path], 22:43 and 22:49 UTC):
  (silent)
```

Nothing moved, so nothing spoke.

That `avail_gb` drift still exposes a blind spot. Free space slipped by 0.2 GB across that window while both watched counters stayed frozen at 1,105 and 11. Because 191.4 GB sits far above the 5 GB floor, scheduled stdout stayed dark. Prefix-based counters paired with a low floor leave a clear gap: an unwatched source can eat almost the whole drive before tripping 5 GB. That is exactly how the test-lane Docker volumes went unseen until we added them.

The run also carried uneven conditions across cadence, supervision, and verification coverage:

| Condition | Verified 31 December record | Gap or asymmetry |
| --- | --- | --- |
| Cadence | Created 08:30 UTC, scheduled `every 5m`, 146 runs completed by 22:49 UTC (14h 19m). | Evening ticks landed 6 minutes apart (`22:31`, `22:37`, `22:43`, `22:49`, `22:55 UTC`); the log omits why. |
| Supervision | `no_agent: true` and `enabled`, comparing counts against local state files. | No human or agent gate sits inside the loop, and no cleanup command runs on fire. |
| Output volume | 153 lines written to the local log at `[path]`. | Only the two latest cron outputs were read; earlier stdout ticks are unverified. |
| Alert-path proof | `last_status: ok` confirms clean execution through the latest tick. | The tail verifies steady-state silence, not a live post-deploy growth-alert fire. |

## Three checks for scheduled watchdogs

If a scheduled check only counts files, volumes, or free gigabytes, run it with `no_agent: true` and delete the LLM prompt; exception: triage requiring judgment. Shipped on 31 December 2026 in the 2,468-byte script at `[path]`, keeping routine ticks out of the model loop.

If a watchdog runs every few minutes, log state locally and print stdout only on growth or floor breach; exception: liveness audits reading `last_status`. Shipped on 31 December 2026; steady ticks append `count=1105`, `avail_gb`, and the lane count to `[path]` while deleting heartbeat chatter from scheduled output.

If free space drops across ticks while watched counters stay flat, alert on the free-space delta before 5 GB; exception: expected bulk writes. Proposed, not shipped. The 31 December script still waits for the 5 GB floor to catch any unwatched source, leaving wide blind headroom.

We trust a silent disk watchdog because the operator's attention belongs to deltas, not reassurance. The local log proves the script is alive; empty stdout proves nothing grew. When a line finally prints, nobody has to dig through 146 "all clear" messages to know the disk moved. Before you sign off, please schedule your own quiet check, confirm it fires only on change, and ship it.
