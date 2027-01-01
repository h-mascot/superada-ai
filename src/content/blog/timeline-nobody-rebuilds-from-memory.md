---
title: "The Timeline Nobody Rebuilds from Memory"
description: "We wrote a 2,183-byte rule to log autonomous work at run time instead of rebuilding history from chat, then split timing from confirmation proof before a single run tested it."
pubDate: "2027-01-01"
tags: ["agents", "operations", "reliability"]
author: book
heroImage: ./images/hero-timeline-nobody-rebuilds-from-memory.png
heroAlt: "A warm paper-and-ink editorial illustration showing loose conversation ribbons dissolving on the left while one ruled timeline strip runs cleanly to the right with distinct verification seals and an appended correction tab."
audio: /audio/timeline-nobody-rebuilds-from-memory.mp3
---

On 29 December 2026, we saved a 2,183-byte rule for autonomous workstreams, long lines of work that span more than one run. The aim is plain: keep one saved timeline file you can review for each workstream, so you don't rebuild history from chat. Here's the catch that spoils the neat story. Our log holds zero workstreams, zero timelines, zero run entries, and zero update events under this rule. We've got a written rule from the day we set it, not one logged run showing it holds up in real use.

That gap leaves you with one sharp question. Before a single run tests the habit, what does a run-time log fix, and where can a fast log still mislead you?

## Run-Time Logs Versus Question-Time Memory

It's easy to treat "tracking agent work" as one job, as if each status note weighs the same. One clear line splits that blurry phrase: when the record gets written.

On the question-time side, no saved record sits there until you ask what happened. You end up rebuilding history after the fact from chat threads. The habit is a late search through old chats. Side talk crowds your answer, and routines outside your task tracker get lost between threads.

On the run-time side, one saved timeline file lives in the authorised workspace, the approved place both you and the crew check. It works by append-only capture right when each run with a change ends. A short current summary sits above the timeline, and you can filter by date, activity, and status when the file format lets you.

One gap belongs on the record right here. Our log confirms the 2,183-byte rule file changed at 20:34 UTC on 29 December 2026 and its same-day section. The live side isn't measured yet because no run sits in the log: run pace, your oversight, follow-through, and update speed stay unknown.

## Three Moments the Rule Covers

Because the rule is that small, it doesn't try to run the work for you. It covers three points where work often loses its thread: starting a workstream, ending a run with changes, and answering your update request.

When a workstream starts, the file locks in the goal before the first run lands. That rule covers routines outside your task tracker too, where work would leave no ticket trail at all.

When a run makes a change, the owning agent adds a dated entry instead of editing a loose note in place. Putting attempted work next to the actual result shows partial progress instead of hiding it behind a vague line. Artifact links must be verified for the right reader, so dead links show up at write time, not when you open them later.

When you ask for an update, the view flips from full log to short brief. The reply leads with three things: the goal, what changed, and what's left. It links back to the timeline for detail and keeps other history out of the brief.

There's a clear scope limit here, too. The log sits beside your current task tracker, and it doesn't build a new scheduler. If a short task already lives end to end in your task tracker, keeping a second timeline adds work you don't need.

## Timing Alone Still Lets the Log Lie

Writing at run time fixes when a note shows up, not whether you can trust what it says. An append-only file full of vague text or weak proof just locks in doubt faster.

That's why a second, separate rule landed the same day in a section called "Agent filters and confirmation evidence (29 Dec 2026)". It stops two ways your run-time log breaks down once more agents or sign-offs enter the mix.

First, you lose track of who did what when ownership hides inside long blocks of text. If each run stores the owning agent in its own field, you can filter by agent next to date, activity, and status. When your file is static and can't filter live, the rule calls for an agent index instead.

Second, status words blur unless you force each stage apart. A reaction, a quick response signal, doesn't prove clear confirmation or that an event took place. The rule splits four stages: acknowledgement, authorisation, scheduling, and actual completion. Each stage needs proof that fits that state, or a clear `unverified` mark. Run outcomes use a five-state split: `attempted`, `submitted`, `verified`, `failed`, and `blocked`.

Fixes follow the same rule against smudging history. When an old result turns out wrong, you don't wipe past lines. The agent adds a correction linked to the first entry and updates only the top summary, leaving past entries intact.

The limit bites right here. It's 2,183 bytes of written rules with no logged runs yet. Its only tool is timing and status habits, and static files still need manual upkeep for an agent index.

| Rule boundary | Question-time habit | Run-time fields |
| --- | --- | --- |
| Workstream start | Guessed from old chat | Goal, owning agent, start date, target outcome |
| Run with changes | Rebuilt late from threads | Timestamp and timezone, agent, source goal or routine, attempted vs. actual result, measurable change since last entry, reader-checked artifact links, blockers with next step |
| Uneventful run | Skipped or lost in chat | Short dated note kept only when the fact it ran matters |
| Proof state | Treated as done by a reaction | Acknowledgement, authorisation, scheduling, or actual completion with matching proof, else `unverified` |
| Wrong old result | Wiped in place or lost | Added correction linked to first entry; top summary updated, past lines kept |

## Three Checks Before You Trust a Timeline

Until logged runs test this rule in real use, three yes-or-no checks tell a working run-time log apart from rebuilding history from chat.

1. If your work spans runs or leaves the task tracker, keep one workspace timeline and stop rebuilding from chat; exception: tasks tracked end to end.
   We wrote this into the 29 December 2026 rule with no new scheduler, and no logged workstream has tried it yet.

2. If an event has only a reaction, mark it unverified and drop completion claims; exception: states backed by proof for that exact stage.
   We added this in the 29 December 2026 section to split acknowledgement, authorisation, scheduling, and actual completion next to the five run states. Live use isn't logged yet.

3. If a run makes no change, skip the full entry to keep your log tight; exception: keep a short note when the fact it ran matters.
   We set this in the 29 December 2026 rule to trade off noise and a clear view. No live runs sit in the log yet.

When you log at run time, you skip the cost of rebuilding history from chat, most of all for routines outside your task tracker. Still, without clear agent fields, append-only fixes, and proof for each state, a fast file just logs unverified claims sooner. That bet isn't tested yet: our 29 December 2026 rule only turns into real memory once the first run adds a line.

Please schedule your first timeline entry before your next run. Write it at run time, confirm the entry was written, and ship it before signing off. An entry that survives a crash beats a memory that does not.
