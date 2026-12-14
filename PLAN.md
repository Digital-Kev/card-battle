# Battle Tendency — build plan

Everything lives in this folder. Source of truth for designer-facing numbers is `data/` + `src/engine/rules.config.ts`.

## Architecture

```
data/                       master card JSON (untouched), cards.effects.json (structured effects, 109 cards),
                            champions.effects.json, new_cards.json (+ .effects.json) with "new": true
src/engine/                 pure TypeScript, no UI, no Math.random
  rules.config.ts           every ambiguous rule, with comments  (single place the designer edits)
  types.ts                  Card/Champion/Effect schema, GameState, Action
  data.ts                   loads JSON → CardDef / ChampDef
  derive.ts                 stats, passives, loadout, requirements (/ any, + all, Blessing & Arm modifiers)
  effects.ts                effect resolution: damage, status, removal, attack building + resolution
  game.ts                   turn flow, rounds, legality — public API: getLegalActions(state), applyAction(state, action)
  state.ts, decks.ts, rng.ts, validate.ts
src/ai/                     random AI, greedy AI (heuristic value per Movement)
src/balance/power.ts        card power calculator (expected damage per Movement point, champion stat budget)
scripts/                    sim.ts (npm run sim), outliers.ts, art_manifest.ts, gen_effects.mjs
tests/                      vitest: coverage, per-card, edge cases, fast-check invariants, calibration
src/ui/                     Vite + React app (champion select, deck builder, hot-seat / vs AI, drag to play, roll log, card renderer)
reports/                    balance.md, outliers.md
```

Key design decisions (full list in DECISIONS.md):
* **Two entry points.** UI, both AIs and tests only use `getLegalActions(state)` and `applyAction(state, action)`. State is mutated in place (fast simulation); `structuredClone` if a snapshot is needed.
* **Attacks have a response window.** declare → defender may react (Quick play / reactive Prep, paid from unspent Movement) → resolve. This is what makes Parry, Counter Punch, Quick Block, Weave, Duck and Cross Block implementable.
* **Prep mode** (`rules.prepMode`): `inHand` (default; reactive Prep cards are played from hand in the window) or `setFaceDown`.
* **Stats add to damage** (`rules.statDamage = 'listed'`): attack damage = card bonus + best stat listed on the card + equipment bonuses. With the card text alone (+1…+5) the legacy VIT scale (60–120) never finishes a round; `'none'` is available.
* **Rounds** best of 3 (`roundsToWin`), turn caps and deck-out handling configurable; every round records why it ended (ko, bloodLoss, fester, turnCap…).
* **Effects are data.** `data/cards.effects.json` maps `section/name` → structured effects (attack, onPlay, passive, triggers, reaction, equip). A schema validator and a coverage test fail the build if any card is unmapped or malformed, plus a text cross-check that every "+N Dmg" number in a card's text appears in its encoding.

## Milestones

1. Data hygiene: art manifest (prefixed/sanitised file names), section/name keys, effects schema + coverage test ✅
2. Engine: state, turn flow, attacks/reactions, statuses ✅
3. Per-card tests, edge cases, scenario helper ✅
4. Property tests (fast-check) for invariants and termination
5. Power calculator + `reports/outliers.md`
6. Simulator + `reports/balance.md`
7. Content: complete placeholder champions, ≥30 new cards (`data/new_cards.json`)
8. Playable web UI
9. README, final reports, summary
