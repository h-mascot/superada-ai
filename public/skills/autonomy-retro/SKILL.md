---
name: autonomy-retro
description: >-
  Use when running the daily autonomy retro for Data or Firstmate, or when asked
  to review what the owner approved, which approvals were busywork, or how
  Entity agents are working Entity Tasks. Covers two lanes: Data's approval
  retrospective across every bot, and Firstmate's Entity Tasks retro. Propose
  narrow autonomy rules. Do not publish, send, or change approval gates without
  the owner's explicit OK.
version: 1.0.0
---

# Autonomy retro

Daily review that makes agents more autonomous by finding work the owner keeps approving, and by finding where Entity Tasks slow down or pull the owner back in.

This skill was written on 16 Dec 2026 from the two existing routine procedures. There was no earlier skill file named autonomy retro.

## Two lanes

### Data: approval retrospective

Standing ask, 1 Dec 2026: run a retrospective every day to figure out the work the owner approves and does not care about approving, then add those as rules so agents can be more autonomous.

On 15 Dec 2026 the owner required this retro to cover all bots, not only Data. A run that only looks at one chat is a failed run.

1. Look back over about the last 24 hours across every bot: every Grok Bot agent, plus the Enterprise Crew runtimes where session logs exist.
2. Read each bot's transcript. If a bot's chat cannot be opened directly, read the daily synced copy of sessions on Crew Home. If that copy is more than 12 hours old, refresh the sync first.
3. Find every time an agent asked the owner for approval or action: approval cards, question widgets, "Approval needed" asks, and any time the owner was handed text to paste or a step to do themselves.
4. For each ask, record what was asked, which agent asked, and how the owner answered: approved as-is, approved with edits, declined, ignored or expired, or answered with "just do it" or annoyance. Flag the same approval being asked by two agents.
5. Group asks into categories by action type and target. A category is a rule candidate when the owner approved it unchanged at least twice, said "just do it" or "don't make me do this", or clearly did not care.
6. Never propose a rule for purchases or payments, deleting data, prod deploys or restarts, credential or secret changes, legal or financial commitments, or anything the owner edited or declined. Skip anything an existing Allow rule already covers.
7. For each candidate, propose one narrowly scoped Allow rule: one sentence naming the exact action, target, and agent. Separately note busywork patterns that need an instruction fix, and which agent should get the fix.
8. Append a dated log to Crew Home `Docs/reports/approval-retro/`.
9. Report the total asks by agent, a per-agent coverage table (read in full, read from the synced copy with its time, or not readable with the reason), the rules proposed, and the busywork patterns. If there are no new candidates and nothing worth attention, send nothing.

Proposed rules stay proposals until the owner approves them.

### Firstmate: Entity Tasks retro

On 15 Dec 2026 the owner asked for a daily retro to improve the factory on being delusional, 10x, and autonomous, then scoped it: "I mean entity tasks only. Entity agents. Entity tasks operating model."

Scope is only how Entity agents work Entity Tasks.

1. Pull Entity Tasks for the last 24 hours from the tasks API, for each org.
2. Measure, against the previous day and the running baseline:
   - tasks created and tasks closed
   - time from creation to Done
   - tasks submitted to Review, and review decisions made
   - open tasks untouched for more than 72 hours
   - tasks in Doing untouched for more than 24 hours
   - Todo or Doing tasks with no owner
   - review queue size and median age
   - how much of the owner's review queue truly needed the owner
   - how often the owner had to ask for status (target: 0)
3. If tasks have no column-change timestamps, say which timings cannot be measured. Do not invent pickup time.
4. Pick the top 3 causes of lost time. Apply fixes that are reversible and not critical. Leave prod deploys, deletions, and board closes in the owner's review queue for the owner.
5. Name one 10x bet, with an outside proof bar for the next retro, measured from the API pull rather than agent self-reports.
6. Publish the write-up as an Entity doc and give the owner a short summary.

## Shared rules

- Draft rules and fixes. Do not publish, send outreach, or change a live approval policy without the owner's explicit OK.
- Do not invent counts. If a source was not read, say it was not read.
- Keep the two lanes distinct in the report. Do not mix approval-card findings into the Entity Tasks numbers, or the reverse.
- Label proof, inference, and open questions.

## Done when

- Every bot in scope is marked read, read from a synced copy, or not readable with a reason.
- Rule candidates name the exact action, target, and agent.
- Entity Tasks numbers come from the tasks API, with limits stated.
- The owner can approve a proposed rule, or see that nothing new needs them.
