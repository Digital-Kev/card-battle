# Battle Tendency — Squad Battle (5 v 5) rules

Reconstructed from the card text (there is no printed rulebook). Every number below is a switch in `src/engine/rules.config.ts`; every judgement call is listed in `DECISIONS.md`. The in-game "How to play" page says the same thing.

## Goal
Knock out all five enemy champions. At the turn limit (80 turns, both sides counted) the side with more remaining VIT wins.

## Building a squad
* **5 champions**, total **tier ≤ 15** (tier = the big number on the champion card). No champion twice on one squad.
* First two champions = **front row**; the other three = **back row**. When a front champion falls, the next one steps forward.
* **Shared deck: 40 cards**, max 2 copies of a card. The squad shares one deck, hand, discard pile, Movement pool, Arena slot and Boons.
* Champion VIT is multiplied by 0.4 (a five-a-side fight with printed VIT would last ~50 turns).

## Turn
1. **Draw 3** cards (+ any "draw extra" abilities). The side that plays second starts with 2 extra cards. Hand limit 8, enforced at end of turn.
2. **Movement pool** = ⌈(sum of the Movement stat of living champions) ÷ 2⌉. Unspent Movement carries into the opponent's turn to pay for defensive Preparation cards.
3. **Play cards.** Each card is played by one champion of yours, who must satisfy:
   * the **requirement** — stat numbers on the card (`/` any one of them, `+` all of them; Boons / equipment can lower them first),
   * the **loadout** — Bare Handed cards need empty hands, Melee cards a weapon, Firearm cards a gun, Samurai cards a Samurai, …,
   * enough Movement for the cost (X-cost cards: you choose X).
   Attacks and hostile effects also need a chosen **enemy target**. Equipment attaches to the champion who plays it.
4. **End turn.** Poison, Blood Loss, perpetual effects, Arena triggers and buff expiry resolve, then the opponent's turn begins.

## Attacks
* Damage = card bonus + best stat listed on the card's requirement (or its stat list) + weapon / ability bonuses, then reduced by the defender's armour / abilities (never below 0).
* The defender may respond with a **Preparation** card (Parry, Duck, Cross Block, Counter Punch…) paid from their unspent Movement. Cards that cannot apply to this attack cannot be chosen.
* **Rows:** close-range attacks can only be made by, and only hit, **front-row** champions. **Reach, ranged, firearm, Fire, Mind and Charisma** attacks can be made from and hit the back row. A disengaged champion (Leap) can't be hit without Reach.

## Statuses
* **Blood Loss:** at 6 counters the champion loses half their current VIT (rounded down) and resets to 0.
* **Poison:** −2 VIT at the start of the owner's turn until cured.
* **Advantage:** roll two dice, keep the higher.
* Dice, coins and shuffles come from a seeded RNG (the match seed is on the setup screen), so a game can be replayed.

## Card types
| Type | What it does |
|---|---|
| Movement | Attacks and actions |
| Preparation | Defensive responses (and a few set-ups) |
| Equipment | Stays on the champion (hands / wearable slots) |
| Consumable | Items; short-lived ones occupy a "cons" slot for their duration |
| Arena | One per squad; field effect |
| Boon | Lasting blessing or ally |

## Classic Duel (1 v 1)
The original two-champion mode (best of 3 rounds, 30-card decks) remains available from the menu.
