# Ledger · Lumiverse extension

Delta-based tracker for the **GM's Notebook** and **Bonds** prompts. The model writes only what changed each reply. The extension:

- rebuilds the true state from the chat,
- hides old tracker blocks from the prompt,
- injects one compiled **Current Info** block,
- shows the state in a floating window you can drag and collapse to a small pill, styled to sit beside a `// NPC THOUGHTS`-style HUD (near-black panel, lavender accent, monospace, lit-cell meters). Tabs: **Bonds** (cards sorted by BOND: name chips in each character's palette colour, BOND/Spark/Grudge meters, tier, tags and a filter; lavender for high platonic tiers, pink only for `rom` pairs), **Notes** (threads, reminders, checks), **Scene** (scene values, inventory, cast) and **⚙** (settings and audit).

## How it works

| Goal | Mechanism |
|---|---|
| **Delta updates** | Each reply ends with a short `<ledger>…</ledger>` footer of change lines, hidden in the chat display (`+T …`, `~T3 …`, `-D2`, `B Elen↔JohDav s+2`). No full notebook or 💚 block is regenerated. |
| **One Current Info injection** | A prompt interceptor compiles the notebook, palette, scene, inventory and every bond (with its next Sparks threshold and tier) into one system message. It goes `injectDepth` chat turns from the end (default 1: just before your latest message). |
| **Old blocks stripped** | Tracker blocks are removed from chat-history turns before the prompt is sent. The chat itself is never modified, so every historical footer stays visible as a collapsible card. |
| **Swipe-safe rollback** | Nothing is stored. State is recomputed each time from the **active swipe** of every message, so swiping, editing or deleting a reply undoes exactly its changes. On regenerate/swipe, the reply being replaced is excluded (`excludeMessageId`). |
| **Bonds math in code** | Thresholds 4/6/8, trope and family offsets (floor 2), the Sparks → BOND conversion, Grudge ≥ 3 / ≥ 5 effects, the per-turn Sparks cap (+2, +4 for milestones), the foe/obst/fate caps, the betrayal −3, and the climb lock after a drop of 2+ are all applied deterministically. |

The model still judges which acts earn Sparks, slights, milestones and repeat diminishing, and follows the behavioral trope and family rules.

## Delta syntax

```
<ledger>
+T JohDav contract dispute: unresolved; ledger pending<br>
~T3 Ledger found in the safe<br>
-D2<br>
H 21:40<br>
S sleep debt: 1 night<br>
I +rope<br>
P MarCro=#4a90e2 Reg2 Sharp<br>
B Elen(tsun)↔JohDav s+2 [pine]<br>
B Elen↔MarSmi g+1
</ledger>
```

- **Notes:** `+R` / `+T` / `+D <text>` add a note; `~T3 <text>` rewrites it; `-T3` drops it. Ids are assigned by the extension and never reused.
- **Scene:** `H <time>` sets the hour. `S key: value` sets any scene value; `S -key` removes it.
- **Inventory:** `I +item` / `I -item`.
- **Palette:** `P Handle=<hex> RegN Wit`.
- **Bonds:** `B A↔B` takes these tokens:
  - `s±N` Sparks, `g±N` Grudge, `b±N` direct BOND change
  - `!` milestone, `repair`, `betray`, `rom` / `-rom`
  - `[family,…]` family tags; `A(trope,…)` trope codes
  - `=B/S/G` absolute correction
  - `-B A↔B` removes a pair.

Also accepted: the earlier `<details><summary>📓 Δ</summary>` (or `💚 Δ`) footer, and legacy `[R] text` lines inside a delta.

**Hidden in chat:** `<ledger>` footers are removed from the message display by a host tag interceptor, even while a reply streams. Older `<details>` tracker blocks (📓 Δ, 📓 GM'S NOTEBOOK, 💚) are hidden inside message bubbles too; ordinary spoilers aren't touched. This is display-only: saved messages keep the blocks, because Ledger rebuilds its state from them. Turn it off with **Hide tracker blocks in chat messages** in Settings.

**Migration:** an existing full `📓 GM'S NOTEBOOK · #N` block or a full `💚` block is read as a snapshot that replaces notes or bonds. Old chats therefore pick up from their last full block.

## Prompts

`prompts/notebook-delta.md` and `prompts/bonds-delta.md` are your two prompts rewritten for delta mode. Tiers, tropes, families and beats are unchanged. Schema, lifecycle and the `setvar` PLAN/THINK lines now describe change lines instead of full blocks. Replace the old blocks in your preset with these.

## Settings (floating window → ⚙ tab)

| Setting | Default |
|---|---|
| Hide old tracker blocks from the AI | on |
| Keep blocks in the last N replies | 0 |
| Inject Current Info each turn | on |
| Inject depth | 1 |
| Include delta syntax cheat sheet in Current Info | on |
| Max notebook notes (oldest Debug → Thread → Reminder pruned) | 15 |

## Install

1. Build with `bun run build`. This writes `dist/backend.js` and `dist/frontend.js`.
2. Install the folder (or the ZIP) as a Lumiverse extension.
3. Grant the permissions: `interceptor` (prompt changes), `chats` and `chat_mutation` (reading the chat's messages; Lumiverse gates message reads behind `chat_mutation`, but Ledger never writes to chats) and `ui_panels` (floating window).

## Develop

```
bun install
bun test
bun run typecheck
bun run build
```

Tests cover the parser, every numeric bond rule, swipe/delete rollback, and the interceptor against a mock host (strip, inject depth, regenerate exclusion, settings). They also cover the floating window lifecycle (render, collapse/expand, remembered state, teardown) with happy-dom.

## Limits

- **Handles:** First3Last3/First4 handles are not enforced; the extension can't know full names.
- **Diminishing returns:** milestone repeat diminishing (+4 → +2 → +1) is left to the model, since "arc" boundaries aren't visible to code.
- **Large chats:** state is recomputed from the whole chat on each generation. It uses lean message reads when the host advertises `chat-lean-messages-v1`.

## Rollback

Disable or uninstall the extension and restore your previous notebook/bonds prompt blocks. The extension never writes to chats, so no data needs cleaning.

## Editing by hand

On the latest turn, use **✎** on a bond card or note, or **+ NEW BOND** / **+ NEW NOTE**, to change the ledger yourself. You can set BOND/Sparks/Grudge, tropes, families, rom and needs-repair, or add, rewrite and delete reminders, threads and checks. Edits are stored per chat (`edits/<chatId>.json` in Ledger's user storage) and apply right after the message that was latest when you made them, so swipes and rerolls keep them, and the AI sees them in Current Info. Every edit is listed under **⚙ → Manual edits** with an **Undo** button. Creating edit ids needs a Lumiverse host with the `uuid-v1` capability.
