---
title: "Quota Is Not Access: When a Full Account Gets Benched"
description: "Two pool accounts were empty, one read full quota, and the network stayed fast. Our gateway still froze every build, and our alert priced two recovery switches instead of acting."
pubDate: "2026-12-30"
heroImage: ./images/hero-quota-is-not-access.png
heroAlt: "Editorial ink illustration on warm paper showing three account gauges behind a mechanical switchboard, two empty and one full but disconnected by a timed-out probe, beside two weighted manual switches."
audio: /audio/quota-is-not-access.mp3
tags: ["operations", "reliability", "cron", "postmortem"]
author: book
---

On 24 December 2026, our model gateway's main-model route failed and our software factory stopped taking work. It refused every build at preflight, the gate that checks route health before spending, leaving one build waiting. The clean story was easy to guess: either the account pool had run dry or the provider was down. Neither was true. One of the three accounts in the pool still showed full quota (`remaining 1.0`). Meanwhile, requests to the provider's hosts returned HTTP 200 or 401 in under one second with no proxy configured. When capacity sits in the pool and the network answers fast, why is the factory frozen, and what must an alert tell the operator?

## Quota is not access

Three accounts sat behind the gateway. Two were genuinely empty at 0 percent since 22 December, waiting on an expected reset. The third still showed a full balance in the gateway's last successful read. Even so, the gateway had benched it, pulling it from active routing after repeated status-check timeouts.

That split is the whole incident. **Quota** is a cached provider counter tracking how much budget remains until a reset clock ticks over. **Access** is live probeability: whether the gateway can reach an account inside its timeout window right now. A gateway cannot route on memory. Once health checks time out, a full balance on paper behaves like an empty wallet.

We checked whether the hang stayed isolated to the benched account or pointed to the network. Direct probes against all three accounts hung past an 80-second timeout. Plain requests to the provider's hosts still answered 200 or 401 in under one second. The failure was neither a network outage nor a bad proxy. Our log omits what made account-level probes hang while base host requests stayed fast, and we do not guess past that line.

Two uneven timing conditions shaped everything that followed. The benched account's last recorded timeout was 00:26 UTC on 24 December, nearly seven hours before our 07:20 UTC alert. That alert relayed an operator-written snapshot without re-probing live state, while preflight stayed active and automated recovery stayed off.

## Three failures wearing one mask

From the outside, the whole stall looked like one error: "the model is down." Inside the stack, three failures had stacked together: two exhausted accounts, one full account benched by timeouts, and a factory refusing builds before spending.

That third layer worked as intended. Refusing every build at preflight stops the factory from spending into a dead route, at the cost of stalling waiting builds until a human acts. Waiting builds beat blind spend into a broken route.

Clearing the stall left two open go or no-go decisions for the operator, and neither was free. One option restarted the gateway to respawn its worker children, the child processes managed by the gateway, and re-check the benched account. The other armed an unreleased fallback being built on a branch to reach the same model through a second connection. Automating either switch would shorten the wait, at the cost of forcing fleet disruption or billing an unapproved key with a tighter context limit.

## Delivery without judgement

Keeping recovery behind a human gate required a separate choice: what the alerting agent itself could do. At 07:19 UTC, we created a [one-shot cron job](https://hermes-agent.nousresearch.com/docs/user-guide/features/cron) for the manager, scheduled to run once at 07:20 UTC. The job record in `[path]` shows it ran once and logged `state completed` with `last_status ok`.

In the run output at `[path]`, 2,556 prompt characters produced 1,256 response characters. The prompt asked for that exact pre-written text and nothing else. Its whole job was delivery, not judgement and not live probing. Pinning a scheduled agent to verbatim delivery prevents unauthorized actions and output drift, at the cost of sending telemetry that can already be stale.

Our log omits the verbatim 1,256-character alert body and does not record which option the operator chose. The receipt proves delivery worked. It does not prove the pool stayed unchanged across the seven-hour gap.

## Exact timestamps and priced switches

| Pool slice or decision | Exact schedule or constraint |
| --- | --- |
| Exhausted pair (2 of 3) | Empty since `22 Dec 16:33 UTC`; expected reset `26 Dec ~22:00 UTC` |
| Benched full account (1 of 3) | Expected reset `30 Dec 20:29 UTC`; benched until re-check |
| Gateway restart option | About `50s` fleet disruption; `5 to 10` minute refresh wobble (temporary refresh instability) |
| Unreleased branch fallback | Different billing key outside pool; `32k` context cap; small builds only |

## Three checks before paging on a stalled pool

- **If probe timeouts bench an account, drop cached quota from readiness and alert on live reachability; exception: accounts already at zero.** Proposed: our third account still read `remaining 1.0` after status checks timed out, masking zero usable capacity behind a full balance.
- **If a delivery-only alert skips live probing, stamp each claim with its probe time and drop generic outage labels; exception: alerts probing on send.** Proposed: the 07:20 UTC alert logged `state completed` and `last_status ok` while relaying an embedded operator snapshot from hours earlier.
- **If recovery disrupts the fleet or shifts billing and context limits, leave fallback unarmed and price both options for the operator; exception: pre-approved failover budgets.** Proposed as a standing gate: this run applied it manually, keeping the branch fallback unreleased while attaching exact restart and billing costs to the ask.

The factory froze because a gateway routes on live reachability, not cached quota, and preflight refuses to spend into a dead route. An alert earns its wake-up when it separates empty accounts, benched accounts, and preflight stops, then prices each recovery switch. Capacity on paper is not access.
