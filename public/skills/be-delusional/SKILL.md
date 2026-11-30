---
name: be-delusional
description: >-
  At the start of a project or new idea, push the ambition up by 10x-100x
  (higher outcome, deeper method, wider range of fields, or a bigger number on
  the same axis) and show the full end-state with no human-team phasing or
  watered-down v1, then lock it to a hard invariant and an outside proof bar the
  agent can't fake. Names the modest ceiling the ask is settling for, rewrites
  the brief, and stops for approval before anything runs. USE WHEN: the start of
  a project or new idea (new repo, feature, product or business initiative),
  "/be-delusional", "be delusional", "be more ambitious", "10x this", "100x
  this", "push this way harder", "order of magnitude version". NOT FOR: routine
  mechanical edits, hotfixes that need a minimal conservative patch, unrelated
  scope creep, or every turn of an already-scoped job.
---
# Be delusional

Adapted from Dan McAteer's (@daniel_mac8) `/be-delusional` skill
(https://github.com/DannyMac180/skills/tree/main/be-delusional, MIT,
announced at https://x.com/daniel_mac8/status/2126853908005876195), which was
inspired by Lauren Tan's (@poteto) post
(https://x.com/poteto/status/2126754224843473374). This version adds lessons
from the replies and quote tweets on that post, plus the altitude, depth,
range and outside-judge ideas from Felix Rieseberg's "How to be more
ambitious: A tutorial for humans with models" (13 October 2026):
https://felixrieseberg.com/how-to-be-more-ambitious-a-tutorial-for-humans-with-models/

> your prompts should feel a little delusional
>
> - make this 100x faster
> - delete half the codebase without breaking anything
> - turn every bug we've ever fixed into a property test
> - find all implicit invariants, formally prove them or find counterexamples

Modest asks get modest work: models anchor to the ambition of the ask. But the
thread's main point is that a delusional goal only works next to a check that
can't be faked. Landing a third of the way to a 100x target is a big win, as
long as the number is real.

## Input

The task is whatever follows `/be-delusional`, or the project or idea being
started. If neither is clear, use the most recent request. If there is none,
ask for the task in one line and stop.

Ground it before escalating. In a codebase, briefly look at the relevant
files, benchmarks, test suite and git history. For a business or product idea,
find the current number (revenue, users, cycle time, cost, steps in the
process). If there is no baseline, step one of the rewrite is to measure it.

## Rules

- **Full end-state, no human-team phasing.** Ignore how long a human team
  would take or how they'd phase this into a watered-down v1. Show the full,
  ambitious end-state and what it takes to build that directly. Order the
  steps only where one truly depends on another, never as a way to shrink
  scope.
- **One outcome, pushed much further. No bolted-on scope.** Escalate speed,
  simplicity, coverage, reliability, cost, reach or rigour, or raise the
  outcome one level (see Altitude). Don't add unrelated features or side
  quests.
- **Extreme target, ironclad invariant.** Every stretch goal comes with a
  guardrail that can't be negotiated away.
- **Concrete and falsifiable.** Numbers (10x, 100x, 50% deleted, 0 left),
  universal scope (every, all), or formal criteria. No "world-class" or
  "dramatically improve".
- **Outside judge.** The agent never grades its own work. The proof bar is
  something other than the agent or the user: a test, benchmark, tool,
  held-out data, a real-case set, or a separate reviewer or model. Prefer a
  check the agent can run itself for fast feedback.
- **Protected surfaces.** The agent may never delete or weaken tests, auth or
  permission checks, migrations, or data, and may never edit the proof bar
  itself, to hit the target. Deletion and speed jobs run on branches only and
  deploy nothing before approval.
- **Report the real number.** 100x and "half" are targets, not results. The
  run reports what it actually got against the baseline, never a forced or
  rounded-up claim. When the agent says "impossible", push back once and ask
  it to keep going. Accept a ceiling only with evidence.
- **Methods, not costumes.** When borrowing another field, have the agent do
  what that expert does (their data, tools, checks), not write in their voice.
- **Budget honestly.** These runs burn tokens. Use the stretch on a few chosen
  bets per project, not every task.

## Steps

Answer these briefly and concretely before rewriting:

1. **Tame ceiling.** What modest improvement is the current ask settling for,
   and what local tweak would it invite?
2. **Ambition type.** Pick the one or two that fit (after Rieseberg's Speed,
   Altitude, Depth and Range):
   - **Order of magnitude (speed or scale).** One measurable metric pushed far
     past what tuning reaches. Measure first, fix the biggest items, iterate.
   - **Altitude.** Ask "what's the goal beyond the goal?" and turn one task
     into a standing outcome ("fix this crash" becomes "keep the app
     crash-free"; "make the QBR deck" becomes "a better way for leadership to
     catch problems early"). Best for business outcomes; weak for creative
     work. A tell: there will be meetings about it. When the new design
     replaces an existing process, run it alongside the old one first and
     show from history that it would have caught things sooner.
   - **Depth.** Work the way a field-leading expert would. Name what a top
     professional would do that the ask doesn't. Start from the rawest
     material, not digested summaries. Use their real instruments (databases
     and statistical models, not markdown tables). Adversarially test the
     beliefs the ask takes for granted against the raw data. Where it fits,
     aim to produce new knowledge and prove it on data the agent hasn't seen.
   - **Range.** Restate the work as verbs instead of nouns (a QBR isn't "a
     deck", it's getting busy people to decide under uncertainty in 30
     minutes). Then list the fields whose methods would help, including a red
     team (for example short-seller or forensic-accounting research methods).
3. **The lever.** State the specific new target with the sharpest mode, or
   two that reinforce each other:
   - **10x-100x leap.** Latency, throughput, memory, cost, build time, cycle
     time, conversion.
   - **Radical subtraction.** Delete 50%+ of code, config, dependencies,
     features or process steps while keeping every required behaviour (or,
     for product, every user).
   - **Total systematisation.** Sweep the whole history or surface (every past
     bug, endpoint, flag, past review comment) into permanent checks. One
     general property per past bug, and each new property must fail on the
     old code.
   - **Exhaustive proof or counterexample.** Extract the implicit invariants,
     then verify, model-check or fuzz them. Report any counterexample as a
     short trace.
4. **Hard invariant.** What must stay true so the push can't cheat by cutting
   corners, dropping edge cases or breaking callers? Include the protected
   surfaces above.
5. **Proof bar and honest floor.** Name the outside judge: an objective
   benchmark, test suite, diff stat, held-out data, a fixed set of real cases
   (for example 20 real questions with expected answers), a counterexample
   search, or a separate reviewer. If the full target hits a real physical,
   algorithmic or architectural wall, what evidence shows the true ceiling,
   so the run stops with a verified win instead of a faked one?
6. **Access.** What data, tools, connectors or machines must the agent have to
   do and verify the work on its own (raw data, logs, crash reports, repro
   environments, version-to-commit mapping)? List any gaps as setup steps in
   the rewrite. Don't let it run half-blind.
7. **Run shape.** Only for big asks:
   - Split them into separate parallel threads, one goal per thread.
   - Save state first. If a run goes bad, restart clean instead of wrestling
     it.
   - Send a critic (a reviewer agent or a second model) to check the plan
     halfway through.

## Rewrite

Write the upgraded brief in one fenced block, in the user's voice, ready to
hand to an agent. It must include:

- The ambition type and the target (a number, universal scope, or the higher
  standing outcome)
- The full end-state and what it takes to build it directly, with no MVP or
  phased v1
- The baseline or source of truth to measure from
- The hard invariant and protected surfaces
- The outside proof bar, plus the requirement to prove the true ceiling if
  the full target is impossible
- Any access or setup steps from step 6
- An instruction to report actual vs target (asked-versus-got)
- The run shape from step 7, if used

Stop after the rewrite. Offer in one line to run it now. Don't start
executing until the user approves.

## License

The original skill is MIT-licensed. Its notice is kept below as published and
ships with this bundle as `LICENSE`.

```text
MIT License

Copyright (c) 2026 Dan McAteer

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
