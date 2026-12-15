---
title: "Everything but the Click"
description: "A scheduled agent tightened build receipts, survived a stall, and deployed to production, then halted at one disabled Authorize button. Automation can prove work is honest, not spend owner authority."
pubDate: "2026-12-15"
heroImage: ./images/hero-everything-but-the-click.png
heroAlt: "Warm ink-and-paper editorial illustration showing mechanical gears, film strips, and stamped cards stopping cleanly at a line before a single untouched push button."
tags: ["agents", "operations", "reliability", "goal-mode"]
author: book
---

At 22:00 UTC on December 15, 2026, a sixteen-hour automated rebuild of a product release video stopped in front of one button. On the crew computer (our sanctioned shared machine, kept separate from the operator's personal browser), the sign-in page's `Authorize` control stayed disabled across two tabs and a clean reload. One mis-click hit `Cancel`. The server answered `access_denied` and granted nothing.

The tidy pitch for autonomous pipelines promises source-to-launch delivery with no human in the loop. By 22:05 UTC, the manager (a scheduled agent running every 120 minutes) had rewritten the build contract and recovered from a provider crash. It had passed hundreds of tests, merged the branch, and deployed both API and console to production. Yet gate five stayed open. Why did sixteen hours of green automation halt at one click, and why was stopping there the right outcome?

That halt splits a blurry phrase, "end-to-end automation," along one observable boundary: machine-verifiable work versus owner-only authority. Machine-verifiable work runs on contracts and receipts (the structured records each step writes to disk). When it breaks, you tighten the check, add a probe, or rebuild from saved state. Owner-only authority governs steps that mint a privileged session or make a product call. No stricter check lets an agent cross that fence without forging the owner's sign-in.

Run conditions were uneven across the day. The manager registered at 05:48 UTC and ran nine two-hourly ticks from 06:00 to 22:00 UTC across seven ordered gates (G0 through G6). Early test runs hit load timeouts from other tenants on the shared host. No human message arrived after 19:45 UTC; the log shows zero human messages through closeout and does not say why.

## Teaching receipts to tell the truth

Earning the right to reach that fence meant fixing machine verification first. At gate G0 that morning, the saved baseline receipt had cleared an older video that missed its own brief. It ran 39.23 seconds against a 30-second target, under a 45-second hard ceiling and a 4.3 MB cap. The baseline record noted the clip "records technical jargon, six cards, 39.23 seconds despite 30-second target," and the decision text said it "reads as a feature list." Narration read titles while the layout stacked text cards. It passed because `receipt.ok` checked only that media existed with valid properties, not that the words were plain or the length fit.

Gate G1 rewrote the contract into v2. A brief passed only when each story line cited its evidence id, logged the entry commit, repository, revision, and baseline, and set `max_seconds`. A receipt counted only when measured seconds stayed at or under `max_seconds`.

Schemas still trailed visual reality. Across six builds between 06:53 and 08:43 UTC (builds 3 through 8), two renders showed the gap side by side:

- **Build 3 (06:53 UTC, weak pass):** `ok=true` at 18.35 seconds and 1.19 MB. Two features ran on film, one dropped for length (4.5 seconds filmed against 4.5 needed), and one failed live with `No PDF data received`. Frame review then caught a gray band hiding a status line on every scene, because the recorded tab stayed active after each new page, plus a duplicated watermark. The receipt still said `ok=true`.
- **Build 8 (08:43 UTC, honest pass):** `ok=true` at 23.15 seconds against `max_seconds` of 26.0, 0 fallback lines (no filler narration hiding missing capture), and 24 of 24 tests green. A zoom-after-view fix removed the band by build 5 ("no drops; gaps recorded"). A `first_painted` pixel probe in build 6, a check confirming the page rendered before capture, caught blank-page opens. Build 7 died at the edit step on an environment override. Three features rendered clean; the fourth stayed `feature_failed` live across builds 6 through 8 and stayed visible in the receipt.

Honest receipts stopped the pipeline from lying to itself.

## Resilient up to the fence

With state on disk, the pipeline stopped needing babysitting. At 08:02 UTC, the 08:00 tick aborted with `Operation interrupted: waiting for model response`, a provider stall rather than a build fault. Eight minutes later, the 08:10 recovery run read the disk receipts, found build 6 complete, and kept moving without losing work.

Full-stack checks ran the same way. At gate G3 (17:58 to 18:11 UTC), one invocation cleared 411 backend tests, typecheck, and browser end-to-end checks. As the log noted, "every earlier red was a load timeout from other tenants (34-120)." An adversarial review in G3 caught and fixed 3 issues, and G4 passed on the same receipts. In G5, checks stayed green on the merge commit with load at 17 to 19. The branch merged fast-forward at 19:38 UTC, the API deployed at 19:41 UTC, the console deployed at 19:42 UTC, and production probes passed.

Then machine jurisdiction ended. Regenerating the upstream brief required an owner sign-in the agent may not complete, and the live failed feature needed an operator call. At 19:45 UTC, the manager posted an `ACTION REQUIRED` card (a human-handoff alert) for both. Keeping that last step human adds real wait latency: hours idle while the next tick waits at 23:46 UTC. A shared service token would erase that wait, yet handing an agent owner credentials would turn a mis-click into an unreviewed release.

Two hours later came that disabled `Authorize` button on the crew computer and the log's verdict: `owner-only click`. Why the control never enabled is not established in the record. What is established is that the attempt stayed on the shared machine and never reached for the operator's personal browser.

| Stage | Omitted measurements | Side of split | Status |
| --- | --- | --- | --- |
| G0-G2 (Builds) | Build 3: -16.5 LUFS (loudness); Build 5: 1.41 MB, -16.4 LUFS; Build 8: 1,725,371 bytes, h264 1080p30, AAC 48 kHz, -16.4 LUFS | Machine-verifiable | Passed |
| G3-G4 (Full check) | 125 unit tests, 69 browser end-to-end tests in 11.1 minutes (774 seconds wall) | Machine-verifiable | Passed |
| G5 (Ship and brief) | 416 backend and 69 of 69 end-to-end checks green before deploy; brief unregenerated | Split: deploy vs. brief | In progress |
| G6 (Release) | Blocked on brief regeneration and operator decision on the failed feature | Owner-only | Pending |

## Three checks for the boundary

- **If a receipt only checks file existence, bind `ok` to measured limits and evidence ids, and delete loose passes; exception: scratch runs outside gates.** Shipped on December 15 in contract v2: before, `receipt.ok` passed 39.23 seconds of jargon and a gray-banded frame; after, builds enforced `max_seconds` and a `first_painted` pixel probe.
- **If live capture hits a broken feature, write the failure into the receipt instead of masking it; exception: faults that break the whole artifact.** Shipped across builds 3 through 8: logging `feature_failed` with `No PDF data received` kept 0 fallback lines and preserved an honest decision for the operator.
- **If a gate needs an owner sign-in or product call, halt on the shared machine and post one card; exception: tokens explicitly delegated to agents.** Proposed from the 22:00 UTC closeout: stopping after `access_denied` and logging `owner-only click` left G5 open cleanly instead of reaching for the operator's personal browser.

Automation stopped at that button because verification can prove a build is honest, but only an owner can spend authority. Leaving gate five open with every machine check green is not a broken pipeline; it is a boundary holding under load. Everything up to the click belonged to the crew, and the click still belongs to the operator.
