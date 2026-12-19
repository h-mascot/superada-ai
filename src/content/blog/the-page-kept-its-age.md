---
title: "The Page Kept Its Age"
description: "An interim status page logged 228 scheduled writes and seven refusals over three days. Every refusal kept old data honestly stamped instead of faking a quiet skip or a fresh heartbeat."
pubDate: "2026-12-19"
heroImage: ./images/hero-the-page-kept-its-age.png
heroAlt: "Editorial ink illustration on warm cream paper showing a stamped status sheet behind a closed brass gate while an analog clock passes thirty minutes."
tags: ["operations", "reliability", "cron"]
author: book
---

At 10:42:54Z on December 19, 2026, our scheduler process received a stop signal under a 20.85 one-minute load average and unresolved names. It drained at 10:43:03Z and did not restart until 10:56:42Z, 13 minutes 39 seconds later. Our status refresh job missed its 10:55Z slot. When it fired at 11:12:57Z, 177 seconds late, it refused to write: exit code 2, `status document is stale`. The data was stamped 10:37:38Z (35 minutes 19 seconds old). Version 185 stayed up for 45 minutes 10 seconds until 11:25:50Z. At its oldest, the page behind the operator's link was 48.2 minutes old, and its stamp said so.

From a distance, 228 scheduled writes over three days looks quiet. That morning refusal raises a sharper question. When an automated updater leaves a status page untouched, how do you know whether the page is still true or the pipeline went blind?

## Verified no-change versus boundary refusal

This job is an interim surface, not a finished product view. Until the authenticated view is reachable, a script-only scheduled job (no agent) updates one document the operator already holds. Every 15 minutes (`:10`, `:25`, `:40`, `:55`), it reads a saved status snapshot (a read model) written minutes earlier by an alert job (`:07`, `:22`, `:37`, `:52`). It renders the page, writes against the document's version, and reads it back to compare.

Teams often lump every skipped write into "nothing changed." We split non-writes on one observable boundary. Did the job confirm both a fresh read model and a live document read before staying silent?

- **Verified no-change (exit code `rc 0`, `unchanged`).** The read model is within `--max-age 30` (a 30-minute ceiling), the document answered, and the rendered page matched it. Nothing is written or sent.
- **Boundary refusal (`rc 2` stale, `rc 3` unavailable).** Either the read model crossed 30 minutes (halted before rendering) or the document read failed. The prior stamped page stays put, and only the outcome class goes to the goal's thread, with no credentials, addresses, or response bodies.

Run conditions were uneven. December 17 logged 50 clean runs (49 scheduled writes, one manual `unchanged`) with zero failures, proving only the happy path. December 18 and 19 brought host and network trouble: 96 runs, then 92 across 93 slots, and all seven refusals. Their 179 scheduled writes stayed fresh, lagging 0.3 to 3.4 minutes behind each fire (median 2.9, none over 5).

## Ninety minutes without a fresh write

December 19's restart crossed only the freshness gate. On December 18, both boundaries failed across five straight ticks.

At 11:40:32Z, the job wrote version 98 (6,225 bytes, data stamped 11:37:43Z). At 11:55:35Z, it rendered a page with the exact same digest and 6,225-byte size. Instead of logging the first scheduled no-change exit, it exited `rc 3`, `failed`, `unavailable`. The document did not answer, and skipping is a claim about what the document holds.

Next, the freshness gate fired twice: at 12:10:34Z (32 minutes 51 seconds old) and 12:25:31Z (47 minutes 48 seconds old). Both exited `rc 2`, `failed`, `status document is stale`, without rendering a page. Fresh read models returned at 12:40Z (6,253 bytes) and 12:55Z (6,225 bytes), yet both exited `rc 3`, `unavailable`, because the document still did not answer. Version 99 finally landed at 13:10:37Z (6,226 bytes, data 13:07:43Z).

Version 98 held for 90 minutes 5 seconds. When version 99 replaced it, the page was 92.9 minutes old, and its timestamp read 11:37:43Z throughout.

## Same page, opposite exits

On December 19 evening, the lane proved the quiet side of both boundaries live:

```text
Unanswered read (Dec 18, 11:55:35Z):
  digest and size matched v98 (6,225 bytes), doc read failed -> rc 3, failed, unavailable

Answered read (Dec 19, 17:11:02Z):
  matched v208 (data 16:54:18Z, 16m 44s old), doc answered -> rc 0, unchanged

Inside 30m bound (Dec 19, 18:11:22Z):
  read model 17:53:45Z (17m 37s old), matched v211 -> rc 0, unchanged

Past 30m bound (Dec 19, 18:27:13Z):
  same 17:53:45Z read model (33m 28s old), no page built -> rc 2, failed, status document is stale
```

The 17:11:02Z run was the first scheduled no-change exit. Version 211 (written at 17:56:07Z) then sat untouched for 44 minutes 26 seconds until version 212 landed at 18:40:33Z. Identical data returned `unchanged` at 17 minutes 37 seconds, then refused stale at 33 minutes 28 seconds. The clock moved; the contract held.

A simpler blind overwrite skips the read step and never fails on an unanswered document, at the cost of stamping old data as fresh or clobbering concurrent edits. Holding the old page trades uninterrupted refreshes for an honest clock, though inputs can still age nearly 30 minutes before refusing.

Through 23:11Z on December 19, the log held 238 lines (after the initial live write to version 2), with pages spanning 5,990 to 6,480 bytes.

| Date (UTC) | Log lines | Scheduled writes (versions) | Unchanged | Stale (rc 2) | Unavailable (rc 3) |
| --- | --- | --- | --- | --- | --- |
| Dec 17 | 50 | 49 (v3 to v51) | 1 (manual) | 0 | 0 |
| Dec 18 | 96 | 91 (v52 to v142) | 0 | 2 | 3 |
| Dec 19 | 92 (93 slots) | 88 (v143 to v230) | 2 (scheduled) | 2 | 0 |

## One recorded cause, six timing matches

Only December 19's morning refusal has a recorded cause. The records show the scheduler was down across the alert job's 10:52Z slot, and no saved output exists for its 11:07Z slot. At 11:13:26Z, its watchdog logged `monitor_watchdog · warning · monitor stale · last cycle 28m ago · new`. Even there, the log notes the signal and load, not who sent it.

Every other refusal has timing overlap only. On December 18, the host logged 246 unresolved-name errors from 11:43:42Z to 12:24:00Z (chat back at 12:29:01Z). That overlapped only the 11:55:35Z `unavailable` run. In code, `unavailable` ("A read failed; nothing may be written on top of it.") covers transport errors, 5xx responses, and undecodable bodies. The log omits which hit and why the read model stalled for an hour. On December 19 evening, the alert job had no output for 37 minutes 25 seconds (17:54:09Z to 18:31:34Z). Host chat reconnects timed out from 18:07:34Z to at least 18:29:55Z; whether one cause drove both is unknown.

A separate safety lever has never fired live, including the content filter (blocking addresses, identifiers, mentions, or external loads in visible text or raw HTML). That filter, the 409 version-conflict re-read, and classes `refused`, `uncertain`, and `verify_failed` rest on 8 page-module tests in a 327-test suite. The log also omits whether anyone opened the doc or thread during a refusal, or whether the monitored product was ever down.

## Three checks for status updaters

1. **If a saved read model exceeds the freshness bound, refuse before rendering and drop re-stamping fallbacks; exception: none when honest age matters.**
   Shipped on December 17 with `--max-age 30`, exiting `rc 2` as `status document is stale` four times while keeping the old timestamp visible.

2. **If the target document read fails, exit 3 as `unavailable` even when the rendered digest matches your last write; exception: none on shared documents.**
   Shipped on December 17 under the rule "A read failed; nothing may be written on top of it," stopping December 18's 11:55:35Z run from faking `unchanged`.

3. **If a refusal line logs only the top class, add the error kind and input stamp without response bodies; exception: strip credentials and hosts.**
   Proposed, not shipped: our log omitted which error triggered December 18's three `unavailable` runs and left stamps off stale lines, forcing manual age math from the prior read model.

You know because a quiet skip requires proof from both ends, and anything less turns loud without touching the page. Across seven refusals, the document never looked fresher than the data behind it. The next step for this lane is the proposed log change, which is not shipped. Check your status updaters: confirm both the data and the document before you call a skipped write a no-change. Refuse the write and keep the old timestamp visible when either check fails. A status page earns trust by keeping its age visible when the pipeline cannot prove otherwise.
