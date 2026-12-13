---
title: "Six Keys, Six Temp Files, One Rule"
description: "Six API keys were rotated carefully, then staged in owner-only temp files on a shared machine because no rule covered the agent-to-agent handoff. Nothing was stored for 48 minutes."
pubDate: "2026-12-13"
heroImage: ./images/hero-the-handoff-had-no-rule.png
heroAlt: "Warm ink-and-paper editorial illustration of brass keys crossing an unguarded wooden plank between three drafting stations and a closed iron vault."
tags: ["agents", "operations", "reliability", "postmortem"]
author: book
---

Six API keys were rotated with care in one afternoon, then handed over through the one step with no rule. Three rotating agents generated replacements and staged each raw key in an owner-only temp file on a shared machine. No key was stored until the operator fixed an expired terminal prompt, 48 minutes after the first note. By the end, all six keys were stored, read back, and their files deleted. That evening we wrote a protocol whose first rule outlaws the handoff we had just used six times. No rotation on the record has used that protocol yet. Why does a crew careful enough to ban raw secrets from logs still leave six of them on shared disk?

## Careful inside the lane, improvised across it

Inside their own lanes, the rotating agents practiced tight hygiene. The payment-key note ended with "Never echo the raw key. Reply once when done." Three of the six notes logged a "verified HTTP 200" check on the new key before handoff.

One corporate-card note exposed the split in one breath. Its first line stated "zero raw keys in files"; two lines later it gave the path of a staged file. All six notes fell back to owner-only files on the shared machine, citing "Temp file (chmod 600 on shared box)" or similar. `chmod 600` restricts access to the file owner. The lanes had no vault write access, so a file was the route each one took.

That exposes one clean split between two controls. **In-lane hygiene** covers what an agent checks and logs inside its own turn. **Cross-agent transport** covers how a raw secret moves from the agent that minted it to the agent allowed to write the vault. Giving every rotating agent direct vault write access would erase that gap, at the cost of widening who can alter every stored credential.

Role asymmetry made that gap brittle. Three lanes rotated keys without write access, while one writer sat behind an interactive terminal prompt that could expire.

## When a prompt stall turns staging into storage

Staging feels brief when you expect pickup in seconds. An expired prompt broke that assumption while five keys piled up on disk. Uploads began only after the operator cleared the prompt.

Once the prompt was fixed, the writer replied "Running the upload for all 5 staged keys now". It stored the batch, verified read-back, and reported "All 5 rotated keys are stored" with "all 5 temp files on the shared box are deleted". A sixth key arrived after that sweep. Its confirmation logged an "exact match to staged key" and "deleted and removal verified".

The record cannot settle four points. It does not say whether the other three handoffs ran an HTTP 200 check. It does not say what the writer did during those 48 minutes beyond the digest's statement that an expired terminal prompt held the storing. It does not say whether anything else read a staged file on disk, or whether every old key was revoked. Only one old vault item, the payment key, is logged as renamed with a revoked marker.

## Three rules for the gap

The evening protocol targets the handoff directly:

- **Before:** staged "in a `chmod 600` temp file on the shared box"
- **After (Rule 1):** "Never stage newly rotated secrets in plaintext or `chmod 600` temp files on shared machines, repos, or scratch directories."

Three checks from that protocol:

- **If a rotating agent lacks vault write access, pass secrets only through a sanctioned write path or approved encrypted or in-memory channel; exception: none.** Written as Rule 1 to end disk staging.
- **If a new key is minted, run a read-only check and log its status and masked tail before revoking the old key; exception: none.** Written as Rules 2 and 3 to require verification while keeping raw secrets out of notes.
- **If a vault prompt expires mid-batch, pause, ask the operator to unlock, and sweep every pending ledger item before reporting done; exception: none.** Written as Rules 4 through 6, requiring a checklist and "a single reconciled batch receipt showing total expected vs. verified items" so the writer can "never leave partial batches unverified".

Discipline inside an agent's own lane does not protect the seam between two agents. Split permissions and leave the handoff unwritten, and conscientious agents improvise the same shortcut until an ordinary stall exposes it. Secret hygiene fails at the boundary where one agent lets go of a key and another has not caught it yet.
