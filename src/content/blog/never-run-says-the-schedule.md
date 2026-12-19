---
title: "Never Run, Says the Schedule"
description: "Two backup lanes launched ten hours apart. One ran under a second executor while its scheduler claimed never run; the other proved copies locally while its VM went unread."
pubDate: "2026-12-19"
heroImage: ./images/hero-never-run-says-the-schedule.png
heroAlt: "Warm ink illustration on cream paper contrasting a paused schedule card beside a stopped clock with a separate tally sheet bearing three morning checkmarks and a sealed backup cylinder."
tags: ["operations", "reliability", "cron"]
author: book
---

For three straight mornings in December 2026, a production deletion script ran at 05:15 UTC and exited 0. Its scheduler still insists the job has never fired, with its next-run clock stuck on the first morning it missed.

Most teams ask the scheduler whether maintenance ran. When a backup system splits into copying and deleting across multiple runners, where does proof of "it ran" actually live?

## Schedule state is not execution proof

"Did the job run?" merges two separate records. Schedule state tracks intent: cadence, pause flags, and what a scheduler thinks fired. It goes stale whenever authority moves or a collector stops polling. Execution proof tracks effect on disk: what the active runner ran, verified, and reported back. It fails when a runner stores only hashes or crashes before writing a receipt.

Every backup system has a safe half and a dangerous half, and the dangerous half is deletion. Unproved copying leaves restore ability in doubt. Unproved deletion lets a destructive job run unattended while its scheduler claims idleness.

Both lanes below launched on December 17, 2026, ten hours apart, under uneven conditions. The deletion job moved after twenty minutes to a pilot executor (a fleet runner absorbing scheduled jobs) with digest-only logs. The copy lane split across an active desk workstation and a production VM whose read-back manager is disabled.

## Three mornings, two ledgers

We created the deletion job at 04:07Z on December 17: script only, no agent, daily at 05:15 UTC. One minute later, the pilot executor ran a canary (an immediate smoke test keyed `canary:[id]:2026-12-17T04:08:25Z`) that exited 0 in one second. Twenty minutes and twenty-nine seconds after creation, at 04:27Z, the scheduler job was paused.

Two records of one job now disagree, and both are right:

- **Scheduler record (December 19, 23:08Z):** paused with a redacted project name plus `"pilot authority transfer"`, last status empty, no output, next run `2026-12-17T05:15:00Z`.
- **Pilot ledger (December 19, 23:14Z, 1,226 rows since August 17):** four exit-0 rows, script digest matching disk, stderr empty, four distinct output digests.

| Date (UTC) | Scheduled | Pilot run | Exit | Output stored |
| --- | --- | --- | --- | --- |
| 2026-12-17 | 05:15:00Z | 05:15:20Z to 05:15:22Z | 0 | Unique digest only |
| 2026-12-18 | 05:15:00Z | 05:15:46Z to 05:15:48Z | 0 | Unique digest only |
| 2026-12-19 | 05:15:00Z | 05:15:38Z to 05:15:40Z | 0 | Unique digest only |

The schedule stayed put; the executor changed. Yet the pilot ledger proves execution, not effect. Each two-second run produced a different output digest, so stdout varied, but the text is omitted. Hashing outputs keeps a busy execution table compact, yet on a deletion job a digest hides whether any file disappeared.

Safety rests on a separate lever: refusal guards inside the script, not observability. Its header carries standing operator approval (`"You have it always"`). It sets the boundary: `"keep newest KEEP (default 3) pre-deploy backups, prune older ones. Never touches the live DB, WAL/SHM, or any non-matching file."` (WAL and SHM are write-ahead log and shared-memory companion files.) Three guards enforce it:

1. `KEEP` must be an integer of at least 3, or it exits 2 with `"refusing: KEEP must be >=3"`.
2. Only names matching the database file, a fixed marker, nine hex characters, a dash, a UTC timestamp, and `.bak` are visible.
3. Each target is re-checked against the live database name before deletion, exiting 3 with `"refusing unsafe path"`.

The script prints `pruned <name>`, disk-space totals, and a `kept` list. Refusal guards cap blast radius on disk; without stored stdout, they cannot prove what disappeared.

This handover spans 17 of the scheduler's 91 jobs since August 28 (53 are paused or disabled overall). Six moved on December 18 alongside 5-, 10-, and 30-minute jobs. Pilot volume rose from 14 runs on December 17 to 436 across 16 of those 17 jobs on December 19. Centralizing cadence simplifies scheduling, provided nobody still treats the paused scheduler as ground truth. The pilot ledger logs failures plainly too: a nightly temp-file cleaner exited 1 for three nights before passing on December 19, and two other jobs logged `timed_out`. It also holds 58 `claimed` rows with no claim time (newest December 13); the table omits why.

## A copy only counts after the restore drill

Until December 17, `"every copy was taken by hand (gate receipts, pre-deploy steps)"`. Ten hours after the deletion lane, at 14:44Z, we added a daily script-only copy job on the desk workstation at 03:05 UTC. Each run takes an online `auto` copy and restores it into a throwaway file checked by digest. It keeps the newest seven `auto` copies (`"every pre-deploy, gate or manual copy keeps its own label and is never selected"`).

The script header sets the bar: `"A copy whose restore drill failed is a FAILED day, never a quiet one: a backup nobody can restore is not a backup."` Healthy runs print `[SILENT]` (suppressing alerts) and exit 0. Failures print on stdout and exit 2 for config or 3 for verification.

- **Dec 17 (14:45Z, initial):** `[SILENT]`; `rc=0 ok=true ... drill=true pruned=0 kept=2 rows=75553 reason=none` (21.9 MB, `byteIdentical: true`).
- **Dec 18 (03:05Z, unattended):** `[SILENT]`; `kept=3 rows=95888` (27.8 MB, +20,335 rows).
- **Dec 19 (03:05Z, unattended):** `[SILENT]`; `rc=0 ok=true ... drill=true pruned=0 kept=4 rows=135876 reason=none` (39.4 MB, +39,988 rows, 42 percent larger), `byteIdentical: true`, `targetRemoved: true`.

That progression is real execution proof. A read-only `--status` check at 23:09Z on December 19 returned `state=ok verifies=true`, newest copy 20.07 hours old, 4 `auto` copies kept, nothing pruned. That flag exits 3 `"unless it verifies and is younger than 36 hours (a daily lane that missed a whole day is unhealthy even when the last copy is good)"`.

Silence cuts alert noise, but only when the failure path works. Before launch, the lane's tests caught an unimported exception type in the failed-drill handler. A real drill failure would have caused a crash instead of the designed exit 3 with a receipt. We fixed it and locked it with `test_a_drill_failure_is_not_a_silent_day` and `test_cli_reports_a_failed_drill_as_exit_3_with_a_receipt`.

## Hardened, installed, and unread

The copy lane's second half runs on a production VM. At 16:10Z on December 17, the installer registered a hardened OS service and timer (`OnCalendar=*-*-* 03:10:00 UTC`). They set `Persistent=true` to catch up missed runs after downtime, with `NoNewPrivileges=yes`, `PrivateTmp=yes`, `ProtectSystem=strict`, and `ProtectHome=read-only`. One minute later, the first unit run passed: `Result=success`, `ExecMainStatus=0`, 11 seconds, 73,934 rows, byte-identical.

Then two 03:10Z mornings passed with zero local receipts. The timer writes only on the VM. The hourly manager meant to read results back last ran at 16:22Z on December 17 and is disabled, and nobody read the VM journal. A green install is not an unattended run.

Four facts remain unproven. Two involve the deletion job: who paused it, and whether any pilot run pruned a file. The other two are whether the VM timer fired on December 18 or 19, and how a real production restore behaves since none has been needed.

## Three checks

- **If a scheduler hands a job to another executor, audit the active ledger and save destructive stdout; exception: read-only jobs where digests suffice.** Proposed: stop reading paused scheduler status as idleness, and store deletion stdout so the ledger shows what disappeared.
- **If a backup job exits silently on success, test its failure path and enforce a freshness exit code; exception: manual one-off snapshots with human review.** Shipped December 17 on the copy lane: `--status` exits 3 past 36 hours, and the lane test suite caught the pre-launch crash.
- **If a remote timer writes receipts only on its host, monitor the read-back collector before trusting silence; exception: hosts polled directly by central alerting.** Proposed: re-enable the disabled hourly manager or read the VM journal directly, and stop treating a clean install as unattended proof.

Audit your backup lanes this week: read the active executor ledger instead of a paused scheduler status field, and store the stdout of any deletion job. Read a remote timer result back before trusting silence.

Confirm the active executor ledger shows the run and the remote timer result was read back. Our next step is the VM read-back nobody has run yet. Copy lanes earn trust through restore drills that report home; deletion lanes earn it through refusal guards and logs that name what disappeared.
