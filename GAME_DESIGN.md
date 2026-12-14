# Battle Tendency — Game Design Reference

Extracted on 2026-12-13 from the Dextrous deck "Battle Tendency"
(https://www.dextrous.com.au/decks/FeEO0AWkGYb8xhigP3Wx).

The Dextrous deck contains **card data and card art only — no written rulebook**. Everything under
"What the cards tell us" comes straight from card text. Everything under "Proposed baseline rules"
is a reconstruction that fills the gaps so the game can be built; the designer should confirm or
change it (see "Open questions").

---

## 1. Card inventory

| Section | Dextrous tab | Count | Role |
|---|---|---|---|
| Champions (legacy layout) | `Champs` | 65 rows (4 fully designed, 61 name-only placeholders) | Your fighter |
| Champions (new layout) | `champ` | 3 rows (2 designed + template) | Your fighter, adds MVT stat |
| Movement | `mvnt` | 37 (36 + template) | Attacks and actions |
| Preparation | `prep` | 11 | Defences, reactions, set-ups |
| Equipment | `eqip` | 27 | Weapons, armour, rings, cybernetics |
| Consumables | `cons` | 14 | One-shot items |
| Arena | `arena` | 10 | Field effects |
| Boon | `boon` | 10 (Ringside Coach has 0 copies) | Persistent allies / blessings |

Full data: `data/battle_tendency_cards.json` (master), `data/champions.csv`, `data/play_cards.csv`.
Card art: `assets/card_art/<section>/` (from `BattleTendency_card_art.zip`).
Card layout screenshots: `reference/`.

### Card anatomy (from the rendered cards)
* **Champion card** – art, name banner, Type / Sub-Type bar, stat column (VIT STR DEX MND SPR CHR),
  ability/specialty/flavour box, big number top-left (**tier**, zone56), small number top-right
  (**movement**, zone63), LVL box bottom-right (all LVL 1). Blue frame, olive text box.
* **Movement / Prep card** – teal frame, cost circle top-left (zone6), art, name bar, rules text,
  requirement (zone8). A few cards also have a secondary number (zone5).
* **Equipment card** – grey frame, cost circle top-left, art, name bar, rules + flavour, requirement (zone9).
* Image crop strings such as `Uppercut.webp,100,50,141` mean focusX %, focusY %, zoom %.

---

## 2. What the cards tell us

### Stats
`VIT` (vitality / hit points), `STR`, `DEX`, `MND` (mind), `SPR` (spirit), `CHR` (charisma), `MVT` (movement).
* Requirements gate cards: `STR 1 / DEX 1` = either stat ≥ 1; `STR 2 + DEX 4` = both; `Basic` = none.
* Boons lower requirements ("-1 to all strength requirements"), rings and arenas raise stats.
* "Strike: deal DMG equal to one ability modifier" → stats double as damage modifiers.

### Keywords and mechanics found in card text
| Keyword | Meaning on the cards |
|---|---|
| Bare Handed / Melee Weapon / Martial Artist / Knight / Humanoid / Cybernetic | Tags that restrict which champion or loadout may use a card |
| 1H / 2H | Weapon hand count; several weapons do more damage when held 2H |
| Reach | Can attack disengaged opponents |
| Engaged / Disengage | Leap disengages until your next turn; attacks without reach miss a disengaged champion |
| Perpetual | Stays in play and triggers each turn until removed |
| Quick play | Can be played from hand during the opponent's turn |
| Frontal / Rear / High attacks | Attack directions (Quick Step makes the next attack "from the rear"; Duck ignores High attacks; Cross Block blocks frontal) |
| Blood Loss counters | "6 counters lose half VIT"; added by knives, gloves, slashes; removed by Bandages, Nurse; Operating Room modifies them |
| Poison | Applied by Snake Fang Fists, cured by Charcoal Medicine |
| Advantage | Lucky Rabbit's Foot: "Gain Advantage on Die rolls" (roll twice, keep best) |
| D6 / coin flips | Crushing Blows (D6 × STR), Quick Block (subtract D6), Kunai (3 coin calls × 2 Dmg), Heavy Debt |
| Slots | Equipped cards, wearable slots (Fist Fighter has 4), "cons slot", Arena slot |
| Win the round | Fester with Boils, Hemorrhage — implies matches are played in **rounds** |
| Movement (Mvmt) | Resource spent on cards; Setsuo equips a Katana "for 0 Mvmt cost"; several cards modify opponent movement |

### Observed math (useful for balancing new cards)
**Attack damage vs requirement and cost.** Least-squares fit over the 13 pure-damage Movement/Prep cards:

    Dmg bonus ≈ 0.2 + 0.75 × RequirementPoints + 0.7 × Cost

where RequirementPoints = the single stat value for "either" requirements, or the sum for "+" requirements.
A secondary effect (discard, disarm, remove arena, debuff) is "paid for" with roughly 2 extra
requirement points or +1 cost.

Outliers worth reviewing: **Left Hook** (+1 at req 1 — weaker than Straight Right Punch at the same
price), **Heavy Slash** and **Swift Slash** (cost 1 but as strong as cost-2 Axe Kick),
**Suplex** (+5 and a debuff at cost 1), **Disarming Strike** (cost 3 for +2).

**Champion stat budget** (the four fully designed legacy champions):

| Champion | Tier | VIT | STR+DEX+MND+SPR | MVT |
|---|---|---|---|---|
| Fumito the Fourth Sword | 3 | 60 | 6 | 3 |
| Fashionable Fist Fighter | 4 | 90 | 8 | 2 |
| Setsuo the Seventh Sword | 5 | 100 | 10 | 3 |
| Warren Wanton Werewolf | 5 | 120 | 10 | 2 |

Pattern: **stat points ≈ 2 × tier** and **VIT ≈ 20 × tier**, with −1 MVT traded for about +20 VIT
(Werewolf vs Setsuo; Fist Fighter's restriction to no weapons pays for +10 VIT).
The newer `champ` layout uses much smaller numbers (VIT 10–20, stats 0–1, MVT 1–3) — it is a
level-1 scale, so the designer appears to be moving to a lower-number system. **Pick one scale
before building.**

**Equipment.** Weapons give +1 (1H) / +2 (2H) at cost 1; +4/+5 at STR/DEX 4–5. Shields trade
VIT for melee damage reduction: +5 VIT/−1 (STR 1), +5/−3 (STR 4), +10/−5 (STR 5 + DEX 3, cost 3).

---

## 3. Proposed baseline rules (reconstruction — confirm with the designer)

1. **Setup.** Each player picks 1 Champion and builds a deck of play cards (suggested 30: Movement,
   Prep, Equipment, Consumable, Arena, Boon; max 2 copies each). Shuffle, draw 5.
2. **Turn.** Draw 1 → gain Movement points equal to the Champion's MVT (+ modifiers) → play cards
   whose requirement your Champion meets, paying their cost in Movement → end-of-turn triggers
   (Perpetual, Blood Loss, Arena) → discard down to 7.
3. **Attacks.** Damage = attack bonus on the card + equipped weapon bonus (+ stat modifier where
   the card says so) − reductions (shields, blocks, Stone Skin). Bare Handed cards need empty hands;
   Melee Weapon cards need a weapon equipped.
4. **Defence.** Prep cards with Quick play may be played on the opponent's turn to block, parry,
   dodge or counter.
5. **Equipment** stays in play in a slot (2 hands, wearables, rings). **Arena**: one per player;
   effects apply to both Champions unless stated. **Boons** are permanent.
6. **Status.** Blood Loss: at 6 counters the Champion loses half its current VIT and the counters
   reset. Poison: proposed −2 VIT at start of turn until cured.
7. **Winning.** Reduce the opposing Champion to 0 VIT to win the round; best of 3 rounds wins the match.

## 4. Open questions for the designer
* Exact meaning of the secondary number (zone5) on Flash Step, Crushing Blows, Precision Punches,
  World Crushing Fist, Cross Block and Bear Hug (duration? extra cost?).
* Starting hand, deck size, copy limit, Movement refresh, hand limit.
* Base damage of an attack with no stat modifier; whether the stat value is added to every attack.
* Which champion scale is canonical (legacy tiers with VIT 60–120, or new level-1 VIT 10–20).
* What CHR is used for beyond CHR cards (all legacy champions have CHR 0).
* "High", "frontal" and "rear" attacks — which attacks have which direction by default.
* 61 legacy champions are name-only placeholders and need stats, types and abilities.
