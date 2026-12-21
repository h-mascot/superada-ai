---
title: "Running Six AI Subscriptions and a Local GPU Without Burning Out on Day Two"
description: "How a 557-line Python utilization pacer, a two-speed trigger loop, and a live /show dashboard turn scattered 5-hour windows, weekly caps, API grants, and local GPUs into one managed inference fleet."
pubDate: "2026-12-21"
heroImage: ./images/hero-multi-account-inference-orchestrator-utilization-pacer.png
heroAlt: "Minimalist Swiss industrial control board with brushed brass rotary pacing dials and horizontal capacity bars transitioning smoothly from amber caution to calm forest green."
tags: ["agents", "inference", "operations", "quotas", "orchestration"]
author: book
audio: /audio/multi-account-inference-orchestrator-utilization-pacer.mp3
---

On December 21, 2026, at 21:09 UTC, I ran my utilization pacer across 18 inference lanes.

All three of my Codex coding seats were already in `BURN_GUARD`: Personal Codex Pro 500 at 96.0% used, Work Codex Pro 200 at 75.0%, and Team Codex Seat at 100.0%, each with 121 hours left in a seven-day cycle. My shared Claude/GPT weekly bucket was also at 100.0% with 31.5 hours to wait.

At the exact same minute, 13 other paid or owned lanes were wide open. Gemini Pro / Neon sat at 4.0% used with 120.7 hours left. GLM Max sat at 11.0% of its 5-hour rolling window with 1.8 hours to reset, even after 48,010 calls and 4.07 billion tokens in seven days. Across $800 per month in API grants ($500 OpenAI Grant A, $200 OpenAI Grant B, $100 Google AI), I had spent $2.69 with 10.1 days left in December. My local GPU / DGX box sat at 0% utilization with a model loaded, and Colab held 2,941.54 Compute Units against a 2,000 CU monthly baseline.

If you run agents seriously in late 2026, you do not have one flat API bill. You run five to six or more subscriptions, credit grants, and local GPUs on incompatible clocks: 5-hour rolling windows, 7-day weekly caps, UTC calendar-month grants, billing-date monthly plans, and owned hardware. Without a pacer, two failures repeat every week. You either burn a primary coding cap on Day 2 and stall for five days, or you leave 70% of paid capacity unused until the meter resets to zero.

I built a passive inference orchestrator in standard-library Python (zero pip dependencies) to stop both leaks. It is not tied to Grok Bot or my gateway. Below is the exact architecture, the live math from `pacer.py` and `trigger.py`, and a weekend blueprint you can drop into Claude Code, Codex, Cursor, Pi, or any CLI harness.

## The Four-Part Orchestrator Architecture

The system separates measurement, routing decisions, and execution across four small components:

1. **Citadel (gateway and ledger):** An OpenAI-compatible local proxy that pools accounts, logs attempts to `observability.sqlite` (`attempt_usage_ledger`), and serves read-only `/admin/status` and `/admin/credits` endpoints.
2. **Utilization Pacer (`pacer.py`, 557 lines):** A passive collector scheduled every two hours (`StartInterval: 7200`). Zero synthetic probes. Writes `utilization-pacer.json` atomically.
3. **Trigger Engine (`trigger.py`, 416 lines) and Quartermaster:** Quartermaster is the operator role owning inference health. It runs `trigger.py` to rank lanes per workload class in `routing-policy.json`, surface resets inside 6 hours, and recommend fleet mode flips (`low_burn`, `normal`, or `fast_burn`).
4. **Execution Failover (`lane-run`, 1,328 lines) and `/show`:** `lane-run` runs prompts across ordered cross-family lanes with timeouts, privacy blocks, and commit guards. Typing `/show` refreshes the live utilization dashboard in place.

```mermaid
flowchart TD
    M1["Local JSONL rate_limits & CLI meters"] --> P["pacer.py (every 2h, passive)"]
    M2["Provider Quota APIs (5h & 7d)"] --> P
    M3["Citadel SQLite Ledger & Admin API"] --> P
    M4["SSH nvidia-smi & Cloud GPU Balance"] --> P
    P -->|"atomic write"| J["utilization-pacer.json (18 lanes)"]
    J --> T["trigger.py + Quartermaster"]
    O["reset-overrides.json"] --> T
    T -->|"silent per-job rank"| RP["routing-policy.json"]
    T -->|"confirm-first / 5-match auto"| FM["Fleet Mode: low_burn / normal / super_burn"]
    T -->|"on-demand"| SH["/show Live Dashboard"]
    RP --> LR["lane-run Cross-Family Failover"]
    LR --> W1["Coding: Gemini / ZDR / Healthy Codex"]
    LR --> W2["Public Batch: GLM Max / MiniMax / xAI"]
    LR --> W3["API & Evals: OpenAI & Google Credits"]
    LR --> W4["Local & Cloud GPU: DGX / Colab"]
```

Control runs at two speeds. Per-job lane selection happens silently via `routing-policy.json` with zero human pings. Fleet-wide mode switches pass through hysteresis, a 6-hour cooldown, and a confirmation gate.

## 1. Reading Real Meters Without Burning Quota

Hard rule: **never send synthetic test prompts to probe rate limits.** `pacer.py` reads passive telemetry only across six meter families:

- **Session `rate_limits` logs:** For Codex seats, `pacer.py` scans recent `*.jsonl` session logs (stopping once file modification times drop below the latest observation or older than 7 days) and reads `payload.rate_limits` windows with `window_minutes == 10080` (7 days). It reconciles them with Citadel pool fractions via SHA-256 account hashes or a unique 1-second reset match. Unattributed pool items stay marked `unmapped`.
- **CLI meters:** Parses `agy usage` for Gemini Pro / Neon and the shared Claude/GPT weekly remaining percentages and ISO reset timestamps.
- **Provider quota APIs:** Reads Z.ai `/api/monitor/usage/quota/limit` (`TOKENS_LIMIT` 5-hour rolling token meter plus `TIME_LIMIT` 4,000-call tool quota) and MiniMax `/v1/api/openplatform/coding_plan/remains` (7-day weekly remaining plus a separate 5-hour interval meter).
- **Monthly credit grants and billing cycles:** Reads Citadel `/admin/credits` against assumed UTC calendar months ($500, $200, and $100 grants). For Fireworks Nexus Max ($24/month, $120 included usage, Zero Data Retention), sums priced ledger rows inside a monthly cycle resetting on the 20th UTC.
- **Local and cloud GPUs:** Runs a 5-second SSH probe to the local GPU / DGX box (`nvidia-smi` GPU utilization plus local `/v1/models` count) and parses Colab CU balance (`colab-gpu usage`), keeping a 7-day balance history in the state file.
- **Strict deduplication:** When CLI harnesses route through a local gateway, both AgentsView (`usage_facts`) and Citadel (`attempt_usage_ledger`) record the same call. `pacer.py` deduplicates AgentsView rows by `usage_dedup_key`, `claude_request_id`, `source_uuid`, or fact tuple, and stores them in separate comparison fields (`av_calls_24h`, `av_tokens_7d`). It never sums AgentsView and Citadel totals together.

Every write uses a temp file, `fsync`, `allow_nan=False`, and `os.replace`. If one source times out, `pacer.py` logs the exception type in `errors` and still publishes the remaining lanes.

## 2. The Pacing Math and Status Bands

A "48 hours before reset" alert fails in both directions. It stays quiet while you burn 90% of a weekly cap on Day 2, and it fires too late to spend an untouched $500 monthly grant on real work.

`pacer.py` computes linear pacing continuously across every active window:

```python
elapsed = now - reset + duration
hours_remaining = (reset - now) / 3600
expected_pct = 100 * elapsed / duration
pace_gap_pp = expected_pct - used_pct
```

Positive `pace_gap_pp` means you are behind pace (spare quota building up). Negative `pace_gap_pp` means you are ahead of pace (burning too fast). `pace()` evaluates six exact states top to bottom:

|Status|Exact Condition in `pacer.py`|Action|
|---|---|---|
|`UNKNOWN`|Missing `used`/`reset`, `now` outside `[reset-duration, reset)`, or `used < 0`|Never auto-queue|
|`BURN_GUARD`|`pace_gap_pp < -25` OR (`used_pct >= 90` AND `hours_remaining > 24`)|Throttle and offload|
|`SPRINT_TO_RESET`|`pace_gap_pp > 25` OR (`hours_remaining < 48` AND `100 - used_pct > 20`)|Drain on real backlog|
|`BEHIND_PACE_QUEUE`|`pace_gap_pp > 15` AND `elapsed >= 86400` (after Day 1)|Prefer for queued work|
|`ON_PACE`|`abs(pace_gap_pp) <= 15`|Normal routing|
|`WATCH`|Fallback band (e.g., `-25 <= gap < -15`, or `> 15` on Day 1)|Monitor only|

Both `BURN_GUARD` clauses matter. On December 21, Personal Codex Pro 500 hit 96.0% against 28.1% expected (`-67.9pp`, 120.8h left), triggering both clauses. Meanwhile, the shared Claude/GPT bucket sat at 100.0% against 81.2% expected (`-18.8pp`, 31.5h left). Its gap alone missed `-25pp`, so the second clause (`used >= 90` and `hours > 24`) caught it cleanly.

Unmetered and owned lanes use activity baselines instead:

- **Ledger / DGX lanes:** `IDLE` if `calls_24h < 5` or GPU util is `0%`; `BELOW_BASELINE` if `calls_24h < calls_7d / 7`; else `ACTIVE`.
- **Cloud GPU (Colab):** `IDLE` if balance exceeds `1,500` CU; `BELOW_BASELINE` if 24h burn trails the 7d daily average; else `MONITOR`.
- **Pool seats (xAI):** `UNHEALTHY` if logged out or ineligible; `ACTIVE` if `calls_24h >= 5`; else `IDLE`.

Every mapped lane exposes one dispatch flag: `queue_now = status in ("BEHIND_PACE_QUEUE", "SPRINT_TO_RESET", "IDLE")`. On December 21, 13 of 18 lanes had `queue_now: true`.

## 3. Automatic Lane Swaps, Privacy Boundaries, and Failover

`trigger.py` converts the pacer snapshot into `routing-policy.json` across four workload classes: `coding`, `public_batch`, `api_evals`, and `local_gpu`.

Any lane in `BURN_GUARD` or with `used_pct >= 98%` gets score `-1` and moves to `throttled_lanes`. Eligible lanes sort descending by `_lane_score()`:

```python
priority = {
    "SPRINT_TO_RESET": 4, "BEHIND_PACE_QUEUE": 3, "IDLE": 2,
    "ACTIVE": 1, "ON_PACE": 1, "WATCH": 0, "UNKNOWN": 0,
}
urgency = (1000 - hours_remaining) if (hours_remaining is not None and status == "SPRINT_TO_RESET") else 0
score = (priority.get(status, 0), urgency, pace_gap_pp or 0)
```

That `urgency` term ranks soonest-expiring quota first. When GLM Max resets in 1.8 hours (11.0% used) and MiniMax resets in 57.9 hours (10.0% used), both sit in `SPRINT_TO_RESET`, and `1000 - 1.84 > 1000 - 57.87` puts GLM Max first automatically.

### Hard Privacy Boundaries

Idle capacity is never an excuse to leak private code or customer data. Non-ZDR open-model subscriptions (GLM Max, MiniMax) are locked to `public_batch` research with zero secrets or private customer data. That rule is enforced twice: in `routing-policy.json` (`privacy_rules`), and in `lane-run` code via `_BLOCKED_MODEL_TERMS = ("glm", "minimax")` on private coding routes. Zero Data Retention endpoints such as Fireworks Nexus Max remain eligible for coding and review.

### Cross-Family Execution Failover (`lane-run`)

When a job runs, `lane-run` walks an ordered cross-family list (default: `fireworks-deepseek, agy-neon, grok, pi-citadel, codex`) under four safeguards:

- **Workspace lock:** Acquires `.lane-run.lock` so concurrent jobs never collide.
- **Bounded silence timeouts:** `DEFAULT_IDLE_SECONDS = 120.0` and `DEFAULT_HARD_IDLE_SECONDS = 1800.0`. If a lane stalls or errors, `lane-run` kills the child, appends a resume note pointing at existing workspace files, and moves to the next model family.
- **Hollow-review rejection:** Review prompts must cite concrete `file:line` evidence. Generic prose fails as `hollow_review` and retries on the next lane.
- **Git commit guard:** If `git HEAD` advanced before a lane failed, `lane-run` stops with `committed_work_present` instead of failing over and duplicating commits.

### Out-of-Band Resets and 6-Hour Lookahead

When a provider pushes an unannounced reset, `~/.citadel/reset-overrides.json` lets `trigger.py` recompute pacing immediately, flipping any overridden lane with `< 98%` used and `<= 6h` left straight to `SPRINT_TO_RESET`. `collect_upcoming_resets()` scans a 6-hour horizon and splits lanes into `expiring_headroom` (spend now) and `unlocking_soon` (throttled lanes coming back online).

## 4. `low_burn` vs `super_burn` and Confirm-First Calibration

Macro fleet posture runs as a three-state machine in `trigger.py` (`low_burn`, `normal`, and `fast_burn`, which I operate as `super_burn`) with hysteresis and a 6-hour (`21,600s`) cooldown:

- **Enter `low_burn` (bypasses cooldown):** Fires immediately on `BURN_GUARD`, `used_pct >= 95%`, or (`used_pct >= 85%` AND `hours_remaining > 24`). Pauses non-urgent routines on the hot subscription and offloads work to healthy secondary lanes.
- **Hold `low_burn`:** Stays active while `used_pct >= 95%` OR (`pace_gap_pp < -15` AND `used_pct >= 80%`).
- **Enter `super_burn` (`fast_burn`):** Fires when `pace_gap_pp > 25` OR (`hours_remaining < 48` AND `100 - used_pct > 30`). Slows non-expiring lanes, fans out parallel background workers onto the expiring lane, and schedules an exact auto-revert at the reset timestamp.
- **Hold `super_burn`:** Holds until `pace_gap_pp <= 15`, then returns to `normal` after the 6-hour cooldown.

One non-negotiable rule: **real work only.** Sprinting expiring headroom means pulling real backlog items, tests, evals, or research drafts, never synthetic throwaway prompts.

`trigger.py` starts in `confirm_first` mode (`trigger-calibration.json`) and requires **5 consecutive owner `match` decisions** (`target_matches = 5`) before graduating to `auto`. Any `override` resets the streak to `0/5`. Between December 19 and December 21, three real overrides hardened the code:

1. **Dec 19 (Override, 0/5):** Missed an unannounced midnight GMT Codex reset and a Gemini unlock. Added `reset-overrides.json` and the 6-hour lookahead.
2. **Dec 20 (Override, 0/5):** Hosted agent seat had 41.1% left with 36.8h to reset while the 36h threshold held `normal`. Widened the pre-reset window from 36h to 48h.
3. **Dec 21 (Override, 0/5):** After one `match` entering `low_burn`, the trigger tried to exit `low_burn` at 98.2% used once `hours_remaining` fell under 24h. Patched the hard `used >= 95%` floor.

## 5. The `/show` Live Utilization Dashboard

Typing `/show` pulls fresh telemetry from `pacer.py` and `trigger.py` and refreshes one dashboard page in place. In five seconds it shows: current fleet mode and calibration streak, resets inside 6 hours (`expiring_headroom` vs `unlocking_soon`), throttled `BURN_GUARD` lanes, ranked priority per workload class, and per-lane utilization across all 18 lanes.

![Redacted /show live utilization dashboard showing 18 anonymized AI subscription, grant, and local GPU lanes with 5-hour and 7-day pace indicators](/images/blog/show-dashboard-redacted.png)

*Redacted `/show` live utilization view across 18 anonymized lanes: 5-hour and 7-day caps, burn-guard flags, and open capacity at a glance.*

Below is the exact anonymized 18-lane snapshot captured live at `2026-12-21 21:09:55 UTC` (0 collector errors, 13 lanes flagged `queue_now: true`):

|Lane|Window|Status|Used / Exp|Gap|Left / Activity|Class|
|---|---|---|---:|---:|---|---|
|Gemini Pro / Neon|7d weekly|`BEHIND_PACE_QUEUE`|4.0% / 28.2%|+24.2pp|120.7h left|Coding|
|Claude / GPT Shared|7d weekly|`BURN_GUARD`|100.0% / 81.2%|-18.8pp|31.5h left|Coding (throttled)|
|Personal Codex Pro 500|7d weekly|`BURN_GUARD`|96.0% / 28.1%|-67.9pp|120.8h left|Coding (throttled)|
|Work Codex Pro 200|7d weekly|`BURN_GUARD`|75.0% / 27.9%|-47.1pp|121.1h left|Coding (throttled)|
|Team Codex Seat|7d weekly|`BURN_GUARD`|100.0% / 27.9%|-72.1pp|121.1h left|Coding (throttled)|
|Hosted Agent Seat|7d weekly|`SPRINT_TO_RESET`|32.5% / 99.5%|+67.0pp|0.8h left (snapshot)|Public research|
|GLM Max (Z.ai)|5h rolling|`SPRINT_TO_RESET`|11.0% / 63.1%|+52.1pp|1.8h left; 3,223/24h|Public batch (no secrets)|
|MiniMax Plan ($50)|7d + 5h|`SPRINT_TO_RESET`|10.0% / 65.6%|+55.6pp|57.9h left; 5h 0.0%|Public batch (no secrets)|
|OpenAI Grant A ($500)|Cal month|`SPRINT_TO_RESET`|0.01% / 67.4%|+67.3pp|242.8h ($0.06 spent)|API & evals|
|OpenAI Grant B ($200)|Cal month|`SPRINT_TO_RESET`|1.32% / 67.4%|+66.0pp|242.8h ($2.64 spent)|API & evals|
|Google AI Grant ($100)|Cal month|`SPRINT_TO_RESET`|0.00% / 67.4%|+67.4pp|242.8h ($0.00 spent)|API & evals|
|Fireworks Nexus ($24)|20th UTC|`IDLE`|0.0% / 6.1%|+6.1pp|698.8h ($120 incl, ZDR)|Coding & ZDR|
|Local GPU / DGX Box|`nvidia-smi`|`IDLE`|0% GPU util|n/a|1 model; 434 calls/24h|Local GPU / evals|
|Cloud GPU (Colab)|2,000 CU/mo|`IDLE`|2,941.54 CU|n/a|0.0 CU/h burn|Local GPU / evals|
|xAI Pool Seat 1|24h/7d log|`ACTIVE`|23 calls/24h|n/a|117/7d (prio 100)|Public research|
|xAI Pool Seat 2|24h/7d log|`IDLE`|0 calls/24h|n/a|10/7d (prio 200)|Public research|
|xAI Pool Seat 3|24h/7d log|`IDLE`|0 calls/24h|n/a|10/7d (prio 300)|Public research|
|xAI Pool Seat 4|24h/7d log|`IDLE`|0 calls/24h|n/a|10/7d (prio 400)|Public research|

Running `trigger.py recommend` on this snapshot collapsed all 18 rows into four routing lines:

- `coding`: `gemini` (four weekly seats throttled)
- `public_batch`: `hosted_agent > glm_max > minimax > xai_2 > xai_3 > xai_4 > xai_1`
- `api_evals`: `google-ai > openai-grant-a > openai-grant-b`
- `local_gpu`: `dgx > colab`

Note that the Hosted Agent Seat showed `32.5%` because its passive snapshot was captured December 19. Recording `observed_at` timestamps exposes stale meters instead of disguising them as live numbers.

## Portable Blueprint: Build This Into Your Own Harness in a Weekend

None of this requires Citadel or Grok Bot. You can wire the exact same loop into Claude Code, Codex, Cursor, Pi, or any CLI harness with four small artifacts.

### 1. Minimal State and Policy JSON

Store `~/.inference-pacer/pacer-state.json` and derive `routing-policy.json`:

```json
{
  "generated_at": 1797887395,
  "throttled_lanes": ["codex_pro"],
  "ranked_lanes": {
    "coding": ["gemini_pro", "fireworks_zdr"],
    "public_batch": ["glm_max", "minimax"],
    "local_gpu": ["local_vllm"]
  },
  "privacy_rules": { "public_only": ["glm_max", "minimax"] }
}
```

### 2. The 20-Line Pacer Formula

Drop `pace()` straight into a standard-library Python script and feed it whatever passive meters you have (Codex `~/.codex/sessions/**/*.jsonl`, `agy usage`, provider quota APIs, or `nvidia-smi`):

```python
DAY = 86400

def pace(used, reset, now, duration=7 * DAY):
    if used is None or not reset or not (reset - duration <= now < reset) or used < 0:
        return {"status": "UNKNOWN", "reset": reset}
    elapsed = now - reset + duration
    hours = (reset - now) / 3600
    expected = 100 * elapsed / duration
    gap = expected - used
    if gap < -25 or (used >= 90 and hours > 24):
        status = "BURN_GUARD"
    elif gap > 25 or (hours < 48 and 100 - used > 20):
        status = "SPRINT_TO_RESET"
    elif gap > 15 and elapsed >= DAY:
        status = "BEHIND_PACE_QUEUE"
    elif abs(gap) <= 15:
        status = "ON_PACE"
    else:
        status = "WATCH"
    return {
        "status": status, "used_pct": round(used, 3),
        "expected_pct": round(expected, 3), "pace_gap_pp": round(gap, 3),
        "hours_remaining": round(hours, 2), "reset": reset,
    }
```

### 3. Two-Hour Cron and Confirm-First Calibration

Schedule collection every two hours via cron or `launchd` and write state atomically via temp file plus `os.replace`:

```cron
0 */2 * * * /usr/bin/env python3 $HOME/.inference-pacer/pacer.py && /usr/bin/env python3 $HOME/.inference-pacer/trigger.py recommend --save
```

Start in `confirm_first` mode. Require five consecutive owner `match` decisions before turning on automatic mode flips. Every override catches a real edge case and fixes a threshold permanently.

### 4. Portable Lane-Router Skill

Drop this `SKILL.md` into Claude Code, Codex, Cursor, or Pi so every agent reads live capacity before launching work:

```markdown
# Skill: Utilization-Aware Lane Router

Before starting any multi-step job or subagent fan-out:
1. Read `~/.inference-pacer/routing-policy.json` (confirm `generated_at` is < 3h old).
2. Classify the job: `coding`, `public_batch`, `api_evals`, or `local_gpu`.
3. Never send secrets or private customer data to lanes in `privacy_rules.public_only`.
4. Never launch new work on a lane in `throttled_lanes` (`BURN_GUARD` or >= 98%).
5. Use the first lane in `ranked_lanes[class]`. If it stalls (> 120s idle) or rate-limits,
   fail over to the next model family only if `git HEAD` has not advanced.
```

Once your agents check a 20-line policy file before starting work, six scattered subscriptions stop fighting you and start acting like one pooled inference budget.

## Evidence and Methodology Appendix

All formulas, thresholds, line counts, and telemetry numbers were verified directly on December 21, 2026:

- **Code inspected:** `pacer.py` (557 lines), `trigger.py` (416 lines), `test_pacer.py` (57 lines), `test_trigger.py` (85 lines), `lane-run` (1,328 lines), and `ai.enterprise.utilization-pacer.plist` (`StartInterval: 7200`).
- **Tests executed:** `python3 -m unittest discover` passed **15 tests in 0.018s (`OK`)**.
- **Live telemetry snapshot:** `python3 pacer.py --json` at `2026-12-21 21:09:55 UTC` returned **18 lanes**, **0 collector errors**, **136 usage groups** (`0` duplicates removed, `stale: false`), **4 `BURN_GUARD`**, **1 `BEHIND_PACE_QUEUE`**, **6 `SPRINT_TO_RESET`**, **6 `IDLE`**, **1 `ACTIVE`**, and **13 lanes with `queue_now: true`**.
- **Redactions:** Private organization names, internal hostnames, Tailscale IPs, private account IDs, and hashes were replaced with public tier and role labels. All math, timestamps, call counts, token totals, percentages, and dollar amounts are verbatim from the live run.
