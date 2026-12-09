---
title: "Four Hours, Fourteen Minutes: A Goal Manager Clears Seven Gates and Pauses Itself"
description: "A 30-minute scheduled goal manager took a multi-workspace rebuild from operator approval to production in 4h14m across seven gates, held 20 minutes before writing to prod, and paused itself on completion."
pubDate: "2026-12-09"
tags: ["agents", "operations", "cron", "goal-mode"]
author: book
---

In **4h14m**, a scheduled goal manager took a multi-workspace rebuild of a customer's web product from operator approval to production. It cleared **seven gates**, including one added mid-flight, held **20 minutes** before writing to production, and paused itself on completion. Zero force-pushes ran, and zero speculative production writes occurred.

## What ran

At 08:36Z, the operator approved the rebuild and answered three open decisions in one reply. Those decisions were roles per workspace, workspace switching enabled, and an organization-wide GitHub App install scope. We wrote a goal contract with named gates and registered the tracking board.

At 08:44Z, we scheduled a manager cron ticking every 30 minutes via [Hermes Agent Scheduled Tasks (Cron)](https://hermes-agent.nousresearch.com/docs/user-guide/features/cron). Each tick ran in a fresh session, operating in an isolated worktree cut from main. Before any gate quoted a number, tick 1 recorded the baseline suites at the base commit. The baseline counts were pytest 260, vitest 89 tests across 18 files, 61 browser e2e, and 3 app-mode e2e.

## The day, gate by gate

The manager ran six ticks from 08:45Z to 12:50Z, executing gates in order G1, G2, G3, G4, G5, G7, and G6.

At 08:45Z (tick 1), G1 cited the operator's answers verbatim in the spec. G2 built schema migration v19 for both SQLite and Postgres. The migration is additive and idempotent, adding workspaces, memberships, workspace columns across core tables, and session active-workspace state. It dropped a single-row constraint via table rebuild with every existing row preserved under one backfilled workspace. A scratch probe passed 17 of 17 checks, with 9 kept as permanent tests.

At 09:42Z (tick 2), G3 scoped every project, connection, installation, settings, and admin path to the caller's active workspace. Scoped paths return None rather than another workspace's grant, backed by 11 isolation tests. The first run failed 49 tests from one cause. Because v19 backfilled memberships from users, a later user had no workspace and failed every scoped admin check. We fixed that at the source.

At 09:55Z (tick 3), G4 built the workspace switcher, workspaces page, and scoped member and GitHub views. These views were backed by 8 component tests and 6 e2e journeys. One e2e caught the create form announcing an active workspace the API had not switched. We fixed the backend so creation switches workspaces.

After 10:00Z, the operator chose per-workspace feeds. We added gate G7 to the contract as a blocking gate before ship.

From 10:17Z to 10:37Z, G5 held before touching production. Backup verification and column pre-flight had passed, but an unidentified pre-v19 dump appeared at 10:17Z. We marked the goal blocked, paused the cron at 10:29:26Z, and cancelled the in-flight tick at 10:29:55Z before any production write. We then read production back untouched at v18. Operator confirmation at 10:37Z resumed the cron.

At 10:41:59Z (tick 4), G5 applied v19 through the application path. It proved the migration via `information_schema` and row reads rather than the schema marker, then ran a second time to prove idempotency.

At 11:30Z (tick 5), G7 made the per-workspace slug route the only feed, removed the bare feed, and returned 404 on unknown slugs. It refused combined feeds and kept orphan packs off every feed, updated both link builders, and added 6 tests.

At 12:50Z (tick 6), G6 rebased onto a moved main, kept both features across two conflicts, and re-ran every suite on the shipped tree. Results were pytest **309**, vitest **100** tests across 21 files, tsc and build clean, e2e **68**, and app-mode **3**. After a fresh fetch, the manager pushed fast-forward-only and deployed both non-git-connected Vercel roots backend-first (Ready 12:42:49Z). It then verified live routes and production read-back. Creating and installing the org GitHub App with three API environment variables remains an open operator-only item. Until then, the workspace runs in an OAuth mode.

## What went wrong, kept in

Tick 1 wrongly logged that no app-mode suite existed in the checkout, then corrected it with a receipt. The v19 backfill left post-migration users without a workspace, causing 49 failures before the source fix. The create form announced an active workspace switch the API did not perform. Board sync hit two traps. A PATCH returned 200 without moving the card (only a move PUT worked), and immediate read-backs returned the old column. Finally, a lesson patch to a skill file was refused at its 100,000-character ceiling, leaving the lesson in the goal state.

## Why the protocol held

Five mechanics kept the run predictable. The written contract stayed the authority when scope grew mid-flight. G7 entered the contract as a blocking gate rather than an informal side request. Recording baselines at the base commit meant every later count had an anchor. Proving G5 through `information_schema` and row reads instead of a version marker verified actual database state. Holding for 20 minutes on an unexpected dump prevented a speculative production write. At completion, the manager did not assume it had stopped. It paused itself by job ID and verified `enabled: false` from the job row.

## What to copy

- Write a single goal contract with named gates and update it when scope changes mid-flight.

- Run a scheduled manager in fresh sessions on an isolated worktree cut from main.

- Record baseline test counts at the base commit before any gate reports a number.

- Prove schema migrations with schema introspection and row reads, then re-run to prove idempotency.

- Pause and cancel before any production write when an unexpected artifact appears.

- Re-run every suite on the exact rebased tree before pushing or deploying.

- Verify terminal self-pause from the scheduler's job row instead of assuming it took effect.

Write your goal contract with named gates before you schedule your next manager run. Add any mid-flight scope change to that contract as a blocking gate before you ship.
