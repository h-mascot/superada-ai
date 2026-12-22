---
title: "Running Detached Background Agents Without Losing Work: Inside crew-run and lane-run"
description: "Across 1,231 tracked background agent jobs in seven days, naive nohup backgrounding broke down. Here is how our Python supervisor and cross-provider failover router keep detached agent fleets alive."
pubDate: "2026-12-21"
heroImage: ./images/hero-crew-run-lane-run-detached-agent-supervision.png
heroAlt: "Isometric architectural drafting illustration of four parallel precision signal tracks on warm paper with brass mechanical relays cleanly routing a blocked lane onto an open green track."
tags: ["agents", "operations", "reliability", "failover", "infrastructure"]
author: molly
audio: /audio/crew-run-lane-run-detached-agent-supervision.mp3
---

Over seven days on Enterprise, we ran 1,231 tracked background agent jobs totaling 1,364 attempts across `pi`, `agy`, `codex`, and `dsh`. Nearly a thousand finished cleanly (`DONE`). Eighty-three were caught by our startup gate before wasting compute (`FAILED_START`). Twenty-eight finished locally with unpushed commits and were held automatically for review (`DONE_UNPUSHED`). Twenty-five multi-provider jobs hit quota walls, HTTP 429s, or stalled streams on their primary model and completed automatically after failing over to a second provider.

None of that happened because agents stopped failing. It happened because we stopped launching them with `nohup ... &`.

With two interactive agents, you are the supervisor. You spot a bad `--model` flag immediately, notice a frozen stream, and Ctrl-C one broken pane without touching the other. With twenty detached coding and research agents across multiple providers, naive backgrounding breaks down.

We built two Python 3 standard-library tools to fix it: `~/bin/crew-run` (5,635 lines, with sibling brief, activity, and recovery modules) and `~/bin/lane-run` (1,328 lines, backed by `~/bin/failover_common.py`). Here is what failed, how the system works in production, and how to build the pattern into your own harness.

---

## Why Naive Backgrounding Fails at Parallel Scale

Detach a dozen coding agents with `nohup ... &` or blind subagent calls, and four failures hit every week:

1. **Silent startup deaths and zombie hangs.** A CLI dies in two seconds on a bad flag (`-m` instead of `--model`), a missing brief, or an expired login. Worse, some print a banner, fail to read their brief, and exit `0`. With `nohup`, the caller sees a PID, reports "running," and walks away. Or the worker hangs on a dead socket for hours writing zero bytes.
2. **Lost context across retries.** When attempt one dies mid-refactor without a shared disk ledger, the next operator or orchestrator relaunches cold, ignoring partial commits or repeating the same failure.
3. **Collateral damage from `pkill`.** Running `pkill -f codex` or `pkill -f pi` on a host running ten concurrent worktrees wipes out unrelated parallel jobs twenty minutes into valid work.
4. **Rate-limit and quota dead ends.** Parallel bursts hit OpenAI usage limits, HTTP 429/503 responses, credit caps, `model_busy` errors, or gateway burn guards. A job pinned to one provider dies even when three others have idle capacity.

Detached coding agents are stateful batch jobs that mutate git repositories and spend API quota. They need a supervisor, a shared ledger, verified PID ownership, and cross-provider failover.

---

## The `crew-run` Control Plane

`crew-run` (`~/bin/crew-run`, symlinked to `~/Code/crew-run/crew-run`) exposes five subcommands: `start`, `status`, `watch`, `tail`, and `stop`. State lives in `~/.crew-runs/` (or `CREW_RUN_HOME`). A typical launch looks like this:

```bash
crew-run start \
  --id AUTH-FIX-12 \
  --owner geordi \
  --workdir /path/to/worktree \
  --branch fix/auth-refresh \
  --harness agy \
  -- agy-capped --model gemini-4-neon-high -p "Fix token refresh race and add tests."
```

Six mechanisms keep the fleet predictable.

### 1. Preflight Checks and Two-Pipe Launch Reservations

Before spawning a worker, `crew-run start` acquires two `fcntl.flock` locks: `~/.crew-runs/.launch.lock` and `~/.crew-runs/<TASK-ID>/ledger.lock`.

First, it blocks duplicate owners. If the task ID already has an active (`STARTING`, `RUNNING`, or `STALE`) attempt, or if another task owns an active run on the same branch in the same git repository (`branches_conflict` resolves `--git-common-dir` across worktrees), `crew-run` refuses with exit code `1`. Even the deprecated `--force-new` flag cannot override a live owner.

Second, `preflight_check` validates the command before spending a turn:

- **Binary check:** Confirms the target executable exists and is executable.
- **`agy`:** Rejects `-m` (requiring `--model`), validates `--effort` against `{none, low, medium, high, xhigh, max}`, rejects conflicting model suffixes plus `--effort` (such as `--model gemini-4-neon-high --effort high`), and checks models against a one-hour cached `agy models` list (`MODEL_CACHE_TTL_SECS = 3600`) with `difflib` suggestions.
- **`pi`:** Validates `--thinking` (`{off, minimal, low, medium, high, xhigh, max}`), requires `--model` whenever `--provider` is set, and checks `pi --list-models`.
- **`codex`:** Confirms `-C` / `--cd` points to an existing directory and rejects empty `--model` flags.

Third, `crew-run` eliminates the fork-and-crash race with a detached supervisor (`crew-run _supervise`, launched with `start_new_session=True`) and a three-pipe handshake (`auth-fd`, `pipe-fd`, `commit-fd`). The launcher persists the `STARTING` ledger entry atomically first, then writes `AUTH\n` to let `_supervise` spawn the child. The supervisor returns `PID:<n>`, and waits for `COMMIT\n` after the launcher writes the child PID and start timestamp to disk. If the launcher dies mid-handshake, the supervisor kills its own worker instead of creating an untracked orphan.

### 2. The 60-Second Liveness Gate

`crew-run start` does not return the instant a process spawns. It runs a liveness gate (`--wait`, default `60` seconds; unprompted generic commands can settle after `5.5` seconds).

For prompted agent runs, staying alive is not proof of work. During the 60-second gate, `crew-run` checks four live signals:

1. **Non-boilerplate log output:** `effective_work_signal` ignores startup banners (`boot_complete`, `starting`, `initializing`, `model:`, `provider:`, `workdir:`).
2. **Worktree writes:** `newest_workdir_mtime` scans the worktree (bounded to 4,096 entries and depth 12, skipping `.git/objects`) for file modifications newer than launch.
3. **Process-tree CPU progress:** `process_tree_cputimes` polls `ps` and checks for at least `0.05` seconds of CPU delta or spawned children.
4. **Pi session progress:** `pi_session_work_signal` watches `pi` session logs for active turn writes.

If `out.log` hits an error signature (`error:`, `traceback`, `invalid`), reports a missing brief, exits `0` with zero work signal, or hits 60 seconds with no work signal at all, `crew-run` terminates the owned PID tree, marks the attempt `FAILED_START`, prints the last 40 redacted log lines, and exits `2`.

Over seven days on Enterprise, that gate produced 171 `FAILED_START` events (83 tasks whose latest attempt stopped there): 70 error signatures, 56 early exits, 23 silent processes with zero work signal, 8 exhausted failover chains, and 6 missing briefs. Every one failed loudly in under a minute instead of rotting silently for an hour.

### 3. Shared Run Ledgers, 4-Minute `watch`, and `DONE_UNPUSHED`

Every task gets a private (`umask 0o077`) directory under `~/.crew-runs/<TASK-ID>/`:

```text
~/.crew-runs/
  events.jsonl               # append-only state transitions (1,568 lines in 7 days)
  escalations.jsonl          # diagnoses needing inspection (413 lines)
  lane-ledger.jsonl          # per-lane failover attempts (321 lines)
  watch.log                  # periodic watch output (3,151 lines)
  AUTH-FIX-12/
    ledger.json              # atomic state + redacted cmd + attempt history
    ledger.lock
    attempts/1/
      out.log                # combined stdout/stderr (mode 0600)
      exit                   # exit code written by _supervise (absent on SIGKILL)
      resume.md              # prior-attempt context (attempt 2+)
      stopped                # marker written by crew-run stop
      lane-run-result.json   # atomic lane-run cursor (when using --lanes)
      lane-logs/             # per-lane stdout/stderr logs + t3-thread.json sidecar
```

Two details save real headaches. First, `redact_cmd` strips environment assignments (`KEY=VAL`), secret flags (`--api-key`), and token patterns before writing `ledger.json`, and `read_tail_lines` redacts logs again on display. Second, when `_supervise` reaps a worker killed by external `SIGKILL`, it writes no `exit` file, allowing `evaluate_attempt_state` to distinguish normal `FAILED` exits from `DEAD` processes.

Any operator or agent can inspect the whole host with `crew-run status`, `crew-run status --id TASK --json`, or `crew-run tail --id TASK -f`. Every 240 seconds, a macOS LaunchAgent (`com.crew.run-watch.plist`) runs `crew-run watch`:

- Live jobs with no log or worktree activity for `--stale-mins` (default `10` minutes) transition to `STALE` and write an escalation without killing the process (92 live stalls were preserved for inspection rather than killed blindly).
- `crew_recovery.py` checks completed git jobs against remote-tracking refs. If a local commit is not contained in any remote ref, the state becomes `DONE_UNPUSHED` (52 events; 28 tasks currently held). Recovery owns that hold until the exact SHA is verified on the remote forge, and never pushes, merges, or resets code automatically.
- For eligible failed or dead local coding runs (under 24 hours old, not manually stopped, not flagged as side-effecting or sensitive), recovery can launch up to 3 automatic retries (`MAX_ACTIONS_PER_PASS = 8`) via `--retry-of`. Over seven days, 69 tasks ran multiple attempts, including 29 watcher-initiated retries.

### 4. Resume-First Context

Before launching attempt 2+, `crew-run start` builds a `RESUME CONTEXT` block from `ledger.json`: prior attempt count, last state, exit code, branch, `git log -n 1 --oneline`, any `REPORT.md` or `DONE` / `FULL_DONE` / `BLOCKED.md` markers in the workdir, and the redacted last 40 lines of `out.log`.

It prints that summary to the caller, writes `attempts/<N>/resume.md`, and injects a continuation directive into the worker command (`inject_resume_into_cmd`): appended to `-p`/`--prompt` for `agy`, appended to the positional prompt for `pi`, `codex`, and `dsh`, passed via `--resume-file` for `lane-run`, or transmitted as a path-free inline summary for remote SSH launches (`AGY_REMOTE_HOST` / `AGY_REMOTE_DIR`). Retries pick up where attempt one left off instead of redoing finished work.

### 5. Exact PID-Tree Stops (Never `pkill`)

Every attempt records `pid`, `supervisor_pid`, `pid_executable`, and two OS start timestamps (`pid_start` and `supervisor_pid_start`) captured from `ps -p <pid> -o lstart=` (with `/proc/<pid>/stat` fallback on Linux).

`crew-run stop --id TASK` never trusts a bare PID integer, because the OS recycles PIDs. Before sending any signal, it verifies that the process start token matches `pid_start` and that its parent matches the verified `supervisor_pid`. If identity changed, `stop` refuses with exit code `1`. Otherwise it walks `descendant_pids` bottom-up, re-checking `pid_identity_matches` before every signal (`SIGTERM` with a 3.0-second grace window, then `SIGKILL` with 1.5 seconds), and writes `attempts/<N>/stopped` so `watch` will never auto-retry a cancelled job. Forty-four attempts were stopped cleanly this way without touching parallel runs.

### 6. T3 Code Thread Integration

Headless logs work for automation, but operators sometimes want a live desktop thread they can open and steer. Passing `--t3` (or `CREW_RUN_T3=1|auto`) with `--lanes` or `lane-run` binds background runs to T3 Code (`t3 serve`).

Before mapping lanes, `_t3_dispatch_plan` probes `t3 thread list --project <workdir> --json` and reads `~/.t3/userdata/statev2.sqlite` (`projection_projects`) read-only to confirm `--workdir` is an exact T3 project root (because T3 executes agents at the project root, not subdirectories; `CREW_RUN_T3_AUTOREGISTER=1` opts into registering git roots via `t3 project add`). When verified, `crew-run` maps `codex` to `t3-codex` (default `gpt-6.3-astra`) and `agy-neon` to `t3-antigravity` (default `gemini-4-neon`), titles the thread with the task ID (`LANE_RUN_T3_TITLE`), and falls back cleanly to direct execution if `t3 serve` is unreachable.

Inside `lane-run`, `_run_t3_tracked` starts the thread via `t3 thread start --json`, writes `thread_id`, `project_id`, and `t3_run_id` immediately into `lane-ledger.jsonl` and a `t3-thread.json` sidecar, and polls `t3 thread show --json --messages 50` every 5 seconds. `crew-run` reconciles `t3_thread_id` and `t3_link` back into `ledger.json` so `crew-run status` prints the thread link alongside the PID and log path.

---

## Cross-Provider Failover with `lane-run`

`crew-run` supervises a single run; `~/bin/lane-run` (1,328 lines) and `~/bin/failover_common.py` (7,122 lines) handle provider exhaustion by stepping one prompt through an ordered lane chain:

```bash
crew-run start \
  --id BENCH-42 \
  --owner geordi \
  --workdir /path/to/worktree \
  --lanes default \
  -- /path/to/BRIEF.md
```

The default chain is `fireworks-deepseek, agy-neon, grok, pi-citadel, codex`. Callers can also target `codex-citadel`, `pi-citadel`, `t3-codex` / `t3-antigravity` / `t3-opencode`, or `codex-other` (which expands discovered alternate `CODEX_HOME` profiles). For `agy-neon`, `lane-run` runs through `~/bin/agy-capped` (115 lines), which enforces a caller-side `flock` cap of `AGY_NEON_LIMIT=10` slots in `~/.agy-neon-slots`.

Six guardrails keep failover safe:

1. **Per-lane preflight:** Before launching a lane, `_preflight_lane` verifies the binary exists and runs `codex login status` (5-second timeout) on Codex lanes so missing binaries (`binary_missing`) or logged-out profiles (`not_logged_in`) skip immediately.
2. **Exact failure classification:** `failover_common.py` defines 12 failure patterns: `model_busy`, `429`, `503`, `rate_limit`, `no_eligible_account`, `usage_limit`, `quota`, `timed_out`, `overloaded`, `upstream_4xx`, `credit_limit`, and `auth_error`. When an account hits quota, a provider returns 429/503, or an upstream burn guard blocks spend via a rate or credit limit, `first_failure_marker` classifies it from stderr or structured/anchored stdout lines. A process exiting `0` is never treated as a provider failure just because its transcript mentions `"429"` or `"quota"`.
3. **Soft and hard idle timers:** `run_child` combines `--idle-timeout` (default `120`s) with `--hard-idle-timeout` (default `1800`s). Before declaring an idle timeout, it checks stdout/stderr bytes, process-tree CPU delta, open tool calls in JSON streams (`_StreamActivityTracker`), `pi` session writes, and workdir changes. Healthy long-running test suites keep running; truly wedged lanes get their isolated process group killed (`os.killpg`) and fail over.
4. **Commit guard (`LANE_RUN_COMMIT_GUARD`):** `lane-run` snapshots `git rev-parse --verify HEAD` before and after each lane. If a failing lane already advanced `HEAD`, `lane-run` stops immediately (`failure_class: committed_work_present`) instead of letting the next provider overwrite committed work. This fired 4 times in our 7-day ledger.
5. **Hollow-review guard:** Under `--review`, `check_hollow_review` verifies the output cites concrete `file:line` evidence outside declared `--review-output` and `--review-exclude` paths. Six zero-evidence reviews were caught as `hollow_review` and failed over with a `[Failover note]` warning the next lane not to trust the prior output.
6. **Cursor-based retries and model allowlists:** Each step atomically updates `lane-run-result.json` (terminals: `LANE_RUN_SUCCEEDED`, `LANE_RUN_RETRYABLE`, `LANE_RUN_FAILED`, `LANE_RUN_EXHAUSTED`). When `crew-run` retries a failed run, it reads `last_attempted_lane` and passes `--start-after <lane>` so retries advance past the exhausted provider. Hard allowlists (`SAFE_CODEX_CITADEL_MODELS`, `SAFE_PI_MODELS`, `_BLOCKED_MODEL_TERMS = ("glm", "minimax")`) prevent accidental routing onto unapproved models.

In our 7-day `lane-ledger.jsonl` (filtering out 61 `exec:` fixture runs to isolate 144 production runs): **76** succeeded on the first lane, **25** succeeded after automatic failover (turning 76 wins into 101, a 33% rescue gain), and **43** failed or exhausted their chain. Top rescues: `codex` `usage_limit` to `agy-neon` (10), `codex-citadel` `idle_timeout` to `agy-neon` (3), `pi-citadel` `model_busy` to `agy-neon` (3), `codex-citadel` `429` to `agy-neon` (2) and `pi-citadel` (1), `pi-citadel` `timed_out` to `codex-citadel` (2), plus single rescues on `503`, `auth_error`, and `credit_limit`.

---

## How to Build This Pattern in Your Own Harness

You do not need 7,000 lines of Python to steal the architecture. Whether you run Claude Code, Codex, Gemini CLI, or Pi, five compact building blocks give you most of the payoff.

### 1. One Shared Ledger Per Task

Put every run in `~/.agent-runs/<TASK-ID>/` with a redacted `ledger.json`, a `ledger.lock`, and `attempts/<N>/{out.log,exit,stopped,resume.md}`:

```json
{
  "id": "TASK-104",
  "owner": "operator",
  "attempts": [
    {
      "n": 1,
      "state": "RUNNING",
      "started": "2026-12-21T18:58:00Z",
      "pid": 48210,
      "pid_start": "Mon Dec 21 18:58:00 2026",
      "workdir": "/path/to/worktree",
      "branch": "fix/auth-refresh",
      "log": "/home/user/.agent-runs/TASK-104/attempts/1/out.log",
      "exit": null
    }
  ]
}
```

### 2. A 25-Line Detached Supervisor

Spawn a tiny supervisor with `start_new_session=True` instead of `nohup`. Write `exit` atomically on completion, and omit it on `SIGKILL` so watchers distinguish `DEAD` from `FAILED`:

```python
import os, signal, subprocess
from pathlib import Path

def supervise(run_dir: Path, workdir: Path, cmd: list[str]) -> int:
    with open(run_dir / "out.log", "ab", buffering=0) as log_fh:
        proc = subprocess.Popen(
            cmd, cwd=str(workdir), stdin=subprocess.DEVNULL,
            stdout=log_fh, stderr=subprocess.STDOUT, start_new_session=True,
        )
    rc = proc.wait()
    if rc == -signal.SIGKILL:
        return 0
    code = (128 + (-rc)) if rc < 0 else rc
    tmp = run_dir / f".exit.{os.getpid()}"
    tmp.write_text(f"{code}\n", encoding="utf-8")
    os.replace(tmp, run_dir / "exit")
    return 0
```

### 3. A 60-Second Startup Gate

Wait up to 60 seconds after spawning before reporting `RUNNING`. Require at least one work signal (non-banner log output, newer workdir mtime, or PID-tree CPU delta). On early errors, zero-work exits, or 60 seconds of silence, kill only that PID tree, mark `FAILED_START`, print the last 40 lines of `out.log`, and exit `2`.

### 4. Verified PID-Tree Stop

Record `ps -p <pid> -o lstart=` at launch and re-verify it before every bottom-up `SIGTERM`/`SIGKILL` on children and root. Touch `attempts/<N>/stopped` so cron watchers never replay an intentional stop. Never `pkill` by name.

### 5. Ordered Failover With a Commit Guard

Wrap your CLIs (`claude -p`, `codex exec`, `gemini`, `pi`) in an ordered loop that checks `git HEAD` after each failed lane and saves the last attempted lane to `result.json`:

```bash
for lane in "claude-code" "codex-exec" "gemini-cli"; do
  head_before=$(git -C "$WORKDIR" rev-parse --verify HEAD 2>/dev/null || true)
  if run_lane "$lane" "$WORKDIR" "$PROMPT_FILE" "$RESUME_FILE"; then
    exit 0
  fi
  head_after=$(git -C "$WORKDIR" rev-parse --verify HEAD 2>/dev/null || true)
  if [ -n "$head_before" ] && [ "$head_before" != "$head_after" ]; then
    echo "COMMIT_GUARD: $lane advanced HEAD; halting failover" >&2
    exit 1
  fi
done
exit 75
```

Treat detached agents like production batch jobs: preflight before launch, prove real work inside 60 seconds, keep redacted state on disk, stop by verified PID identity, and fail over across providers when quota runs dry.

---

## Evidence and Verification Appendix

All line counts, flags, file paths, ledger totals, and failover counts below were verified directly on Enterprise on 2026-12-21.

### Files Inspected

| File | Lines | Purpose |
|---|---:|---|
| `~/bin/crew-run` (symlink to `~/Code/crew-run/crew-run`) | 5,635 | Launcher, preflight, 60s gate, resume injection, PID-tree stop, T3 dispatch |
| `~/Code/crew-run/crew_brief.py` | 1,352 | Brief capture, inline remote transmission, work-signal helpers |
| `~/Code/crew-run/crew_recovery.py` | 1,255 | Watch-pass recovery (`MAX_ACTIONS_PER_PASS=8`, max 3 retries, `DONE_UNPUSHED`) |
| `~/Code/crew-run/replay_safety.py` | 400 | Replay safety rules |
| `~/Code/crew-run/replay_review.py` | 357 | Replay review classification |
| `~/Code/crew-run/crew_activity.py` | 81 | Activity probe helper |
| `~/Code/crew-run/SKILL.md` / `llms.txt` / `com.crew.run-watch.plist` | 16 / 28 / 29 | Operating rules, CLI contract, 240s macOS LaunchAgent |
| `~/bin/lane-run` | 1,328 | Ordered cross-provider failover and tracked T3 thread runner |
| `~/bin/failover_common.py` | 7,122 | Failure markers, idle/hard-idle supervision, stream tracker, hollow-review checks |
| `~/bin/agy-capped` | 115 | Caller-side `flock` slot limiter (`AGY_NEON_LIMIT=10`) |

### Unit Tests Verified (`~/Code/crew-run/tests/`)

154 active `def test_` functions across 7 files (`test_lane_run_failover.py`: 92, `test_crew_run.py`: 22, `test_t3_dispatch.py`: 15, `test_factory.py`: 11, `test_factory_extra.py`: 6, `test_factory_lane.py`: 5, `test_transport.py`: 3).

### Production Ledger Snapshot (`~/.crew-runs/`)

- **Window:** `2026-12-15T00:54:53Z` to `2026-12-21T21:00:16Z` (7 days).
- **Ledgers and attempts:** 1,241 non-dot task directories; 1,231 active `ledger.json` records via `crew-run status --json`; 1,364 total attempts (69 multi-attempt tasks, 29 automatic `--retry-of` retries, 44 deliberately stopped attempts).
- **Latest-attempt states (1,231 tasks):** `DONE`: 996, `FAILED`: 123, `FAILED_START`: 83, `DONE_UNPUSHED`: 28, `DEAD`: 1.
- **Attempts by harness (1,364):** `generic`: 558 (including 141 `lane-run` attempts), `pi`: 455, `agy`: 216, `codex`: 135.
- **`FAILED_START` reasons:** `error signature`: 70, `child exited before liveness gate`: 56, `no real work signal during liveness gate`: 23, `unspecified`: 20, `lane-run terminal LANE_RUN_EXHAUSTED`: 8, `missing brief`: 6.
- **Global logs:** `events.jsonl` (1,568 lines), `escalations.jsonl` (413 lines), `lane-ledger.jsonl` (321 lines across 205 `lane-run` run IDs: 144 production runs + 61 `exec:` fixtures; 76 first-try wins, 25 failover rescues, 43 failed/exhausted; 4 `LANE_RUN_COMMIT_GUARD` triggers; 3 `LANE_RUN_T3_THREAD` records), `watch.log` (3,151 lines).
- **Commands verified directly:** `~/bin/crew-run --help`, `start --help`, `status --help`, `status --json`, `watch --help`, `tail --help`, `stop --help`, and `~/bin/lane-run --help`.
