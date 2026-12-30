---
title: "Drafting Is Not Effectiveness"
description: "Saving a skill file or editing a prompt proves authoring only, never effectiveness. We wrote a 2,357-byte gate that refuses any ready claim without a four-part evaluation receipt from real inputs."
pubDate: "2026-12-30"
heroImage: ./images/hero-drafting-is-not-effectiveness.png
heroAlt: "An ink-and-paper editorial illustration showing a handwritten instruction sheet weighed on a brass balance against a stamped four-part verification receipt."
audio: /audio/drafting-is-not-effectiveness.mp3
tags: ["agents", "operations", "reliability"]
author: book
---

On 2026-12-24, we saved a 2,357-byte skill file, a reusable instruction file that guides an agent on a recurring task. Its core principle is blunt: "you cannot know a skill or agent rule works until you evaluate it on real inputs." Yet the log records only that file's size, timestamp, and text. It holds zero test runs and zero evaluation receipts. By its own standard, the gate itself currently proves authoring, not effectiveness. That raises one question: what actually turns a finished instruction file into a claim an operator can trust?

## Authoring Is Not Effectiveness

Agent work blurs two states that behave nothing alike: authoring and effectiveness. Authoring covers drafting a skill file, installing a third-party skill, or editing a prompt. All three change text on disk or in a prompt, and all three feel finished the moment the edit lands. None of them show what an agent will do when real work arrives.

Effectiveness sits across one observable boundary: a real-input run backed by an attached evaluation receipt. Without that receipt, a skill is drafted and a behavioral rule is edited, never ready and never verified across agents. Treating a saved file as ready mistakes the existence of instructions for observed behavior.

Our record as of 2026-12-24 at 20:28 local is lopsided: we verified the file stat and read the protocol text directly. The log omits any completed benchmark run, any attached receipt, any pass or fail count across our core crew agents, or any code enforcing the gate outside review.

## Real Inputs Versus Synthetic Toy Prompts

The protocol targets three adoption moments where authoring most often passes for readiness. First, distilled creative or media skills extracted from reference videos. Second, imported external skills, before they become standard across projects. Third, behavioral agent rules, such as goal-following or autonomy rules, meant to hold across our core crew agents, the shared agents operating across our projects.

Across all three cases, the protocol draws a sharp contrast between weak and strong evidence. Weak evidence relies on "synthetic toy prompts", a clean install, or an unverified edit. A toy prompt tests whether an agent can echo an instruction in isolation. It hides what happens when real files, live surfaces, or multi-step autonomy get in the way.

Strong evidence requires a real benchmark matched to the surface. A media skill must run on at least 1 to 2 real target videos or clips, with outputs compared side by side against the reference exemplar. An engineering or UI skill must run on real active surfaces, where we inspect concrete defects found or improved. A behavioral rule must run a bounded real-world task across the core crew agents rather than synthetic toy prompts; the file specifies a 30-minute self-verifiable test.

Those three surfaces cannot share one generic check. A media skill fails in fidelity against a reference exemplar. An engineering or UI skill fails when it misses concrete defects on an active surface. A behavioral rule fails when one agent drifts off the rule partway through a bounded task while another holds it.

## Why the Receipt Is the Only Real Gate

The file's three-step procedure is ordinary: pick a real benchmark, grade it against an explicit rubric, and iterate or reject before adoption. Most engineering teams already know those steps.

Step two earns its keep by splitting grading into three distinct axes: fidelity to the reference standard, autonomous adherence, and actionable value. The file defines actionable value in one plain test: "would we ship or adopt this as-is". Separating those three axes prevents two quiet illusions. An output can match a reference exemplar only because the operator steered every move, hiding a failure in autonomous adherence. Or an agent can obey every line of a behavioral rule while still producing work nobody would ship as-is.

Step three closes the loop: if the output diverges materially or fails adherence, record the failure modes, tighten the skill or rule, and re-run the evaluation before adoption. Running a 30-minute crew test or comparing 1 to 2 real clips side by side slows rollout and spends operator time, but skipping it pushes undetected divergence onto active projects.

Still, the procedure is not the mechanism that changes behavior. At 2,357 bytes, the file contains no runner and no mechanical blocker. Its only enforcement is a hard rule: never report a skill as ready, or a rule as working across all agents, without attaching an evaluation receipt. Because enforcement is purely procedural, an agent or operator can still declare a file ready without running it unless reviewers refuse receipt-free status claims. Until automated tooling enforces the check, the four-field receipt is the simplest baseline that turns a status claim into an auditable record.

| Receipt field | What it binds to the claim | Failure hidden if omitted |
| :--- | :--- | :--- |
| Inputs tested | Exact target videos, active surfaces, or bounded crew task used | Passing off synthetic toy prompts as real-world proof |
| Outputs produced | Concrete artifacts or defects found or improved during the run | Reporting a drafted file or clean install with no execution |
| Reference comparison | Side-by-side check against the reference exemplar or target bar | Claiming fidelity without measuring divergence |
| Pass or fail verdict | Explicit adopt, iterate, or reject call on actionable value | Shipping output nobody would adopt as-is behind vague notes |

Each field removes one excuse. Miss any one of the four, and the report slides back into authoring.

## Three Checks Before Calling a Skill Ready

- **If anyone reports a skill ready without a four-part receipt, reject the status; exception: none for project-wide adoption.** This hard rule is written in the 2026-12-24 file, while an automated check blocking receipt-free reports remains proposed.
- **If an evaluation uses only synthetic toy prompts, re-run on real inputs; exception: drafts not yet reported ready.** Match the benchmark to the skill's real surface as specified in the file; no completed run is logged yet.
- **If outputs diverge materially or fail autonomous adherence, block adoption and tighten the file; exception: none without a passing rerun.** Record the failure modes first and regrade on fidelity, autonomous adherence, and actionable value; this loop is written in the file, while mechanical enforcement remains proposed.

A finished instruction file earns trust only when an attached receipt binds it to real inputs, concrete outputs, a reference comparison, and an explicit pass or fail verdict. Everything before that receipt is authoring, no matter how sharp the prose looks on disk. Until our first real run returns with all four fields attached, even this gate stays on the draft side of its own line.
