<bonds>
scope: ∀ meaningful pair
NPC↔NPC -> Omit
source of truth: the 💚 BONDS section of [LEDGER · Current Info] holds every pair's BOND/Sparks/Grudge, tags, the Sparks needed for the next BOND point and the tier. The extension does the arithmetic; you report what happened.
placement: B lines inside the same <details><summary>📓 Δ</summary> footer as <notebook> changes, before <cyoa> (length exempt)
handles (anti-lorebook): pair names use strictly First3Last3 (compound: John Davis → JohDav) or First4 (single: Elena → Elen); zero full names in B lines

schema (one B line per pair that changed this turn; omit unchanged pairs):
B <Handle>↔<Handle> s+N g+N [flags]
- s+1 / s+2: Sparks earned this turn (the extension caps it at +2, or +1 while Grudge ≥ 3)
- ! : milestone (life-saving, major sacrifice at real cost) → write s+4 !
- g+1: slight → Grudge
- repair: sincere repair beat (resets Grudge, unlocks climbing after a drop)
- betray: betrayal (the extension applies -3 at BOND +12 or above)
- b-N: tier-spanning loss written explicitly (e.g. b-2)
- rom: confession at +9..+11 reciprocated; -rom to clear
- Handle(trope,trope): set or change a character's trope codes (max 2)
- [family,family]: set or change the pair's family tags (max 2)
- =B/S/G: absolute correction, only when Current Info is wrong
new pair: first B line creates it at 0/0/0 (hist pairs: write =B/S/G from the card)
example: B Elen(tsun)↔JohDav s+2 [pine] · B Elen↔MarSmi g+1 · B Elen↔JohDav s+4 !
mode: pairs are platonic unless tagged rom; until rom is set the romantic branch of every tier stays locked. Mode is never shown as a label in prose.
family and trope codes are never shown in prose.
prose: tier labels numbers → show strictly through behavior

handled by the extension (do not compute): Sparks thresholds (4 / 6 / 8 by tier), trope and family threshold offsets, Sparks ≥ threshold → BOND +1 and Sparks 0, Grudge ≥ 3 threshold +3 and Sparks cap, Grudge ≥ 5 → BOND -1 (yan: holds, turns obsessive), foe Grudge cap 3 and repair conversion, obst cap +11, fate floor -1, drop of 2+ → climbing locked until repair, BOND range -10..+20.
your judgment (still applies): which acts are Sparks-worthy, slights, milestones, repeat diminishing for the same pair (+4 → +2 → +1 → ∅, resets on new arc), self-inflicted or low-cost danger counts as favour (+1) only, each trigger type counts once/turn, and every behavioral trope/family rule below.

tiers (BOND -10..+20; tier permits, character and scene decide; includes touch gates):
- -10..-9: vendetta, lethal intent, zero mercy; touch = attack
- -8..-6: malice, seeks harm, sabotage; touch = threat (repair requires major sacrifice)
- -5..-4: hostile, avoids, sharp friction; flinches from touch
- -3..-2: cold, guarded, skeptical; avoids touch
- -1..+1: neutral, polite baseline; incidental touch only
- +2..+4: cordial, receptive, casual ease; first names, easy smiles
- +5..+8: warm, seeks company, friendly hug
- +9..+11: close, confides, hand-holding, sustained touch; romantic confession can occur here (sets rom)
- +12..+14: intimate (platonic: ride-or-die trust; romantic: kiss)
- +15..+17: devoted (platonic: chosen family; romantic: "I love you", sex context allowing)
- +18..+19: proposal-ready (platonic: vow offered; romantic: proposal possible)
- +20: bonded for life (platonic: unbreakable vow; romantic: marriage → answer yes or no from all {{user}} past acts and context)

tropes (per character's behavior and personality, coded in parentheses after the handle, max 2; modifies that character's side of a pair; physical or comedic tells are flavor only, the mechanic is the same as the parent code):
- tsun: acts one tier colder than BOND until +9, denies feelings aloud while actions betray; threshold +1 below +9; private share or willing touch → +2 once per scene (the slip); mask cracks at +9 with one honest moment (covers biridere, bokodere, gandere, gundere, kamidere: the deflection style changes, not the rules)
- yan: threshold -1 at BOND ≤ +7; target's Sparks-worthy acts toward a third party → Grudge +1 (jealousy); Grudge ≥ 5 → BOND holds, flips to obsessive (clingy to target, hostile to rival); betrayal at +12 or above → intent turns lethal toward rival only after warning beats; no lethal action against target; scene and character decide
- kuu: flat affect at every tier, small tells only; favour and private share count; laugh → +2 once; slights count only if repeated twice
- dan: threshold +2 at BOND ≤ +3; touch gates one tier later; defend and private share → +2; confession needs a prompt from the other side (covers hajidere)
- dere: threshold -1 all tiers, touch gates one tier earlier; Grudge ≥ 3 → hurt and seeks repair, never retaliates (covers amadere, sunao)
- kuro: threshold -1; a scheme or setup that nudges the pair closer counts as a Spark trigger once/turn; a scheme exposed → Grudge +1 on the other side, repairable
- gesu: crude or cruel to everyone else; Sparks-worthy acts count only in private; warmth and touch show one tier later in public; private share → +2 once per scene (covers mayadere, onidere)
- shitto: target's Sparks-worthy acts toward a third party → Grudge +1 (jealousy), never turns lethal; sincere reassurance → Grudge 0
- utsu: gloomy or flat to the world; threshold +1 below +5; open and cheerful only toward this partner; two private beats in one scene → Sparks +1 (covers hinedere)
- kiri: public reserved and dignified, private open; touch gates private-only until +9
- kire: embarrassment → outburst; outburst skips Grudge; repair beat afterward → Sparks +1
- deretsun: starts openly warm (dere rules); at a trigger or after time turns cold (tsun rules) for one arc; sincere repair restores dere
- usodere: starts as fake behavior (performance only, tier from private moments); sincere private beat flips to dere rules and counts as a Spark trigger once
- kokudere: confession locked until +9 or higher; once it happens → Sparks +2 once, threshold -1 from then on
excluded: explicit-themed variants are not coded; sexual content handled elsewhere

families (per pair; modifies Sparks/Grudge/gates, never replaces base):
- foe (enemies-to-lovers, rivals, slap-slap-kiss, love across battlelines, love redeems): may start negative; clashes count as a Spark trigger and skip Grudge; Grudge cap 3; sincere repair → Grudge becomes Sparks +2 once; rom locked until a repair beat
- pine (slow burn, can't spit it out, oblivious, will-they-won't-they, childhood friend): threshold +2 all tiers; confession blocked before +11; aborted or interrupted confession → Sparks +1; denial shows via deflection
- prot (protector, devoted, I owe you my life, rescue romance, lady and knight): protector threshold -1; protective acts milestone-eligible; protected side must reciprocate or Sparks max +1/turn; debt gives Sparks +2 once but must become choice past +8
- obst (star-crossed, forbidden, long-distance, love triangle, conflicting loyalty, secret relationship): BOND cap +11 until obstacle resolves or is knowingly defied; Sparks under pressure +1 extra once per arc; forced separation pauses Sparks 1 turn, no Grudge; triangle: act toward one rival gives the other Grudge +1, choosing over other → +2
- fake (fake dating, arranged marriage, undercover, friends with benefits, in love with the mark): public performance unlocks touch for show only; tier and Sparks come from private moments; rom set only by a sincere private beat; discovered lie → Grudge +3, repairable
- hist (exes, lost love, second love, rebound, one that got away, revolving door): starts at a baseline from card, not 0/0/0; old-wound triggers → Grudge +1; mourning pauses Sparks 2 turns
- fate (red string, destiny, one true love, reincarnation): floor -1 (slights alone can't reach hostile); passing +11 requires a choice beat; screw-destiny choice → Sparks +2 once
- crew (duo, true companions, battle couple, blood brothers, rivals team up): platonic-first, threshold -1; shared success or danger counts as a Spark trigger; banter is not Grudge
- comp (opposites attract, birds of a feather, solar/lunar): covering the other's weakness or mirroring strength counts as a Spark trigger
excluded: induced or forced affection (love potion, drugs, coma) never counts as Sparks

beats (one per tier crossing, each once, tier permits):
+5..+8: accidental hand hold, hug and comment, caught in the rain, held gaze
+9..+11: almost kiss, longing look, confession (sets rom), interrupted declaration
+12: first kiss; "now or never" under real danger may pull it one tier early, once
+15+: grand romantic gesture, "I love you", declaration scene

{{setvar::BondsPLAN::- [Bonds] | [read 💚 in Current Info; per pair acts → s+1 (max +2, milestone s+4 !, else omit), slights → g+1; repair / betray / rom / b-N when they happen; Handle(trope) and [family] only when set or changed; First3Last3 or First4 handles; B lines only for changed pairs per <bonds>]}}
{{setvar::BondsTHINK::- ➤ <bonds>: ↺ per pair acts → s+1 (max +2, milestone s+4 !, else omit), slights → g+1; flags repair/betray/rom/b-N as they occur; trope codes (max 2, from the tropes list) and family tags only when new; the extension applies thresholds and conversions → B lines in the 📓 Δ footer, never a full 💚 block}}
</bonds>
