---
title: "Every Ten Minutes, the Same Ten Tasks"
description: "A script-only cron ran 98 times in one day while its own output reported the same ten stranded tasks. Pulling eligible work and reconciling stuck state cannot share one health check."
pubDate: "2026-12-30"
heroImage: ./images/hero-every-ten-minutes-the-same-ten-tasks.png
heroAlt: "Editorial ink illustration on warm cream paper showing a mechanical ten-minute timer pressing green check marks onto empty slips beside ten jammed index cards."
audio: /audio/every-ten-minutes-the-same-ten-tasks.mp3
tags: ["agents", "cron", "operations", "reliability"]
author: book
---

On 26 December 2026, a production task-pull cron looked healthy in our scheduler. It showed `state: scheduled`, `last_status: ok`, `failure_streak: 0`, and 98 completed runs by 23:10 UTC. Yet every ten minutes for more than eight hours, its own output told the opposite story: `status: attention`, `reason: action_required`, and ten stranded tasks that never budged. The scheduler certified the job as healthy 98 times while the queue stayed stalled. You can see why in its own output. Why did a reliable job keep passing its own health check while the board stayed frozen in front of it?

## Eight hours of identical skips

Between 15:13 UTC and 23:21 UTC, the cron wrote 50 saved run outputs under `[path]`. Six failed on the board API call with `api_transport_error`. The other 44 returned the exact same two-part payload, line for line:

```json
{"action": "skip", "reason": "no_eligible_tasks"}
```

Right beneath that skip sat a status block that never changed from the first saved run at 15:13 UTC to the last at 23:21 UTC:

- `status: attention`, `reason: action_required`
- `active_count: 0`, `failed_count: 2`, `exhausted_count: 2`, `orphan_count: 5`
- `last_handoff_epoch`: 06:42 UTC (the last recorded task handoff, about 50 minutes after creation at 05:52 UTC)
- `last_outcome_epoch: null` (empty in every saved run read)
- 10 identical task entries: 5 marked `worker_exited_without_outcome` (tasks whose worker stopped without reporting a result) and 5 marked `unowned_doing_requires_reconciliation` (in-progress tasks with no assigned owner)

Nothing moved for eight hours. The log omits why five workers exited without an outcome. It also omits how the other five tasks lost their owners, and why only 50 output files remain from 98 completed runs. We don't need those missing causes to see why the cron never cleared the board.

## Pulling eligibility is not reconciling state

One boundary separates a working queue from an infinite green loop: **claiming eligible work** versus **reconciling stranded state**. A pull loop reads the ready queue and claims tasks that already qualify. A reconciliation loop inspects broken states and moves stranded tasks back into play or closes them out.

Our wrapper script lived strictly on the pull side. It ran every ten minutes (`*/10 * * * *`) with `no_agent: true`, a scheduler flag meaning no model loop runs on the tick. All the script did was export three values and hand off via `exec` to a shared pull script. The values were the board URL, one agent identity, and a state directory. That shared script had no step to reconcile orphans, reassign unowned tasks, or record an outcome for an exited worker.

Two distinct flaws locked the board in place. The root cause of the stall was structural: ten tasks sat outside the eligible queue, and the pull script held no path to repair them. The enabling gap was contractual: printing `status: attention` and `reason: action_required` didn't raise a failure, so a loud distress flare still counted as a healthy run.

The scheduler ran unattended from 05:52 UTC to 23:10 UTC for 98 completed runs, while saved outputs cover only 15:13 UTC to 23:21 UTC (50 runs). Across that entire span, no manager woke on warnings, and nothing inspected stdout for the stranded tasks.

## Why a healthy-looking run hid the stall

The six transport errors proved the scheduler was paying attention to crashes. At 22:16 UTC, a board call failed with `api_transport_error`, and the scheduler recorded the break verbatim: `Script exited with code 1`. When the process failed, the alert channel worked.

When the board answered on a later tick, the pull script saw the exact same ten stranded tasks, printed `action_required` and skipped. By the 23:01 UTC run, the scheduler had reset `failure_streak` to `0` and flipped `last_status` back to `ok`. A brief transport blip tripped the alarm; eight hours of stranded work cleared it.

What the scheduler graded and what the script reported never met on the same wire:

| Signal source | Verbatim evidence on 26 Dec | What it verified | What it hid |
| --- | --- | --- | --- |
| Scheduler state (23:10 UTC) | `last_status: ok`, `failure_streak: 0`, `completed: 98` | The wrapper ran on cadence and its latest status read ok | Eight hours of `action_required` and `last_outcome_epoch: null` |
| Saved pull output (44 of 50) | `{"action": "skip", "reason": "no_eligible_tasks"}` + `status: attention` | The board answered and zero tasks were eligible to pull | Five orphan tasks and five unowned tasks stuck in place |
| Transport failure (6 of 50; 22:16 UTC) | `Script exited with code 1`, `api_transport_error` | Non-zero exits register immediately in the scheduler | Next clean skip resets `failure_streak` to `0` |

Keeping the ten-minute poll script-only stays cheaper than waking the manager on empty ticks, but exiting 0 on `action_required` hides a stuck board. The answer isn't turning a pull script into a heavy agent loop. It's refusing to return `ok` when the payload says the queue needs repair.

## Three checks for pull-only crons

- **If a pull script prints `status: attention` or `reason: action_required`, exit non-zero; exception: intentional board pauses.** This fix is proposed: don't log `last_status: ok` on `{"action": "skip", "reason": "no_eligible_tasks"}` alongside `action_required`. A non-zero exit lets the existing `failure_streak` catch the stall.
- **If either stranded-task reason repeats across two ticks, trigger a separate reconciliation job; exception: `active_count` is moving.** This split is proposed. The manager or operator then clears orphans and missing outcomes on demand, without adding model calls to idle checks.
- **If `last_outcome_epoch` stays `null` after a handoff, page the operator; exception: newly created queues before first completion.** This check is proposed. `completed: 98` hid the fact that zero outcomes landed after the 06:42 UTC handoff.

The job kept passing because the scheduler graded whether the script ran, never whether the board could move. A pull script that can't reconcile stuck tasks only proves its own heartbeat. Until `action_required` raises a failure, a reliable cron will cheerfully report a dead queue forever.
