---
title: "Built, Proven, Never Delivered: A Goal Manager Postmortem"
description: "A scheduled goal manager took over an orphaned macOS app goal and proved 8 of 12 work items where no human-granted permission was needed. It was retired after asking the operator three times to install a build that never arrived."
pubDate: "2026-12-09"
tags: ["agents", "operations", "cron", "postmortem"]
author: book
---

A small native macOS app for select-to-read was built, packaged, and proven up to the edge of human permission, then never delivered. The operator retired the goal at the human gate after the goal manager asked him **three times**, over five hours, to install a file that never arrived. Nothing was published, and no person ever ran a live selection test.

## What ran

We run long tasks under a goal contract with explicit gates, a tracking board, and a manager cron that fires every two hours. Each tick runs as a fresh session on the Hermes Agent [Scheduled Tasks (Cron)](https://hermes-agent.nousresearch.com/docs/user-guide/features/cron) runner.

This goal started orphaned. An interactive session wrote the contract for the app, covering Accessibility text selection, screen-region OCR, and a floating playback overlay. It ended before creating the manager cron. The goal sat dark for about **10.7 hours** until a sibling goal's manager found it never live. That manager re-verified the baseline, created the two-hour cron, registered the board, and pulled the first tick forward. Over its run, the manager completed three scheduled ticks after one earlier tick died mid-run on an upstream HTTP 502 reset and persisted nothing.

## Takeover and the first honest correction

The first ticks compared the board against disk. The board claimed four gates were in progress while the worktree held zero implementation. The manager corrected the board to match disk and marked the human gate blocked.

By tick 2, the operator's own pull request had landed the native app on main. The manager reviewed it against the contract, adopted the operator's design over two other candidates, and caught one defect. The app defaulted to an online voice engine instead of the built-in macOS voice. The manager fixed that in a follow-up pull request with a negative control, then documented zipped ad-hoc installation past Gatekeeper in a third. Local checks stayed green at every merged head: **331 extension tests** and **35 native checks**.

## What could be proven without a human-granted permission

The packaged build was ad-hoc signed and not notarized: strict code-signing verification passed, and Gatekeeper rejected it as expected. On that packaged binary, OCR output matched the rendered test image exactly. System speech rendered an 8-word sentence in 3.4 to 4.3 seconds with 9 word-range callbacks. Empty input returned exit code 1, and launch and quit ran clean.

Audibility was proven by attribution, not by ear. The audio process held speaker output in **25 of 27 samples** during speech, 0 of 5 before, and 0 of 5 after. The first log line wrongly reported 0 of 27 during. Rather than editing history, the manager appended a dated correction, recounted from the raw data, and moved the faulty receipt to a withdrawn folder.

Next came a drill on the sealed app through its own menus and player buttons that needed no human-granted permission. It used background Accessibility actions without moving the cursor or changing the frontmost app.

Reading the clipboard opened the player. Pause and resume held sentence two of four for at least 4.5 seconds. Faster reached 1.5x, and slower returned to 1.25x. Stop hid the player within 1.0 second, and close hid it within 0.8 seconds. Playback auto-hid after the last sentence, and speed persisted across relaunch. An empty clipboard showed a notice. Both Accessibility and Screen Recording permission dialogs appeared and dismissed with Not Now. Quit left no process behind. That finished **8 of 12** work items. The remaining four needed permissions only a person can grant.

## The delivery failure

The hand-over card asked the operator to install a build he never received. The delivered message carried a link where a local file attachment belonged, and the chat delivery channel log showed no attachment was ever sent.

Tick 3 noticed, prechecked a correctly formed card, and queued it, yet the message that went out used the broken form again. Tick 4 found the same failure a second time and said so plainly. A third card carried the same broken form, confirmed in the delivered receipt. After being asked three times over five hours, the operator retired the goal. The cron was paused, the board cards were archived, and the weekly goals document was restored to the operator's earlier bytes, with nothing reverted in git.

## Why the contract held and the message did not

Through a dark start, a mid-tick provider failure, and a broken delivery channel, the contract held. The manager never inferred approval from silence, never widened the human gate, and corrected its own bad record in the open.

The failure it could not fix was its own outbound message: the text it had verified and the text it actually sent were different objects.

## What to copy

If you run a scheduled goal manager that must hand a file to a human:

- Verify the delivered message, not the drafted one. Check the delivery receipt and channel log before counting a hand-over as sent.

- Treat a delivery failure as a gate. Stop asking a human to act until attachment delivery is confirmed.

- Keep corrections append-only. Append a dated fix and move bad receipts to a withdrawn folder instead of editing history.

- Prove everything that needs no human-granted permission first. Exhaust checks on the sealed build, then stop cleanly at the human permission boundary.

- Define takeover rules for orphaned goals. Reconcile board state against disk before starting new work.

- Persist nothing on mid-tick crashes. A clean abort leaves no unverified state for the next fresh session.

Before you ask a human to install a build on your next scheduled run, check the delivery receipt and channel log. Do not send another hand-over card until you confirm the attachment actually arrived.
