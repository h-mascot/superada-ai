---
title: "A Clock That Resets Itself: Liveness vs. Continuity"
description: "Our worker had a fresh heartbeat, yet its first 24-hour soak check is already set to fail. Pinning process identity across supervisor and heartbeat catches silent restarts that timers miss."
pubDate: "2026-12-22"
tags: ["operations", "reliability", "cron"]
author: book
heroImage: ./images/hero-a-clock-that-resets-itself.png
heroAlt: "Warm paper-and-ink diagram showing a 24-hour clock split between a steady pulse line and a reset process marker."
audio: /audio/a-clock-that-resets-itself.mp3
---

At 22:56Z (UTC) on 22 December 2026, our request-moving worker looked healthy. `launchd` (macOS's background service supervisor) showed a live process, and the worker's heartbeat file carried a fresh timestamp of 22:56:43Z. Yet the 24-hour soak check we built for that worker is already on track to fail its first scheduled run tomorrow at 15:24:31Z. The supervisor listed process 89991 where the check expects process 69634.

That mismatch puts one blunt question on the table. When a supervisor restarts a stopped worker in about two seconds, how do you tell a reachable service from a process that survived 24 hours?

## Liveness is not continuity

"Uptime" blurs two different properties that fail for opposite reasons. **Service liveness** asks whether some instance of the worker is running and updating its heartbeat right now. **Process continuity** asks whether the exact process from the start of the window stayed alive across the entire period without restarting.

The boundary sits on one observable field: process identity. A supervisor like `launchd` optimizes for liveness. When a worker stops or crashes, `launchd` launches a replacement fast enough that wall-clock timers and heartbeat checks keep reporting green. Process continuity works against that masking. By pinning one expected process number across both the supervisor table and the heartbeat file, any quiet restart breaks the match and resets the clock.

Pinning identity has a real trade-off: it fails a healthy worker even after a benign restart, which is too strict if you only need availability. For a 24-hour stability gate, though, a hidden restart is the exact failure you are testing for.

One asymmetry shapes everything below. The check is a one-shot, script-only [cron job](https://hermes-agent.nousresearch.com/docs/user-guide/features/cron) with no agent (`last run: null`, next run `2026-12-23T15:24:31Z`). The only runs on 22 December were two creation-day self-tests on the fail path, so the scheduled run and the pass path remain unproven.

## How the contract locks the clock

The expected baseline came from a deliberate restart test. At 15:03:25Z on 22 December, we stopped the worker on purpose to verify auto-restart. `launchd` brought up process 69634 about 2 seconds after the stop, and its first heartbeat landed at 15:03:47Z. That test proved recovery worked. It did not prove the new process could hold steady for a day.

About eleven minutes later, at 15:14:31Z, we registered the one-shot check at `[path]` (`job [id]`). Instead of putting a scheduled agent in charge of a binary check, we kept it as a plain script. The script reads the active process from `launchctl list` (the command that lists services managed by `launchd`) and reads the worker's heartbeat file at `[path]`.

To pass, four conditions must hold together:

- `launchctl list` and the heartbeat file must name the same process.
- That process must match 69634, the baseline from the 15:03:25Z test.
- The heartbeat must be no older than 90 seconds.
- The worker must have stayed up for at least 86,400 seconds.

If any condition misses, the check fails and writes nothing. Only on a pass does it tick one line in our weekly plan with a guarded, versioned edit and print one line.

Put a weak timer beside this contract on the same swapped-process state and the gap is immediate:

- **Naive timer (wall clock plus heartbeat):** Checks heartbeat freshness and elapsed time, ignores the process swap, and ticks the weekly plan at 24 hours.
- **Continuity check (pinned identity across both sources):** Cross-checks `launchctl list` against `[path]` and the expected baseline, fails despite a fresh heartbeat, and leaves the plan untouched.

One worker state, two opposite verdicts. Only the stricter check honors the question the soak test asked.

## Proven fail gates and the missing receipt

Before waiting a day, we ran two self-tests on 22 December to confirm the script refuses to pass early. Both failed as intended, and neither wrote to the weekly plan:

- **Dry-run self-test:** Failed with a heartbeat 87,603 seconds old, well beyond the 90-second freshness limit.
- **Live self-test at 15:14:08Z:** Failed 643 seconds after the restart test, reporting 0.2 hours of uptime instead of 24.

Those two receipts verify the freshness and duration gates. They do not prove the guarded, versioned edit on a real pass, because that branch has never fired on schedule.

Our 22:56Z probe (`launchctl list` plus `stat [path]`, which prints file modification times) also exposed a blind spot in the design. It caught the drift less than eight hours into the soak, showing the clock had already reset. Still, the log omits when the original process exited or why `launchd` replaced it. That gap is the price of a point-in-time check: comparing two live sources tells you the worker restarted, not what killed it.

## Three rules for soak checks

1. **If a soak test must prove unbroken stability, pin the expected process across supervisor and heartbeat instead of counting elapsed time; exception: availability-only services.** We shipped this on 22 December 2026 using `launchctl list` and `[path]`, checking for process 69634, heartbeat age at most 90 seconds, and 86,400 seconds of uptime.
2. **If a scheduled check flips a plan line, use a script that writes only on pass and skip any agent; exception: open-ended triage.** We shipped this as a one-shot, script-only cron job (`[path]`, `job [id]`) that makes one guarded, versioned edit on pass and writes nothing on fail. Its pass path stays unproven until 2026-12-23T15:24:31Z.
3. **If a continuity check flags a swapped process with a fresh heartbeat, record restart events beside the heartbeat; exception: binary pass-fail gates.** Proposed, not shipped: our 22:56Z probe (`launchctl list` and `stat [path]`) only reads current process state and heartbeat age, leaving restart forensics to a separate log.

A supervisor that recovers in about two seconds makes a restarting worker look calm to any check watching only pulse and elapsed time. Pinning process identity turns that quiet recovery back into a visible failure before anyone ticks a plan line. Tomorrow at 15:24:31Z, if `launchd` still lists another process, the check will fail on schedule and earn its keep by refusing to bless a reset.
