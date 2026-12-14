# DECISIONS — guesses, interpretations and open questions

Every ambiguity in `GAME_DESIGN.md` is resolved by a switch in `src/engine/rules.config.ts` (one place, commented). Defaults below are *my* guesses. **Nothing here was confirmed by the designer.**
Master data (`data/battle_tendency_cards.json`, CSVs) is never modified; all new content lives in `data/new_*.json` with `"new": true`.

## Rules defaults (all switchable in `rules.config.ts`)

| Topic | Default | Why / alternative |
|---|---|---|
| Draw per turn | **2** | The literal baseline of 1 left ~60% of rounds unfinished (turn cap) in simulation: 1 card per turn cannot pay for the Movement budget. Measured: rounds hitting the cap fell from 203/346 to 45/343 going 1→2. `drawPerTurn: 1` restores the literal reading. |
| Stat added to damage | `statDamage: 'listed'` — card bonus + best of the stats named on the requirement (or the card's stat list) + equipment bonuses | Printed damage is +1…+5 while VIT is 60–120; without stats a round essentially never ends. `'none'` is available. |
| `/` and `+` | `/` = any listed stat meets it, `+` = all must | As specified. Blessings / Cybernetic Arm requirement modifiers apply before the check. |
| Match | Best of 3 rounds, loser starts the next | Not stated. |
| Turn caps | 40 turns per round, 150 per match; at the cap the higher VIT% wins | Guarantees termination (property-tested). The share of capped rounds is reported in `reports/balance.md`. |
| Deck-out | Discard pile is reshuffled | Alternative: lose. |
| Reactions | Paid from unspent Movement carried over from the defender's own turn (`reactionsUseUnspentMp`) | Not stated how a defender pays for a Preparation card. |
| Prep cards | Played from hand inside the response window (`prepMode: 'inHand'`); `'setFaceDown'` also implemented | Not stated whether Prep is set in advance. |
| Duration | Consumable/cons-slot cards tick at the **start** of the owner's turn; timed buffs at the **end** of the owner's turn; the turn the card is played counts as turn 0 | "For the next 3 turns" is ambiguous. |
| Secondary number on cards | Ignored | It has no label in the data. Flagged below. |
| Blood Loss | 6 counters → lose half current VIT (round down), then reset | As specified. |
| Poison | 2 VIT at the start of the poisoned champion's turn | Magnitude not stated. |
| "-5 VIT" effects (Dynamite, Static Field, …) | Direct VIT loss (`loseVit`), not "damage": reductions and Reach do not apply | Matches the wording. |
| Overclock | +1 Movement for Cybernetic champions | Wording unclear. |
| Heavy Debt | Accumulates a D6 each owner turn end, can be cashed in, pays the opponent when removed | Interpretation of the card text. |
| Operating Room | Blood Loss threshold +3 and −3 counters at each turn end for both champions | Interpretation. |
| Min Movement | 1 (Movement can never go negative; `minMvt`) | Required invariant. |
| Advantage | Roll twice, keep higher; coins unaffected | As specified. |
| V2 champions (Mico, Sabu) | Excluded from sims and from deck building together with legacy champions | They use a different scale (VIT in the hundreds). `allowV2Champions` enables them. |
| `Parry` | Exists in both `mvnt` and `prep`; effects are keyed `section/name` | |

NaN requirements into a real decision. |
| Targeting | Attacks and hostile effects target one enemy champion; equipment goes on the playing champion | |
| Rows | Close-range attacks only from / against the front row; Reach, ranged, firearm, Fire, Mind, Charisma attacks ignore rows | Reuses the card's own *Engaged / Reach / disengage* wording. |
| Reactions | Only the attacked champion may respond, with a card from the squad's hand, paid from the squad's unspent Movement | |
| Arena / Boons | Per squad; Arena "both champions" effects hit the two front-row champions | |
| VIT | Printed VIT × `squadVitScale` (0.4) | ~50 turns otherwise. |
| End | All five enemy champions KO'd; 80-turn cap, then higher total VIT% | |
| Stolen cards | `Hand it Over` takes a card from the opponent; if it can't be equipped it goes to *the thief's* discard pile (it has no owner-return rule) | Card-conservation tests count by original owner. |

Implementation: `src/squad/` wraps the proven duel engine. A play builds a two-champion view (actor vs target) that shares the squad's hand / deck / discard / Arena / Boons arrays, runs the duel engine on it, and copies the result back. All 150 cards therefore behave exactly as in the duel; the duel tests are unchanged. AI: `src/squad/ai.ts` (greedy: finishing blows, focus-fire on the wounded, value per Movement). Report: `reports/squad.md` (`npm run squad-sim`).

Known gaps: the 4 invented specialties that depend on a single champion (e.g. dodge) are tuned for the duel, not the squad; deck editing in squad mode uses the same filters but no per-champion balance check; art exists for ~100 of 175 cards.

## Squad Battle (5 v 5) — added after the first release

The brief was "5 champions vs 5 champions". I read that as **all ten champions on the table at once** (not one active champion plus a bench). The cards say nothing about teams, so every number is mine (full rules in `RULES.md`):

| Topic | Choice | Why |
|---|---|---|
| Team | 5 champions, total tier ≤ 15, first 2 front / last 3 back | Without a cap everyone picks five tier-5s; 15 = average tier 3. |
| Deck / hand | One shared 40-card deck, hand limit 8, draw 3, start with 6 (second player +2 cards) | Five champions need more cards than one; the first player won ~56% before the +2 compensation (now ≈50%). |
| Movement | Team pool = ⌈Σ living champions' MVT ÷ 2⌉ | Summing all MVTs (≈15) breaks card costs; one champion's MVT (≈3) makes five champions pointless. Dead champions shrink the pool. |
| Who plays a card | The player picks the champion; requirements / loadout / equipment are checked against **that** champion | Makes the `/` and `+` requirements a real decision. |
| Targeting | Attacks and hostile effects target one enemy champion; equipment goes on the playing champion | |
| Rows | Close-range attacks only from / against the front row; Reach, ranged, firearm, Fire, Mind and Charisma attacks ignore rows | Reuses the cards' own *Engaged / Reach / disengage* wording. |
| Reactions | Only the attacked champion may respond, with a card from the squad's hand, paid from the squad's unspent Movement | |
| Arena / Boons | Per squad; Arena "both champions" effects hit the two champions in the current view | |
| VIT | Printed VIT × `squadVitScale` (0.4) | ~50 turns otherwise. |
| End | All five enemy champions KO'd; 80-turn cap, then higher total VIT% | |
| Stolen cards | `Hand it Over` takes a card; if it can't be equipped it goes to the thief's discard pile | Card-conservation tests count by original owner. |

Implementation: `src/squad/` wraps the proven duel engine. A play builds a two-champion *view* (actor vs target) that shares the squad's hand / deck / discard / Arena / Boons arrays, runs the duel engine on it, and copies the result back, so all 150 cards behave as in the duel and the duel tests are unchanged. AI: `src/squad/ai.ts` (greedy: finishing blows, focus-fire on the wounded, value per Movement). Report: `reports/squad.md` (`npm run squad-sim`).

Known gaps: champion specialties and VIT were tuned for the duel, not for squads (see `reports/squad.md` for who over/under-performs); art exists for ~100 of 175 cards; the squad AI is greedy, not strategic.

**Later changes to champions:** Geronimo's dodge specialty was replaced by Blood-Loss immunity (it made him unkillable even at minimum VIT); D.D. Cyber Savant got STR-based stats and a Cybernetic Arm (his MND-heavy stats had too few castable cards for VIT tuning to help).

## Content decisions

* **61 champions completed** (62 placeholder rows: 58 named + 4 "CHAMPION NAME"; the first template row is left as the template). Three invented names fill gaps: *Okami, Nameless Ronin*, *Sister Agnes, Plague Doctor*, *Boris the Bear-Wrestler*. Tier counts 6/12/16/17/10.
* Stat points = 2 × tier, VIT = 20 × tier + 20 × (3 − MVT) with a 0/−5/−10 price for specialties, as the budget in `GAME_DESIGN.md` suggests. **After that, VIT was auto-tuned** (`scripts/tune.ts`, written to `data/tuning.json`, ±40 VIT cap, steps of 5) toward 50% win rate in tier-matched greedy mirrors. This is a blunt instrument: the tuned VIT of some champions sits far from the budget (see `reports/balance.md` and the table at the end of it). That is information for the designer — *those champions' stats/specialties are the real balance problem* — not a recommendation to ship tuned VIT.
* **Later changes:** Geronimo's dodge specialty was replaced by Blood-Loss immunity (it made him unkillable even at minimum VIT); D.D. Cyber Savant got STR-based stats and a Cybernetic Arm (his MND-heavy stats had too few castable cards for VIT tuning to help).
* **Fist Fighter** (master): VIT 90 vs a combined budget of 100 — reported in `reports/outliers.md`, not "fixed".
* **New cards (38)** are `copies: 1`, `image.file: null` (no art; the UI draws a placeholder), within ±10% of the power curve under *my* value table for riders (poison, blood, removal, draw…). Themes: ranged/firearm (Revolver, rifle, shotgun, Quick Draw, Return Fire…), fire (Ember Strike…Inferno, Flame Gauntlets, Burning Dojo), Katana for Samurai, CHR/MND attack lines, poison (Envenomed Strike, Venom Lore, Venom Swamp, Antivenom, Charm of Warding).
* Firearms are modelled as a new tag set (`Firearm`, `Ranged`, `Reach`); a Firearm card needs a Firearm equipped; Ranged attacks use `reach`.
* Katana tokens: Setsuo/Fumito/Musashi/etc. equip a Katana for 0 Movement (`freeKatana`); the Katana is a token card, not in any deck.

## Engine choices

* API: `getLegalActions(state)` + `applyAction(state, action)`. State is mutated in place for speed; `structuredClone` for snapshots. `Math.random` is banned in the engine (tested); all randomness comes from an injected seeded RNG (mulberry32).
* Attacks open a response window (declare → defender may react → resolve). That is what makes Parry, Counter Punch, Quick Block, Duck, Weave and Cross Block implementable.
* Per-card effects are data (`data/cards.effects.json`, 109 entries, generated by `scripts/gen_effects.mjs`); a test fails if any play card or designed champion is unmapped, and a second test cross-checks "+N Dmg" in card text against the encoded effects.

## Questions that need the designer's answer

1. **What is the unlabelled number printed on some cards** (the "secondary number")? Currently ignored.
2. **Draw / Movement economy.** 1 draw per turn makes the game stall at current numbers; is 2 intended, or should card costs drop?
3. **Do stats add to attack damage?** Card text says "+N DMG" only. I add the best listed stat. Which scale do you intend: legacy VIT 60–120 with small damage (a long game), or the v2 scale (Mico/Sabu)?
4. **Which champion scale is canonical** — legacy (VIT 10–120) or v2 (hundreds)?
5. **Prep cards:** played from hand in response, or set face-down in advance? What does a defender pay with?
6. **CHR outside CHR cards:** does it do anything (e.g. initiative, deck size, damage)? Currently only CHR requirements/attacks use it.
7. **Attack directions / heights:** rear/front/high/low only matter for a few cards today (Quick Step, Cross Block, Duck). Is there a general facing rule?
8. **Duration timing** ("next 3 turns") — see table above.
9. **Fist Fighter budget** (VIT 90 vs 100) — intentional?
10. **Bo Staff** has no art; several cards share generic art files (Axe Kick / Hemorrhage; Demon Hunter's Club / Tower Shield / Lucky Rabbit's Foot; Town Square / Distortion Field) — see `data/art_manifest.notes.txt`.
