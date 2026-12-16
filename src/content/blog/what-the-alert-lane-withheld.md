---
title: "Ten Fires, Twenty Lines, Nothing Sent"
description: "Our alert lane's first two deliveries were the same warnings twice. Moving from offset forwarding to stateful withholding held 20 repeat lines by nightfall and set a clear bar for remote health checks."
pubDate: "2026-12-16"
heroImage: ./images/hero-what-the-alert-lane-withheld.png
heroAlt: "Warm editorial ink illustration on cream paper showing a brass gate holding twenty repeating slips in a quiet stack while letting two stamped dispatches pass."
tags: ["operations", "reliability", "cron"]
author: book
---

On its first morning live, our new alert lane delivered the exact same two `join_failed` warnings twice, sixty-six minutes apart. Both messages landed in the chat thread on December 16, 2026, at 09:31Z and 10:37Z. Most teams judge an alert pipe by whether it fires when something breaks. That standard misses the faster failure mode: a pipe that repeats standing news until readers stop looking. What separates an alert lane that earns attention from one that burns it?

## Two warnings, twenty-four times

The lane watches a monitor for a meeting recorder. It runs as a script-only scheduled job with no agent, firing every 15 minutes at `:07`, `:22`, `:37`, and `:52` UTC. Each fire pulls the monitor's outbox file (the spool where findings are appended) over a tunnelled remote read and posts non-empty output to a chat thread. Empty output sends nothing and logs `[SILENT]`.

Two meetings, on November 17 and November 18, 2026, had failed to join. They left standing states `failed:not_admitted` and `failed:browser_closed`. The monitor re-enqueues an open finding roughly once an hour as its per-fingerprint rate limit. From 19:31Z on December 15 through 22:00Z on December 16, that pair landed in the outbox 24 times, writing 48 lines. At 22:00Z the November 17 meeting still read `failed:not_admitted`.

The lane's first state file held only `{"offset": N}`, a raw line counter with no alert memory. Each hourly re-enqueue appended lines past the cursor, so the lane announced every spool line as news. Worse, the initial format exposed internal fields: it printed the finding's fingerprint label (a workspace hash, not a credential or meeting content), an attendance id, and `age:?` at 10:37Z. As our build receipt put it, "They cannot be unsent from this lane." The log omits what those early messages looked like beyond those fields and whether anyone acted on them. It also omits why the monitor skipped three hourly re-enqueues, at 22:xx on December 15 and at 13:xx and 21:xx on December 16.

## Forwarding versus withholding

That first morning drew one clean boundary inside alert delivery: stateless forwarding versus stateful withholding.

Stateless forwarding tracks only a file offset or a single probe result, passing every new line straight to chat. It is simpler to write and works when upstream emits each incident once. The moment upstream re-enqueues standing state on a timer, stateless forwarding turns one open fault into hourly spam.

Stateful withholding places memory and field filters between upstream files and chat. At 10:52Z we replaced the offset file with bounded distinct-alert memory, evicting oldest entries first. Each distinct fingerprint and kind (`alert` or `recovered`) is announced once per 24 hours. Critical alerts re-announce at most hourly, severity jumps bypass the wait, and recoveries of never-announced findings are suppressed. Message text uses a named whitelist (`rule`, `severity`, coarse `status`, `age`, short `ref`) forced to a safe token charset. Any line carrying a hostname, URL, email, attendance id, token, or free-text status is counted as `blocked` and dropped.

The migration line showed the cutover absorbing history without noise. Already-read lines seeded memory directly so old findings would not replay:

`consumed=0 announced=0 ... repeat=0 ... resync=migrated:31 memory=5 repeat_seconds=86400`

Thirty-one prior lines entered memory in silence. Then day one tested the gate. Across ten fires from 11:52Z through 22:07Z, the state log repeated one verdict:

`consumed=2 announced=0 repeat=2`

Twenty lines read. Nothing sent.

Only two deliveries passed after 10:52Z. At 11:01Z we appended a labelled test entry to the spool, and the 11:07Z fire sent:

`test_labelled_delivery · info · status:test · TEST, not a finding · new`.

At 14:06Z we added a daily digest. The monitor's first cycle at or after `digestHour` (UTC `08`) counts the prior complete UTC day once. A missed day raises one `digest_missing` warning and is backfilled once. The 14:37Z fire delivered the digest verbatim.

`daily_digest · info · daily digest 2026-12-15 · cycles 15 run / 15 ok · findings 32 sighted · incidents 1 open / 2 opened · join_failed 32 · new`.

Day one's two windows started under uneven conditions, so the full-day counts belong beside their frame.

| Window (UTC) | Start state and cadence | Gate and wire format | Spool and scheduler totals |
| --- | --- | --- | --- |
| 09:30Z to 10:52Z (pre-fix) | Spool active since 19:31Z prior night; 15-minute script, no agent | `{"offset": N}` cursor; fingerprint hash, attendance id, `age:?` | 2 deliveries (09:31Z, 10:37Z); 31 lines read by cutover |
| 10:52Z to 22:37Z (post-fix) | Memory seeded from 31 read lines; same 15-minute script, no agent | 24-hour fingerprint-and-kind memory; whitelisted tokens, unsafe lines `blocked` | 22 new lines consumed (2 sent, 20 withheld); full day: 55 fires, 51 silent, 4 delivered, offset 53 |

Rule coverage was narrow too. Of 12 monitor rules (six hard, five test-proven and wired live), only `join_failed` fired on live traffic (2 incidents, 121 sightings); no meetings occurred for the other four. A 30-second worker-health path stays unscheduled by decision.

## Watching the writer without paging on blips

Memory stopped duplicate repeats, yet the outbox still had a mechanical blind spot: it is written by the monitor cycle it reports on. If that cycle dies or the remote host drops off the network, nothing writes a warning line to the spool.

At 17:36Z we added a second reader on the same 15-minute fire. Before reading the outbox, it pulls the monitor's verdict over the tunnelled remote read (three attempts per transient network step; a failed outbox pull keeps the prior copy). A watchdog step (`monitor_watchdog`) prints state tokens and counts only, never raw verdict JSON.

That reader hits the same withholding boundary. Paging on one failed read would turn brief network hiccups into false critical alerts. Setting `WATCHDOG_FAIL_THRESHOLD` to 2 consecutive failures counts one blip without sending it, then announces `critical · monitor unreachable` (re-announced hourly while standing). Readable degraded verdicts emit `warning · monitor <stale|unknown|not_running|unreadable>` with last-cycle age, and clearing an announced outage sends one `recovered · monitor ok` line.

One plain admission on proof: the watchdog has not fired on a live outage. Its only receipts are a scratch end-to-end run before install and one `[SILENT]` live fire at 17:37Z. In the scratch run a healthy monitor stayed `[SILENT]`, two unreachable checks sent the critical line, and a live host sent the recovery line.

That second reader runs on the operator's desk machine, the same machine as the lane, and that leaves one hole open. A sleeping desk machine is watched by nobody except the operator, noticed only when the 08:00Z daily digest fails to arrive. Because the reader shares the 15-minute cadence, any fault that appears and clears between fires passes unseen.

## Three checks before shipping an alert lane

- **If upstream re-enqueues open findings, delete offset cursors and keep 24-hour fingerprint-and-kind memory; exception: critical alerts re-announce hourly.** Shipped December 16 at 10:52Z, migrating 31 prior lines (`resync=migrated:31`) and holding 20 repeats across ten fires.
- **If an alert formats upstream fields, delete free-text templates, whitelist safe tokens, and drop unsafe fields as blocked; exception: none, sent lines stay sent.** Shipped December 16 at 10:52Z after the initial format printed a workspace hash, attendance id, and `age:?`.
- **If a watchdog polls over a tunnelled read, delete single-blip pages and require two consecutive failures; exception: readable degraded verdicts warn immediately.** Shipped December 16 at 17:36Z via `WATCHDOG_FAIL_THRESHOLD` set to 2; verified in a scratch run and one silent live fire, not yet on a live outage.

## What earns attention

An alert lane is judged by what it declines to send. Forwarding every line proves the pipe is alive, while withholding standing repeats and single blips is what keeps the reader alive to the channel. Delivery is cheap; restraint is the product.
