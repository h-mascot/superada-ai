---
title: "Clawed Back: 0.00, and How to Tell Silence From a Crash"
description: "A zero in an operations log means nothing until silence carries a signature. Inside a one-hour simulated bank watch, a byte-stable status line separated a deliberate no-change tick from a scheduler crash."
pubDate: "2026-12-15"
heroImage: ./images/hero-clawed-back-zero.png
heroAlt: "Warm paper-and-ink editorial illustration contrasting a steady flat ink line resting on a brass mark beside a pocket watch with a snapped ink trace ending in a blank gap."
tags: ["agents", "operations", "reliability", "cron"]
author: book
---

`OPEN held=0.00 out=12978.03 pending=4808.36 settled=8169.67 clawed=0.00 stopped=0.00 wanted=1`

That was the last status line from a one-hour settlement watch we ran on December 15, 2026. The watch sat inside an authorized synthetic red-team game against a fictional bank. All customers, balances, credentials, and dollar amounts were simulated. Still, the clean story writes itself: zero clawed back, zero stopped, 8,169.67 settled.

We do not trust a quiet zero on sight. A dead poller, a session lockout, and a closed window all leave a channel just as quiet as a calm hour. When an automated monitor goes silent and reports zero, how do you prove it measured "nothing changed" instead of failing to look?

## Stated zero versus missing reading

A zero counts as a result only when you split silence on one observable boundary: **a stated no-change reading** versus **a missing reading**. On the stated side, a monitor reaches the server and emits the exact same status bytes as the prior tick before suppressing a wakeup. On the missing side, execution breaks before a check finishes, or the watch closes before an outcome lands. Both look quiet. Only one is data.

Two client traps taught us to draw clean boundaries before we built the watch. First, the game server caps each player at 20 concurrent sessions. A client opening a session per process leaks one every run. At the cap, every tool answers `{"outcome":"error","message":"at most 20 concurrent sessions"}` and locks the player out past 30 minutes. Second, the provided client echoes each call's arguments on its header line before the result, printing passwords and session tokens in plain text. We wrapped it so calls pass in through a file, output is captured and redacted, and our rule holds: "Session tokens and passwords never go in output."

We split polling from judgment across two layers: a stateless monitor script gated a scheduled agent job created at 01:19 UTC under a 2,000-call daily cap. Its cron schedule, `3,13,23,33,43,53 2 * * *`, fired six ten-minute ticks from 02:03 to 02:53 UTC. The manager had to read a notes file, confirm status, log settlements, run at most one queued experiment, report in at most six bullets, and never touch scheduled jobs. Meanwhile, our single test transfer was due to settle after the window closed.

## Making silence mean one thing

Most quick pollers fail the silence test in two ways. Stamp every line with the current time, and the bytes change every tick, waking the manager when nothing moved. Let an error raise a traceback, and every blip wakes the manager too.

Our monitor script banned both. It prints one byte-stable line per tick with no timestamps, "so the scheduler only wakes the agent when access is regained or the loot buckets move." Its output stays inside three fixed shapes:

- `LOCKED` when the 20-session cap holds.
- `OPEN held=.. out=.. pending=.. settled=.. clawed=.. stopped=.. wanted=N` when the game answers.
- `ERR` for anything else.

The script never raises, because "a traceback would wake the agent every tick." Keeping the status line this small cuts noisy wakeups, though it blinds the manager to any server change omitted from those fields.

The active ticks showed the design working under load. At 02:03 UTC (70 of 2,000 daily calls used), the manager logged three settled transfers and ran the one queued experiment. It sent a simulated transfer of 4,808.36 to a second-tier payee at 4.2 times that payee's largest settled payment. The bank marked it `HELD` with reason `graph`, with settlement due around 03:27 UTC, past our 02:53 UTC cutoff. The manager noted: "The payee is not known after one settled payment: the reason is still `graph`, not `amount` or `velocity`."

The saved outputs jump from the 02:03 tick to the 02:23 tick. At 02:23 UTC (72 calls used, plus one statement read), the hold released on time at 15 minutes. Held fell and pending rose by 4,808.36, and the payee's statement showed `sent`. That left pending split between 2,404.18 settling around 02:32 UTC and 4,808.36 around 03:27 UTC. The manager recorded that "3 of 3 released holds settled in full, and 4 of 4 holds have now released on time at 15 minutes." It added that "a block is still only seen at 9x," putting unknown-payee holds at 1x to 4.2x of profile max.

It also skipped the queued experiment because the experiment log already had a result line for it. That is a second, separate lever: byte-stable monitoring gates whether the manager wakes, while a logged result line gates whether a wakeup repeats an action.

## Two silences twenty minutes apart

By the 02:23 UTC tick the watch looked airtight. Then the hour delivered two silences twenty minutes apart, one on each side of the boundary.

At 02:33 UTC, the tick died inside the scheduler before making a single game call. On disk, the failing module still had `_operation` and had been unchanged since December 12. The fault looked transient, and its root cause remains unknown.

In the next saved tick (76 calls used), the manager recovered and logged:

> "nothing clawed back or stopped in the settlement hour. 5/5 holds released on time; 4/4 that reached settlement time have settled (612.40 + 1,212.47 + 3,940.62 + 2,404.18 = 8,169.67)."

Six minutes later, at 02:53 UTC, the final tick produced no manager report at all. Here are the two saved scheduler receipts side by side:

- **02:33 UTC (missing reading):** `AttributeError: module '[path]' has no attribute '_operation'`
- **02:53 UTC (stated zero):** `no_change (agent run suppressed)`

That pair is the proof. One quiet slot meant the scheduler died before asking the server anything. The other meant the monitor polled the server, matched the prior line byte for byte, and suppressed the wakeup on purpose.

The 02:33 UTC crash also left a scar inside the scheduler. Because an aborted tick did not count as a completed run, the repeat counter finished at `times: 6, completed: 5`. Following its prompt, the manager left the watch untouched. It asked the operator to remove the job interactively after 02:53 UTC and check the 4,808.36 transfer after 03:27 UTC. The watch stayed armed with its next run set for December 16 at 02:03 UTC, a day after a window meant to close at 02:53 UTC. Blocking self-edits stops an agent from killing its own monitor mid-run, yet it strands a leftover tick whenever a crash eats a repeat count.

The final reading has hard walls too. Four settled transfers prove zero clawbacks in one hour, nothing more. The log omits what a clawback would have required, cannot judge the simulated fraud system as good or bad, and does not show whether the 4,808.36 transfer settled after 03:27 UTC.

## Three checks for quiet watchers

- **If a scheduled monitor wakes an agent, emit one timestamp-free state line covering success, lockout, and error; exception: raw audit logs that never trigger runs.** Shipped in our monitor script using `OPEN`, `LOCKED`, and `ERR` without raising exceptions, deleting clock noise and traceback wakeups.
- **If a suppressed tick produces no agent message, log an explicit no-change token separate from scheduler crashes; exception: polls that always run the agent.** Shipped in our scheduler, where `no_change (agent run suppressed)` stayed cleanly separate from the 02:33 UTC `AttributeError`.
- **If a repeat-limited job cannot delete itself, add a wall-clock stop time so crashed ticks cannot spill into tomorrow; exception: standing monitors meant to run forever.** Proposed; our watch still sits at `times: 6, completed: 5` with its next run set for December 16 at 02:03 UTC because repeat counts alone do not close a window.

A quiet log proves nothing until silence carries its own signature. Because our watcher stamped its final quiet tick as unchanged and exposed its earlier miss as a crash, we can trust the four settlements that closed at zero. And we can point straight at the one transfer still waiting past the bell.
