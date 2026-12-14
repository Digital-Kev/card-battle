# Prompt for Claude Code — build "Battle Tendency"

Copy everything below the line into Claude Code, started in `D:\Card Battle`.

---

You are building a playable digital version of **Battle Tendency**, a 1-vs-1 champion card battle
game. The design was exported from a Dextrous card-design project. Everything you need is in this folder:

* `GAME_DESIGN.md` — card inventory, card anatomy, keywords, the observed balance math, a proposed
  baseline ruleset and a list of open design questions. **Read it fully first.**
* `data/battle_tendency_cards.json` — master card data (champions + 109 play cards across
  mvnt / prep / eqip / cons / arena / boon). `data/*.csv` are the same data in spreadsheet form.
* `assets/card_art/<section>/` — the original card art (file names match the `image.file` field;
  `focusX`/`focusY`/`zoomPct` are crop settings). Some cards have no art (`file: null`) — use a placeholder.
* `reference/` — screenshots of the original rendered card layouts. Match their look: blue frame +
  olive text box for champions, teal frame for Movement/Prep, grey frame for Equipment, big cost
  circle top-left, stat column on champions.

## Goals, in order

### 1. Rules engine (pure logic, no UI), fully tested
* Use **TypeScript** (Node 20+) for the engine, in `src/engine/`, with **Vitest** tests.
* Model: Champion, Card, Deck, Hand, Zones (hand, deck, discard, equipped slots: 2 hands + wearables,
  arena slot, boons, perpetuals, cons slot), GameState, Player, Turn phases.
* Implement the proposed baseline rules in GAME_DESIGN.md §3. Wherever the design is ambiguous
  (see §4 "Open questions"), put the choice in **one config file** `src/engine/rules.config.ts`
  with a comment, so the designer can change it without touching code.
* Turn card text into **structured effects**. Write a typed effect schema (e.g. `damage`, `statMod`,
  `heal`, `addCounters`, `removeCounters`, `discardRandom`, `removeEquipped`, `removeArena`,
  `disengage`, `ignoreDamage`, `reduceDamage`, `rollD6Multiply`, `coinFlips`, `drawExtra`,
  `requirementMod`, `quickPlay`, `perpetual`, `duration`, tags like `BareHanded`, `MeleeWeapon`,
  `1H`, `2H`, `Reach`, `Cybernetic`). Create `data/cards.effects.json` mapping every card name to its
  effects. Every one of the 109 play cards and every designed champion must be encoded; add a test
  that fails if any card has no effect mapping.
* Requirements: `/` = any listed stat meets it, `+` = all must. Apply requirement modifiers (Blessings,
  Cybernetic Arm) before checking.
* Dice and coins come from an injected **seeded RNG** so tests and replays are deterministic.
  "Advantage" = roll twice, keep higher.
* Blood Loss: 6 counters → lose half current VIT (round down), then reset. Encode Operating Room,
  Stab Proof Vest, Nurse of the Holy Order, Bandages against it.

### 2. Make sure all the math works
* Unit tests for **every card** (one happy-path test each, plus edge cases for requirement failure,
  0-cost, X-cost Hemorrhage, 1H vs 2H weapon damage, damage reduction never below 0, VIT never
  above max unless the card says so, stat buffs expiring after their duration).
* Property-based tests (fast-check) for invariants: VIT is an integer, counters ≥ 0, a card is in
  exactly one zone, Movement points never go negative, the game always terminates.
* A **balance simulator** (`npm run sim`): AI-vs-AI with a simple greedy AI and a random AI,
  10,000+ seeded games per matchup. Report win rate per champion, average game length, most- and
  least-played cards, and each card's win-rate-when-played. Write the report to `reports/balance.md`.
* Implement the balance formulas from GAME_DESIGN.md §2 as a **card power calculator**
  (`src/balance/power.ts`): expected damage per Movement point, stat-budget check for champions
  (stat points ≈ 2 × tier, VIT ≈ 20 × tier, −1 MVT ≈ +20 VIT). Flag every card more than 25% above
  or below the curve in `reports/outliers.md` (expected outliers include Left Hook, Heavy Slash,
  Swift Slash, Suplex and Disarming Strike). Do **not** silently change the designer's numbers —
  list suggested fixes with the reasoning.

### 3. New cards
* Complete the **61 placeholder champions** (name-only rows in `Champs`). Give each a Type/Sub-Type,
  stats that fit the budget formula for its tier, MVT, and one Specialty that suits the name and the
  existing mechanics (e.g. Miyamoto Musashi dual-wields, Simo Häyhä gets Reach-style ranged attacks,
  Rasputin resists Poison and Blood Loss). Keep them on the same scale as the 4 designed champions
  unless `rules.config.ts` says otherwise.
* Design **at least 30 new play cards** (≥8 Movement, ≥6 Prep, ≥6 Equipment, ≥4 Consumable, ≥3 Arena,
  ≥3 Boon) that fill gaps: ranged and firearm cards for the gunslinger champions, fire cards for
  "Wielder of the 4th Flame", Katana cards for the Samurai, CHR and MND attack lines, and more ways
  to interact with Poison. Each new card must sit within ±10% of the power curve and pass the
  simulator without pushing any champion outside a 45–55% win rate in mirror-skill play.
* Put new content in `data/new_cards.json` (same schema as the master file, with `"new": true`)
  so the originals stay untouched.

### 4. Playable game
* A **web app** (Vite + React + TypeScript) in `src/ui/` that uses the engine: champion select,
  deck builder (filter by section, cost, requirement), hot-seat 2-player match and player-vs-AI,
  drag-to-play cards, a visible log of every die roll and damage calculation, and the card
  renderer that reproduces the original layouts using the art in `assets/card_art/`.
* `npm run dev` must start it locally on Windows. Add a README with run instructions.

## Working rules
* Plan first: write `PLAN.md` with the architecture and milestones, then build milestone by milestone.
* Keep the engine free of UI code. Run the tests after every milestone and keep them green.
* When you have to guess about a rule, log the decision in `DECISIONS.md`.
* Finish with: all tests passing, `reports/balance.md`, `reports/outliers.md`, `data/new_cards.json`,
  and a short summary of what you built and which design questions still need the designer's answer.
