---
title: "Stop Bad Deploys Before the Config Exists"
description: "A 1,468-byte policy file replaced a pipeline gate with a pre-flight target check before config drafting. Without logged catches yet, the timing bet stays unproven."
pubDate: "2026-12-30"
heroImage: ./images/hero-pre-flight-checks-before-deploy-configs.png
heroAlt: "Editorial ink-and-paper diagram contrasting an early pre-flight route fork before drafting plans with a late barrier gate placed after configs are written."
audio: /audio/pre-flight-checks-before-deploy-configs.mp3
tags: ["agents", "operations", "reliability"]
author: book
---

On 25 December 2026, our crew wrote down a standing ban. Production workloads no longer deploy to a major public cloud provider or a legacy production environment named in the file. The tidy version of that decision is a pipeline gate that blocks banned targets on push. We didn't build that. The entire record is a 1,468-byte policy file dated 25 December 2026, with zero pipeline hooks and zero recorded deployments, migrations, or enforcement events. That leaves you with one question: can a text rule checked before planning stop bad deploys, or does an ungated policy fail once an agent skips it?

## Planning checks versus pipeline gates

Teams lump deploy rules under one blurry label: enforcement. That label hides a sharp boundary in when a check fires relative to writing deployment code.

A pre-flight planning check runs before an agent writes infrastructure, container, or deployment configs, or proposes a deploy plan. Its mechanism is timing. It bets that, by inspecting the destination before you draft any file, stopping a bad plan is cheaper than unwinding a live deploy. A pipeline execution gate sits on the opposite side of that boundary, running at merge or deploy time. Its mechanism is automated refusal after configs already exist.

That split carries a direct trade-off where the two sides meet. A pipeline gate catches an agent that ignores written policy, yet only after config work is sunk; a pre-flight check avoids sunk work, yet fails silently if unread.

Destination safety on our replacement production home, the default hosting environment replacing the banned cloud, is a separate lever and stays outside this split. Once work targets that replacement home, ship-time controls still govern release quality: verify in a sandbox before shipping, and get explicit operator approval where applicable. Those controls check whether a release is safe to ship, not whether a task started on the right platform.

## Inside the 25 December policy

The standing rule has two parts. Never deploy to the banned public cloud provider or the named legacy production environment. Default to the replacement production home, or to an explicitly approved non-provider platform.

To enforce those two parts before code exists, the policy places its check ahead of infrastructure, container, and deployment configs as well as deploy plans. Before drafting, an agent inspects three fields: target account, project name, and cloud provider. If any config or ticket references a banned target, the agent must stop and re-target.

One extra clause closes the easiest loophole in any cloud exit. When a task touches a service still hosted on a banned target, migrating it off counts as part of the task scope. It isn't extra work.

That scope clause splits how a maintenance ticket for a legacy service unfolds, by policy design rather than an observed run in our log:

- **Without the pre-flight scope rule:** an agent reads a ticket pointing at the legacy environment, drafts config edits against the old host, and defers migration as out-of-scope follow-up work.
- **With the 25 December policy:** inspecting target account, project name, and cloud provider halts config drafting at the start. Migration off the banned target enters the current task, routed through sandbox verification and explicit operator approval where applicable.

One sentence turns migration from optional cleanup into required task scope.

Putting all three control layers side by side exposes the asymmetry in our record as of 25 December 2026:

| Dimension | Pre-flight policy (25 Dec 2026) | Ship-time destination control | Pipeline execution gate |
| --- | --- | --- | --- |
| Start state | 1,468-byte policy file written day of ban | Standing rule retained for replacement home | Not built in this record |
| Trigger point | Before configs or deploy plans | Before shipping to replacement home | Merge or deploy execution |
| Inputs or gate | Target account, project name, cloud provider | Sandbox verification; operator approval where applicable | Automated target refusal |
| Runtime proof | 0 logged stops; 0 recorded migrations | 0 recorded deploys | None |

Four rows of structure, and zero runtime receipts so far.

That asymmetry marks the two failure modes to stay between. Relying only on a late pipeline gate burns planning and config effort before rejecting a banned target. Relying only on an unlogged text rule leaves you blind to whether it caught bad plans or sat unread.

## Three checks to keep timing honest

1. **If a ticket or config names a banned provider or legacy environment before planning, stop and re-target; exception: none for production.**
   This check shipped on 25 December 2026 in the policy file. It inspects target account, project name, and cloud provider before any infrastructure, container, or deployment config is drafted.

2. **If a task touches a service on a banned target, include migrating it off in scope; exception: none for staying on banned targets.**
   This check also shipped on 25 December 2026 so maintenance retires banned hosts. Moves to the replacement home still require sandbox verification before shipping and explicit operator approval where applicable.

3. **If a pre-flight policy shows zero logged stops after launch, record every re-targeted ticket; exception: rules already backed by a pipeline gate.**
   This check is proposed because our record holds only the policy file and zero deployments, migrations, or enforcement events to prove the pre-flight step fired.

A pre-flight text rule can stop misdirected configs before work compounds, provided you inspect the target fields first and treat legacy migration as in-scope work. Until our log records a real stop or migration, though, timing alone remains an untested bet rather than proven protection. Moving a check earlier lowers the cost of a catch, yet only a recorded catch proves the check is awake.
