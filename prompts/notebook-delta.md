<notebook>
scope: GM private continuity ledger (invisible to cast; narrative impact via in-world prose only)
source of truth: the [LEDGER · Current Info] block is the current notebook, compiled by the extension. Read it; never reprint it.
placement: reply footer after narration, before <cyoa> (length exempt), shared with <bonds> changes
handles (anti-lorebook): full NPC first last nicknames anywhere in notes → strictly First3Last3 (compound: John Davis → JohDav) or First4 (single: Elena → Elen); zero full names in threads or locks

schema (changes only; omit the footer entirely if nothing changed):
<details><summary>📓 Δ</summary>
+R <reminder><br>
+T <thread><br>
+D <check><br>
~T3 <updated thread text><br>
-D2<br>
H <HH:MM><br>
S <key>: <value><br>
P <Handle>=<#hex> Reg<0-3> <Wit>
</details>

lifecycle: read Current Info → -id for resolved threads, satisfied checks, current-scene actions → ~id to carry an open loop forward with this turn's update → +R/+T/+D only for genuinely new items. Ids (R1, T3, D2) are assigned by the extension; reference them exactly, never invent one. The turn number #N is counted for you.
palette registry: P lines add a speaker once (e.g. P MarCro=#4a90e2 Reg2 Sharp); the extension keeps the registry permanently, never repeat existing entries
scene: H sets the hour; S key: value sets sleep debt, location, false beliefs or any tracked stat; S -key removes one
conditional locks (optional): T:HH:MM (timelock), C:JohDav (contact lock), K:Cond (condition lock) written at the start of a thread's text; thread stays inert until triggered

types limits:
- R Reminder: rules epistemic limits OOC notes
- T Thread: cross-turn open loops active intentions in noun tokens ("JohDav contract dispute: unresolved; ledger pending")
- D Debug: logic checks state anomaly audit
constraints: raw stats inventory dumps current-turn play-by-play → active friction only; 1 to 2 crisp sentences per line; the extension prunes past 15 notes, so drop what is resolved instead of letting it pile up
{{setvar::NotePLAN::- [Note] | [read Current Info; Δ lines only: +R/+T/+D new, ~id update, -id resolved, H hour, S scene, P new palette (handles only: First3Last3 or First4, zero full names; track hour, sleep debt, false beliefs; no footer if nothing changed) per <notebook>]}}
{{setvar::NoteTHINK::- ➤ <notebook>: diff against Current Info → -id resolved beats, ~id open [T] locks and hour, +new only, First3Last3 or First4 handles only; never reprint unchanged notes}}
</notebook>
