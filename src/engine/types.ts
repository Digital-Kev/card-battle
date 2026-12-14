// ---------------------------------------------------------------------------------------------
// Core types: card data, the structured effect schema, and game state.
// ---------------------------------------------------------------------------------------------
import type { RulesConfig } from './rules.config'
import type { RNG } from './rng'

export type Stat = 'STR' | 'DEX' | 'MND' | 'SPR' | 'CHR'
export const STATS: Stat[] = ['STR', 'DEX', 'MND', 'SPR', 'CHR']
export type Section = 'mvnt' | 'prep' | 'eqip' | 'cons' | 'arena' | 'boon'
export type PlayerIndex = 0 | 1

/** Keywords. Card text tags, loadout tags and champion tags share one vocabulary. */
export type Tag =
  | 'BareHanded' | 'MeleeWeapon' | 'MartialArtist' | 'Knight' | 'Humanoid' | 'Cybernetic'
  | '1H' | '2H' | 'Reach'
  | 'Punch' | 'Kick' | 'Sword' | 'Axe' | 'Knife' | 'Shield' | 'Katana' | 'Club' | 'Staff' | 'Spear'
  | 'Fire' | 'Poison' | 'Ranged' | 'Firearm' | 'Samurai' | 'BeastKin' | 'Gunslinger' | 'Mind' | 'Charisma'
  | 'Grapple' | 'Thrown' | 'Flame'

export const ALL_TAGS: Tag[] = ['BareHanded','MeleeWeapon','MartialArtist','Knight','Humanoid','Cybernetic','1H','2H','Reach','Punch','Kick','Sword','Axe','Knife','Shield','Katana','Club','Staff','Spear','Fire','Poison','Ranged','Firearm','Samurai','BeastKin','Gunslinger','Mind','Charisma','Grapple','Thrown','Flame']

export type Height = 'high' | 'mid' | 'low'
export type Direction = 'frontal' | 'rear'
export type DmgType = 'Physical' | 'Fire' | 'Poison'

export interface RequirementDef { mode: 'any' | 'all'; stats: Partial<Record<Stat, number>> }

/** Card as stored in data/battle_tendency_cards.json (master schema; new cards add "new": true). */
export interface CardData {
  section: Section
  name: string
  cost: number | 'X'
  requirementRaw: string
  requirement: RequirementDef | null
  secondaryNumber: number | null
  text: string
  copies: number
  image: { file: string | null; focusX?: number; focusY?: number; zoomPct?: number }
  new?: boolean
}

export interface ChampionData {
  section: 'Champs' | 'champ'
  name: string
  image: { file: string | null; focusX?: number; focusY?: number; zoomPct?: number }
  text: string
  stats: { VIT: number; STR: number; DEX: number; MND: number; SPR: number; CHR: number }
  tier?: number
  movement: number
  type: string
  subType: string
  level: number
  status: string
  new?: boolean
}

// ---------------------------------------------------------------------------------------------
// Structured effects
// ---------------------------------------------------------------------------------------------

/** Who an effect applies to, relative to the player that owns/plays the card. */
export type Who = 'self' | 'opp' | 'both' | 'active' | 'allEngagedOpp' | 'cybernetic'
export interface Duration { turns: number }

export type Effect =
  // direct (non-attack) damage; unaffected by attack-only reactions
  | { type: 'damage'; amount: number; target?: Who; dmgType?: DmgType }
  | { type: 'loseVit'; amount: number; target?: Who }
  | { type: 'heal'; amount: number; target?: Who; overMax?: boolean }
  | { type: 'statMod'; stat: Stat | 'VIT'; amount: number; target?: Who; duration?: Duration }
  | { type: 'mvtMod'; amount: number; target?: Who; duration?: Duration }
  | { type: 'addCounters'; counter: 'blood'; amount: number | 'X'; target?: Who; loseRoundOnTrigger?: boolean }
  | { type: 'removeCounters'; counter: 'blood'; amount: number | 'all'; target?: Who }
  | { type: 'poison'; target?: Who }
  | { type: 'curePoison'; target?: Who }
  | { type: 'discardRandom'; target?: Who; count: number }
  | { type: 'removeEquipped'; target?: Who }               // removes one Equipped or Perpetual card
  | { type: 'stealEquipped' }                               // Hand it Over
  | { type: 'removeArena'; target?: Who }
  | { type: 'disengage'; target?: Who }
  | { type: 'drawExtra'; count: number }
  | { type: 'drawCards'; count: number }
  | { type: 'requirementMod'; stat: Stat; amount: number; who?: 'owner' | 'all'; section?: Section }
  | { type: 'nextAttackFromRear' }
  | { type: 'selfDamage'; amount: number }
  | { type: 'coinFlips'; count: number; damagePerHit: number }
  | { type: 'rollD6Multiply'; stat: Stat | Stat[] }          // used by attack.d6x only (documented here)
  | { type: 'winRoundIf'; oppVitBelow: number }
  | { type: 'revealRandomCard' }
  | { type: 'createToken'; token: 'katana' }
  | { type: 'bankPrevented' }
  | { type: 'ignoreDamage' }                                 // reaction effect names also appear here for schema docs
  | { type: 'reduceDamage'; amount: number }
  | { type: 'endOpponentTurn' }
  | { type: 'cleanse' }

/** One attack: the "Movement" part of a card. */
export interface AttackSpec {
  /** Flat bonus printed on the card ("+2 DMG"). */
  dmg: number
  /** Which stat(s) add to damage when rules.statDamage = 'listed'. 'req' (default) = stats on the requirement. 'none' = no stat. */
  stat?: 'req' | 'none' | Stat | Stat[]
  /** Roll D6 and multiply by this stat instead of using dmg (Crushing Blows). */
  d6x?: Stat | Stat[]
  /** Extra damage when the equipped weapon has this tag (Hack: Axe +1, Slice: Sword +1). */
  bonusIfWeapon?: { tag: Tag; amount: number }
  height?: Height
  direction?: Direction
  /** Does NOT use the equipped weapon's bonus. Default: weapon bonus applies for MeleeWeapon cards. */
  noWeaponBonus?: boolean
  /** Effects that apply if the attack connects (damage > 0). */
  onHit?: Effect[]
  /** Extra damage when the target is poisoned. */
  bonusIfOppPoisoned?: number
  /** Hits disengaged champions as if it had Reach. */
  reach?: boolean
  /** Counts as a melee weapon attack for reductions/parries. Derived from tags if absent. */
  melee?: boolean
  dmgType?: DmgType
  /** Stat used for CHR-attack bonuses etc. (derived from stat) */
}

export type ReactionOutcome =
  | { type: 'ignoreDamage' }
  | { type: 'reflectDamage' }
  | { type: 'reduceD6' }                                      // roll D6, subtract
  | { type: 'reduceFlat'; amount: number }
  | { type: 'endAttackerTurn' }
  | { type: 'zeroAttackerMpAfterHit' }

export interface AttackFilter {
  tag?: Tag; height?: Height; direction?: Direction; melee?: boolean
}
export interface ReactionSpec {
  /** Filter on the incoming attack. If it does not match, `otherwise` applies. */
  filter?: AttackFilter
  outcomes: ReactionOutcome[]
  otherwise?: ReactionOutcome[]
  /** If true the card can only be declared against attacks matching the filter. */
  onlyIfMatch?: boolean
}

export type Condition =
  | { statBelow: { stat: Stat; value: number } }
  | { cybernetic: true }
  | { humanoid: true }

export type Passive =
  | { type: 'statMod'; stat: Stat; amount: number; who?: 'owner' | 'all' }
  | { type: 'vitMax'; amount: number }
  | { type: 'attackBonus'; amount: number; appliesTo: 'all' | 'punch' | 'melee' | 'BareHanded' | 'chr' }
  | { type: 'weaponBonus'; oneHand: number; twoHand: number }
  | { type: 'reduceMelee'; amount: number }
  | { type: 'reduceAll'; amount: number | 'forestArmor'; condition?: Condition }
  | { type: 'ignoreMeleeOncePerTurn' }
  | { type: 'bloodOnAttack'; amount: number; appliesTo?: 'all' | 'punch' }
  | { type: 'poisonOnAttack'; appliesTo?: 'all' | 'punch' }
  | { type: 'blockBloodLoss' }
  | { type: 'bloodThresholdMod'; amount: number; who?: 'owner' | 'all' }
  | { type: 'advantage' }
  | { type: 'reach' }
  | { type: 'cybernetic' }
  | { type: 'requirementMod'; stat: Stat; amount: number; section?: Section; who?: 'owner' | 'all' }
  | { type: 'mvtMod'; amount: number; who?: 'owner' | 'all'; condition?: Condition }
  | { type: 'drawExtra'; amount: number }
  | { type: 'halveDamage' }
  | { type: 'negateDmgType'; dmgType: DmgType }
  | { type: 'ignoreAllDamage' }
  | { type: 'lifestealOnOppLoss' }
  | { type: 'immune'; to: 'poison' | 'blood' }
  | { type: 'dodgePerOppTurn'; amount: number }
  | { type: 'poisonTick'; amount: number; who?: 'owner' | 'all' }

export interface TriggerSpec { on: 'ownerTurnStart' | 'ownerTurnEnd' | 'anyTurnEnd'; effects: Effect[] }

export interface EquipSpec {
  slot: 'hand' | 'wearable'
  /** 1 or 2 hands; 'either' = player picks a grip (1H +x / 2H +y). */
  hands?: 1 | 2 | 'either'
  /** A real weapon (blocked for champions that cannot equip weapons). */
  weapon?: boolean
  /** Counts as "a melee weapon is equipped" (turns off Bare Handed). */
  melee?: boolean
  onEquip?: Effect[]
}

export interface CardEffects {
  /** Descriptive keywords on the card itself (Punch, Sword, 1H ...). */
  tags: Tag[]
  /** Loadout/champion requirement (any-of). e.g. ["BareHanded","MeleeWeapon"]; empty = anyone. */
  usableWith?: Tag[]
  /** Champion must have ALL of these (Humanoid, Knight ...). */
  needs?: Tag[]
  quickPlay?: boolean
  perpetual?: boolean
  /** Where the card ends up after resolving. */
  residency?: 'discard' | 'perpetual' | 'equipped' | 'cons' | 'arena' | 'boon'
  /** Movement-type card that cannot be played (template). */
  unplayable?: boolean
  attack?: AttackSpec
  /** Non-attack effects resolved on play. */
  onPlay?: Effect[]
  equip?: EquipSpec
  passive?: Passive[]
  triggers?: TriggerSpec[]
  reaction?: ReactionSpec
  duration?: Duration
  /** Effects resolved when a cons-slot card wears off. */
  onExpire?: Effect[]
  /** Blood Control - Knife: card becomes an equipment on play. */
  becomesEquipment?: boolean
  /** Perpetual that accumulates a D6 each owner turn (Heavy Debt). */
  debt?: boolean
  /** Prep card that is reactive by design (played in the response window). */
  note?: string
}

/** Champion mechanics (data/champions.effects.json). */
export interface ChampionEffects {
  tags: Tag[]                   // Humanoid, Samurai, ...
  noWeapons?: boolean           // cannot equip weapons
  noMelee?: boolean             // may never wield melee weapons (bare handed only)
  wearableSlots?: number
  dualWield?: boolean           // both hand weapons count
  reach?: boolean               // innate reach
  rangedAttacks?: boolean       // all attacks have reach (e.g. snipers)
  freeKatana?: { dmg: number }  // Specialty: equip a Katana for 0 Mvmt
  passive?: Passive[]
  /** Extra damage on attacks that match. */
  attackBonus?: { amount: number; appliesTo: 'all' | 'punch' | 'kick' | 'melee' | 'ranged' | 'fire' | 'BareHanded' | 'Sword' | 'Firearm' | 'chr' }[]
  /** All of this champion's attacks deal this damage type (Fire breath). */
  attackDmgType?: DmgType
  /** Card ids placed in the equipped zone for free at the start of every round (tokens: they vanish when removed). */
  startEquipped?: string[]
  note?: string
}

// ---------------------------------------------------------------------------------------------
// Runtime definitions
// ---------------------------------------------------------------------------------------------
export interface CardDef {
  id: string                    // "section/name"
  section: Section
  name: string
  cost: number | 'X'
  req: RequirementDef | null
  text: string
  secondary: number | null
  copies: number
  fx: CardEffects
  data: CardData
  isNew: boolean
}
export interface ChampDef {
  id: string                    // name
  data: ChampionData
  fx: ChampionEffects
  scale: 'legacy' | 'v2'
  tier: number
  isNew: boolean
}

// ---------------------------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------------------------
export interface CardInst {
  uid: string
  def: CardDef
  /** extra per-instance state: debt accumulator, grip chosen, tokens ... */
  grip?: 1 | 2
  counter?: number
  used?: boolean                // once-per-turn passive used this turn
  owner?: PlayerIndex           // original owner (cards can be stolen, e.g. Hand it Over)
  token?: boolean
  faceDown?: boolean
}

export type ZoneName = 'hand' | 'deck' | 'discard' | 'equipped' | 'perpetuals' | 'arena' | 'boons' | 'cons' | 'setPrep'

export interface TimedMod {
  kind: 'stat' | 'mvt' | 'reqMod'
  stat?: Stat | 'VIT'
  amount: number
  turnsLeft: number
  src: string
}

export interface PlayerState {
  idx: PlayerIndex
  name: string
  champ: ChampDef
  vit: number
  maxVitBase: number
  mp: number
  hand: CardInst[]
  deck: CardInst[]
  discard: CardInst[]
  equipped: CardInst[]          // hands + wearables
  perpetuals: CardInst[]
  arena: CardInst | null
  boons: CardInst[]
  cons: CardInst[]
  setPrep: CardInst[]
  blood: number
  poisoned: boolean
  disengaged: boolean
  nextAttackRear: boolean
  timed: TimedMod[]
  roundWins: number
  specialtyUsed: number
  dodgeUsed: number
  painBank: number              // damage ignored under Pain Pills
  revealed: string[]            // cards revealed to this player by IT ALL ADDS UP
  extraDraw: number
  stats: Record<Stat, number>   // base stats
  lastReveal?: string
}

export type Phase = 'main' | 'respond' | 'discard' | 'over'

export interface PendingAttack {
  attacker: PlayerIndex
  defender: PlayerIndex
  card: CardDef
  attack: AttackSpec
  tags: Tag[]
  height: Height
  direction: Direction
  melee: boolean
  punch: boolean
  reach: boolean
  dmgType: DmgType
  /** damage before reductions */
  raw: number
  breakdown: string[]
  onHit: Effect[]
  extraOnHit: Effect[]
  /** reaction state */
  ignore: boolean
  reflect: boolean
  reduce: number
  endAttackerTurn: boolean
  zeroMpAfterHit: boolean
  reactions: string[]
}

export interface LogEntry { turn: number; round: number; player: PlayerIndex | -1; msg: string; kind: 'info' | 'roll' | 'damage' | 'play' | 'status' | 'system' }

export type EndReason = 'ko' | 'turnCap' | 'bloodLoss' | 'fester' | 'deckOut' | 'forfeit' | 'matchCap'

export interface GameState {
  rules: RulesConfig
  rng: RNG
  players: [PlayerState, PlayerState]
  active: PlayerIndex
  toAct: PlayerIndex
  phase: Phase
  turn: number                  // global turn counter (match)
  roundTurn: number
  round: number
  pending: PendingAttack | null
  winner: PlayerIndex | null
  log: LogEntry[] | null        // null = logging disabled (simulations)
  uidCounter: number
  endReasons: EndReason[]       // per round
  roundLog: { winner: PlayerIndex; reason: EndReason; turns: number }[]
  /** Cards played this match: uid-independent counters for stats */
  playedStats: Record<string, number>[]   // per player: cardId -> times played
  /** set by effects; processed after each action */
  roundEnd: { winner: PlayerIndex; reason: EndReason } | null
  forceEnd: boolean
  hooks?: { onPlay?: (p: PlayerIndex, id: string) => void }
}

// ---------------------------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------------------------
export type Action =
  | { type: 'play'; uid: string; x?: number; grip?: 1 | 2; choice?: number; targetUid?: string }
  | { type: 'react'; uid: string; x?: number }
  | { type: 'reactSet'; uid: string }
  | { type: 'pass' }
  | { type: 'endTurn' }
  | { type: 'discard'; uid: string }
  | { type: 'unequip'; uid: string }
  | { type: 'specialty' }
  | { type: 'cashIn'; uid: string }

export interface ActionResult { ok: boolean; error?: string }
