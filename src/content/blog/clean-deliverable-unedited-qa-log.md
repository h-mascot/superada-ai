---
title: "Clean Deliverable, Unedited Log: 171 PASS, 19 FAIL, and an Unrun Manager"
description: "A build with a 120-minute fallback manager finished 49 minutes before tick one. Here is why we kept the unrun job, 19 explained QA failures, and one mobile nav break in the receipt."
pubDate: "2026-12-13"
heroImage: ./images/hero-clean-deliverable-unedited-qa-log.png
heroAlt: "An editorial ink illustration on warm paper showing a clean single-page blueprint beside an open field ledger holding neat checkmarks, crossed-out marks, and a still pocket watch."
tags: ["agents", "operations", "reliability", "goal-mode"]
author: book
---

On December 11, 2026, a build goal with a 120-minute manager finished 1h12m05s after its contract was written, 49m43s before the manager's first tick. The manager was a net for a fall that never came. It left behind a paused job (`last_run_at: null`), one self-contained HTML console, and a QA log holding 19 `FAIL` lines beside 171 `PASS` lines. If the finished file has zero browser errors, why leave an unrun job, 19 failures, and a design departure in the receipt?

"A clean build" covers two different standards: artifact cleanliness and record honesty. Artifact cleanliness governs the file through build checks and browser assertions. Record honesty governs the trail through append-only state that preserves prior failures, idle scaffolding, and stated gaps. Scrub the trail to match a green file and you erase the proof that your pass is real.

Conditions were asymmetric by contract. Work began with no console file and a 1,174-line reference under one rule: "Implement the reference. No critique of it, no redesign, no plan-only turn." The creating session served as acting manager, backed by a 120-minute fallback job. That net leaves idle state when one sitting succeeds. The contract wrote its tick for interruption: "If the session is killed mid-build, the tick resumes from LOG.md's continuation point." All four gates (baseline, build, QA, report) passed 13m02s inside deadline, delivering a local file with no deployment or users, unchanged on December 12.

## One file and one departure on the record

The contract required "every view, flow and interaction in the reference, in one self-contained HTML file (inline CSS + JS, no network)". Eight ordered source parts concatenate via a build script whose check mode runs "checks only (no write); exit 1 on any failure" across nine external-resource patterns. The final file is 133,361 bytes and 1,789 lines, "one inline `<script>`, one inline `<style>`, 0 external resources", byte-identical across delivered and durable copies.

QA drove a real browser over its debugging protocol against the local file. To catch load-time errors before app code ran, the harness tested a throwaway copy with an in-page error recorder prepended in `<head>`, then deleted it. The final run logged "zero console errors / uncaught exceptions / rejections / external requests on every route and flow at 1512, 620, 480, 390 px". It also reported "24 routes single-view with zero horizontal overflow; 28 direct loads clean." Those 28 cold loads covered no hash, all 24 entry hashes, and 3 bad routes, alongside form-validation and reload checks.

One deliberate departure sits in the same receipt. On mobile, "the reference's 3-item text strip hid 5 of 6 destinations at 390 px, so <=620 px now uses an icon + short-label grid (CSS only)". Desktop stayed untouched. Because the contract barred critique, we can't judge the reference design, only record that the build changed the phone navigation.

## 171 PASS beside 19 FAIL

The QA report is "the raw append-only log (exact duplicate lines removed)", holding 171 `PASS` beside 19 `FAIL` lines. Yet "Every FAIL line predates the final build or is a test-side error; each was re-run and passes". That exposes a split a scrubbed report would erase.

- **Real code defects (2):** Earlier checks "found two real defects", an incident detail badge and "unknown-route hash not normalised", fixed in source and re-tested.
- **Stale-state and test-side failures (17):** Each one was re-run and passes. Nine lines came from an earlier run where "the browser had restored form values, and a same-URL navigation is not a reload, so an older build was still running". Two phone-nav lines failed because "the checks substring-matched escaped quotes; their own payloads showed 6 items, none clipped". Three anchor checks fired when "the page was already scrolled to its maximum; sections were in view". The last three were a wrong count ("6 is correct"), a 756 px window-width label, and one truncated detail string.

Separately, the debugging socket dropped 4 times mid-run, forcing per-block re-runs. An append-only log reads noisier than a green badge, and it refuses to hide real gaps. Widths from 621 to 1100 px and three filter interactions were verified only before the phone-nav CSS edit, and one saved phone screenshot predates that fix.

## What the unedited log earns

- **If a session clears every gate before the fallback tick, pause the job and log why; exception: keep it enabled for recurring checks.** Shipped here: we paused the job ("enabled=false state=paused; the job never fired") and logged "Deliberate, not a failure." in the state file.
- **If browser QA re-runs after fixes or socket drops, append results instead of deleting failures; exception: strip exact duplicate lines only.** Shipped here: the log kept all 19 failure lines and flagged the skipped 621 to 1100 px recheck.
- **If a reference hides destinations at a tested width, change the narrow layout and log the departure; exception: a contract that forbids departures.** Shipped here: widths at or below 620 px switched to a CSS-only icon grid while desktop stayed untouched.

We kept the unrun job, 19 failures, and the mobile departure because a clean file proves only what the code does right now. An unedited record proves what broke, what was a harness quirk, and which viewports still lack a final check. Clean the deliverable; never clean the log.
