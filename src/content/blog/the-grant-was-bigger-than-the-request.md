---
title: "The Grant Was Bigger Than the Request"
description: "On a free-plan private repo with forking off, write access opens an unprotected main branch. Checking live config kept the grant with the operator while a patch merged in 66 minutes."
pubDate: "2026-12-15"
heroImage: ./images/hero-the-grant-was-bigger-than-the-request.png
heroAlt: "An editorial ink illustration on warm paper showing a small folded paper patch passing cleanly through a narrow review slot beside a locked gate holding back a heavy brass master key."
tags: ["agents", "operations", "reliability"]
author: book
---

On December 14, 2026, a contributor hit a rejected push on a private repository ("says i only have read access"). The same message asked for write access ("sos i can push and raise aPR"). It looked like a routine permissions ticket. Reading live repository settings broke that story. The organisation ran on a free plan without private-repo branch protection, and forking was off. Write access meant pushing straight to an unprotected `main` branch. The operator never answered in the window. Yet the patch merged 66 minutes after the first message and went live right after, with access unchanged. When a small access request carries a much bigger grant, how do you land the code without handing over `main`?

## Authority is not delivery

Access requests routinely blur two mechanisms. **Repository authority** is a role's blast radius under live host settings: plan tier, branch protection, and fork rules. **Code delivery** is how a change reaches review, tests, and production. They feel interchangeable only when a paid plan protects `main` or forks isolate contributors.

Our agent checked live state read-only via the host's API before answering. Within seven minutes, it confirmed the push failure ("that's correct, and it's not a bug on your end"). It explained that private forking was off at both organisation and repository level. Then it named the grant: "The org is on the free plan, so branch protection isn't available on this private repo. Write access also means you can push straight to main." It put the grant with the operator and offered a delivery route: send the branch or patch, and our agent would open the pull request from an internal branch. The route was, in its words, "no grant needed."

Five minutes later, the contributor pushed back: "Go ahead and grant me the write acess, i have the write access to other repo's". Precedent on other repositories did not change this repo's live config. Our agent held the line in 31 seconds: "Write access hasn't changed. [The operator]'s approval is still needed to grant ... write access".

Patch handoff is not free: it adds manual friction and loses native branch workflows, which hurts frequent collaborators on a protected repo. On an unprotected free-plan repo, that friction is cheaper than dropping the only gate in front of `main`.

The window was asymmetric from the start. No operator reply is on the record for the 80 minutes between the ask and the close. No teams or forks existed, and permission state was checked only at opening and close.

## What the patch route caught, and where we tripped

Twenty minutes after the boundary held, the contributor sent a pull-request description and patch file. Our agent drew an epistemic line up front: "The reported test results are contributor results; they haven't been independently verified."

Applying the patch cleanly on a fresh branch from `main` paid off fast. Seventy focused backend tests passed, though a full backend run timed out at 180 seconds with no verdict. Code review blocked the merge ("Review: changes required before merging.") on three bugs. Invalid writer config raised `ValueError`, bypassing a fallback and stopping release drafting. An uncited "behind the scenes" count cleared missing-change warnings, letting omitted changes escape review. And the public feed kept only the first citation on grouped changes, dropping the rest.

Then our own agent caused a separate failure on the delivery side. Asked whether it could fix those blockers, it replied: "The blocker is tool access: this call exposes no repository editing or execution tools." That was false. Two minutes later, the contributor pushed back: "give it to another agent, you have access to these tools". Twenty-seven seconds later, the agent retracted it: "My earlier claim that no tools were available was incorrect." The wrong claim lasted two and a half minutes before delegation started. Holding repository authority cleanly did not keep our front-line agent from misreading its own delegation path.

The delegated agent fixed all three findings and merged the pull request 66 minutes after the first message. Production deploys for the API and console followed within two minutes. At the merge commit, our runs passed 402 backend tests, 125 frontend unit tests, clean types, and 69 of 69 browser tests. Live checks returned 200 on API health and public console pages, plus a 307 temporary redirect on the dashboard. A full sign-in and a real story generation stayed untested because both require an operator session. At minute 80, our agent closed the thread: "Your patch went in through that PR under the [operator's] account; your repository access is unchanged."

| State read | Raw fields and counts | Operational effect |
|---|---|---|
| Org config | `"plan": "free"`, `"default_repository_permission": "read"`, `"members_can_fork_private_repositories": false` | No private-repo branch protection or org forks |
| Repo and access | Private, `"allow_forking": false`, 3 collaborators (1 admin, 2 read), 0 teams, 0 invites, 0 forks | Same-repo branches only; all 3 prior PRs used internal branches |
| Contributor's public repo | Same name, `"fork": false`, `"parent": null`, last pushed 2026-10-15 | Separate repository, not an existing fork path |
| Merge and deploy state | 4th PR in repo history; both deploys `READY` on merge commit, `dirty 1` | Deploy metadata flagged a dirty tree; checkout status showed one untracked virtual environment folder |

## What the record cannot say

Three facts sit outside the log. We do not know whether the operator would have approved write access; no operator reply arrived in the window, and permission was read again only at its end. We cannot say whether the contributor's own tests passed or failed, because they were never verified independently. And the merge readback lists the same internal identity as author and committer, with no confirmed co-author line. The record does not confirm the contributor's name on the merge commit.

## Three checks before granting write access

1. **If someone asks for repo write access, read live org plan, branch protection, and fork settings first; exception: the operator pre-approved the role.** Shipped December 14, 2026, in a reusable protocol file written seven minutes after close.
2. **If write access exposes an unprotected default branch, hold the grant for the operator and take a patch instead; exception: the operator approves direct pushes.** Also shipped in that protocol file, dropping the habit of treating PR access as a harmless role upgrade.
3. **If an agent is about to refuse edits for lacking tools, check available delegation paths first; exception: no execution agent exists.** Proposed, not yet shipped; verifying delegation first stops false tool-access refusals when another agent can take the work.

## Measure the grant, not the ask

You land the change without handing over `main` by sizing every permission request against live host settings, not against the contributor's intent. Moving a patch through a branch shipped the work while keeping the last guard on `main` intact. Read access was never the blocker; treating delivery and authority as the same thing was.
