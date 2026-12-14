/**
 * ALL rule ambiguities live here. Change a value and re-run `npm test` / `npm run sim`.
 * Each option documents the alternatives. See DECISIONS.md for the reasoning behind the defaults.
 */
export interface RulesConfig {
  /** Rounds needed to win the match (2 = best of 3). */
  roundsToWin: number
  /** Cards in a legal deck. */
  deckSize: number
  /** Max copies of one card in a deck. */
  maxCopies: number
  /** Opening hand size. */
  startingHand: number
  /** Cards drawn at the start of each turn. GAME_DESIGN §3 proposes 1, but with draw=1 about 60% of rounds hit the turn cap
   *  in simulation (see reports/balance.md), so the default is 2. Set to 1 for the literal baseline. */
  drawPerTurn: number
  /** Hand limit; extra cards are discarded at end of turn. */
  handLimit: number
  /** When true, Movement points left at end of your turn stay available for reactions during
   *  the opponent's turn (they are reset at the start of your next turn). */
  reactionsUseUnspentMp: boolean
  /** Minimum Movement points at the start of a turn after modifiers. */
  minMvt: number
  /**
   * How attack damage relates to stats.
   *  'listed' : damage = card bonus + best of the stats listed on the card's requirement (or the
   *             card's explicit `stat` list)  + equipment bonuses. (Strike's text "DMG equal to one
   *             ability modifier" and the VIT 60-120 scale only make sense this way.)
   *  'none'   : damage = card bonus + equipment bonuses only.
   */
  statDamage: 'listed' | 'none'
  /** Only the single best equipped weapon bonus counts, unless the champion dual-wields. */
  weaponBonusRule: 'best' | 'sum'
  /** Meaning of the unlabelled secondary number on a few cards.
   *  'ignored'   : no effect.   'extraCost' : adds to Movement cost. */
  secondaryNumber: 'ignored' | 'extraCost'
  /**
   * How Preparation cards that react are used.
   *  'inHand'    : a reactive card is played from hand during the opponent's attack window (pay MP).
   *  'setFaceDown': a reactive card must first be Set on your own turn (pay MP then); it fires for free
   *                 during the opponent's attack window; cards marked quickPlay are always playable from hand
   */
  prepMode: 'inHand' | 'setFaceDown'
  /** Reactive Prep cards need no extra restriction beyond cost/requirement. Number of set face-down prep cards allowed. */
  maxSetPrep: number
  /** Number of wearable slots for champions that do not say otherwise (rings, vest, suits, arms). */
  defaultWearableSlots: number
  /** Hand slots (1H item uses one, 2H uses both). */
  handSlots: number
  /** Number of "cons slots" (consumables with a duration live here until they expire). */
  consSlots: number
  /** Durations ("for 3 turns"): does the turn the card is played in count as the first turn? */
  durationIncludesCurrentTurn: boolean
  /** VIT lost at the start of each turn while poisoned. */
  poisonDamage: number
  /** Blood Loss counters needed to trigger. Operating Room raises it. */
  bloodThreshold: number
  /** Armour value granted by 'Protection of the Forest' to Humanoids (reduces every attack). */
  forestArmor: number
  /** Stone Skin / "half" damage rounds down (floor) or up (ceil) the damage taken. */
  halveRounding: 'floor' | 'ceil'
  /** Secondary on-hit effects (blood, discard, disarm...) require damage > 0 after reductions. */
  onHitRequiresDamage: boolean
  /** Per-champion free action (Katana) can be used this many times per turn. */
  specialtyUsesPerTurn: number
  /** Advantage also applies to coin flips (card text says "Die rolls" only). */
  advantageAppliesToCoins: boolean
  /** Attack heights if the card does not say. */
  defaultHeight: 'high' | 'mid' | 'low'
  /** What happens when you must draw from an empty deck. */
  deckOut: 'reshuffle' | 'loseRound' | 'noDraw'
  /** Between rounds: reset VIT and temporary state; keep hands/decks/equipment. 'full' also reshuffles everything and redraws. */
  roundReset: 'vitAndStatus' | 'full'
  /** Hard cap on turns in one round; at the cap the champion with the higher VIT% wins the round. */
  maxTurnsPerRound: number
  /** Hard cap on turns in a whole match (safety). */
  maxTurnsPerMatch: number
  /** Who goes first: 'random' for round 1, then the loser of the previous round goes first. */
  firstPlayer: 'random' | 'player0'
  /** Whether champions on the newer v2 (level 1) scale can be selected. They cannot fairly fight legacy champions. */
  allowV2Champions: boolean
  /** Whether a Heavy Debt may be cashed in voluntarily on your own turn. */
  heavyDebtCashIn: boolean
  /** Starting hand mulligan: none implemented; kept for the designer. */
  mulligan: boolean
  /** SQUAD MODE (5 v 5). Each side fields squadTeamSize champions, shares one deck/hand/Movement pool. */
  squadTeamSize: number
  /** Champions in the front row; the rest stand in the back row (only Reach / ranged / spell attacks can touch them). */
  squadFrontRow: number
  /** Max sum of champion tiers in a team. */
  squadTierBudget: number
  squadDeckSize: number
  squadStartingHand: number
  squadDrawPerTurn: number
  squadHandLimit: number
  /** Team Movement per turn = ceil(sum of living champions MVT / this). */
  squadMpDivisor: number
  /** Turn cap (each side taking a turn = 1). At the cap the side with more total VIT% wins. */
  squadMaxTurns: number
  /** Champion VIT is multiplied by this in squad mode (five champions each side would make games endless otherwise). */
  squadVitScale: number
  /** Extra opening cards for the side that plays second (the first player won ~56% in simulation). */
  squadSecondPlayerExtraCards: number
}

export const DEFAULT_RULES: RulesConfig = {
  roundsToWin: 2,
  deckSize: 30,
  maxCopies: 2,
  startingHand: 5,
  drawPerTurn: 2,
  handLimit: 7,
  reactionsUseUnspentMp: true,
  minMvt: 1,
  statDamage: 'listed',
  weaponBonusRule: 'best',
  secondaryNumber: 'ignored',
  prepMode: 'inHand',
  maxSetPrep: 2,
  defaultWearableSlots: 2,
  handSlots: 2,
  consSlots: 2,
  durationIncludesCurrentTurn: false,
  poisonDamage: 2,
  bloodThreshold: 6,
  forestArmor: 1,
  halveRounding: 'floor',
  onHitRequiresDamage: true,
  specialtyUsesPerTurn: 1,
  advantageAppliesToCoins: false,
  defaultHeight: 'mid',
  deckOut: 'reshuffle',
  roundReset: 'vitAndStatus',
  maxTurnsPerRound: 40,
  maxTurnsPerMatch: 150,
  firstPlayer: 'random',
  allowV2Champions: false,
  heavyDebtCashIn: true,
  mulligan: false,
  // ---- Squad (5 v 5) mode: see src/squad and DECISIONS.md ----
  squadTeamSize: 5,
  squadFrontRow: 2,
  squadTierBudget: 15,
  squadDeckSize: 40,
  squadStartingHand: 6,
  squadDrawPerTurn: 3,
  squadHandLimit: 8,
  squadMpDivisor: 2,
  squadMaxTurns: 80,
  squadVitScale: 0.4,
  squadSecondPlayerExtraCards: 2,
}

export function makeRules(over: Partial<RulesConfig> = {}): RulesConfig {
  return { ...DEFAULT_RULES, ...over }
}
