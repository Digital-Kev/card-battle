# Battle Tendency — digital card game

A playable, tested and simulated digital version of the Battle Tendency champion card game.

* **Squad Battle — 5 v 5** (main mode): build a squad of five champions (tier budget 15), share one 40-card deck, and play cards by dropping them on your champions and the enemy champions you want to hit. Front row / back row, reactions, equipment, Arena and Boons.
* **Classic Duel — 1 v 1**: the original two-champion mode.
* **Print the cards**: every champion and play card as a 63 × 88 mm printable sheet (browser Print → Save as PDF).
* **How to play** page in the app; the same rules are in [`RULES.md`](RULES.md). The cards have no printed rulebook — every guess is in [`DECISIONS.md`](DECISIONS.md).

Play online: **https://digital-kev.github.io/card-battle/** (works on phones: tap a card, then tap champions; press-and-hold any card to read it).

## Quick start (Windows / macOS / Linux, Node 20+)

```powershell
npm install
npm run dev          # web app at http://localhost:5173
npm test             # engine, per-card, squad and property tests
npm run sim          # duel balance: 10,000 seeded matches per AI pairing -> reports/balance.md
npm run squad-sim    # 5v5 balance -> reports/squad.md
npm run outliers     # power-curve audit -> reports/outliers.md
npm run build        # typecheck + production bundle
```

## What is where

| Path | What |
|---|---|
| `src/engine/` | Pure TypeScript duel rules engine (no UI, no `Math.random`). Entry points: `newGame`, `getLegalActions`, `applyAction`. |
| `src/engine/rules.config.ts` | **Every ambiguous rule**, with comments — duel and squad. |
| `src/squad/` | 5 v 5 mode: `squad.ts` (rules layer wrapping the duel engine), `ai.ts` (greedy AI), `query.ts` (read-only helpers for the UI). |
| `data/cards.effects.json` | All 109 play cards as structured effects (`node scripts/gen_effects.mjs`). |
| `data/new_cards.json` + `*.effects.json` | 61 completed champions and 38 new cards, all `"new": true` (`node scripts/gen_new_content.mjs`). |
| `data/tuning.json` | VIT overrides from `npm run tune`. |
| `src/ai/` | Random and greedy duel AIs. |
| `src/balance/power.ts` | Card power calculator and champion stat budget. |
| `src/ui/` | Vite + React app: menu, squad builder, playmat, deck editor, duel, print sheet, how-to. |
| `reports/` | `balance.md` (duel), `squad.md` (5v5), `outliers.md` (card curve). |

## Playing Squad Battle

1. **Menu → Squad Battle.** Both squads start pre-drafted (🎲 Random squad re-rolls). Tap champions to add/remove; ◀ ▶ reorders (first two = front row). **✎ Edit deck** opens the deck builder (filter by section, cost, requirement).
2. **Start battle.** Tap a card in your hand: champions who can play it glow green and enemies it can hit glow red. Tap the champion who plays it, then the target (or drop the card on a champion with the mouse).
3. When you're attacked a dialog shows the damage and lets you defend with a Preparation card.
4. **End turn ▶.** The 📜 Log shows every die roll and damage calculation. Press-and-hold (or hover / right-click) any card for a large view.

Pass-and-play hides the hand of whoever isn't acting behind a "pass the device" screen.
