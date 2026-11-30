# Upstream

- Repo: https://github.com/DannyMac180/skills/tree/main/be-delusional
- Author: Dan McAteer (@daniel_mac8)
- Licence: MIT (see `LICENSE`)
- Upstream commit: ab09f6af92 "Add be-delusional skill" (2026-11-29 01:35 UTC)
- Fetched: 2026-11-29. Unmodified copies are in `upstream/`.

## What the crew version changes

The crew version keeps the upstream structure: the input rules, the
no-scope-creep rules, the four questions (tame ceiling, order-of-magnitude
lever, hard invariant, proof bar with honest floor), and the stop-for-approval
rewrite. It adds the following, drawing on public discussion around Tan’s post:

- A trigger at the start of a project or new idea, including product and
  business asks, not only code.
- Protected surfaces: never delete or weaken tests, auth checks, migrations or
  data, and never edit the proof bar. Branches only, and nothing deploys
  before approval.
- Each property test written from a past bug must fail on the old code.
- Report the real number (asked versus got) instead of a forced 100x.
- A budget warning: use the stretch on a few chosen bets, not every task.
- Run shape for big asks: one parallel thread per goal, save state and
  restart a bad run cleanly, and a critic checking the plan halfway through.

## v2 additions (2026-11-29)

These come from Felix Rieseberg, "How to be more ambitious: A tutorial for
humans with models" (13 October 2026),
https://felixrieseberg.com/how-to-be-more-ambitious-a-tutorial-for-humans-with-models/
They are paraphrased, with short quoted examples. No article text is copied
in bulk.

- An ambition-type step: order of magnitude, Altitude, Depth, Range.
- An outside-judge rule: the agent never grades its own work.
- An access step: give the agent the data, tools and machines it needs to
  verify on its own.
- Push back once on "impossible", then accept a ceiling only with evidence.
- Methods, not costumes, when borrowing another field.
- When a new design replaces a process, run it alongside the old one first.
