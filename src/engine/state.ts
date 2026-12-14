// State construction, zones and logging.
import { DEFAULT_RULES, type RulesConfig } from './rules.config'
import { RNG } from './rng'
import { CARDS, CHAMPIONS, getCard } from './data'
import type { CardDef, CardInst, ChampDef, GameState, LogEntry, PlayerIndex, PlayerState, Stat, ZoneName } from './types'
import { maxVit } from './derive'

export interface MatchSetup {
  champions: [string | ChampDef, string | ChampDef]
  decks: [string[], string[]]
  seed: number
  rules?: Partial<RulesConfig>
  logging?: boolean
  names?: [string, string]
}

export function newInst(state: GameState, def: CardDef, token = false): CardInst {
  return { uid: `${token ? 't' : 'c'}${state.uidCounter++}`, def, token: token || undefined }
}

export function note(state: GameState, player: PlayerIndex | -1, kind: LogEntry['kind'], msg: string | (() => string)): void {
  if (!state.log) return
  state.log.push({ turn: state.turn, round: state.round, player, kind, msg: typeof msg === 'string' ? msg : msg() })
}

function makePlayer(state: GameState, idx: PlayerIndex, champ: ChampDef, deckIds: string[], name: string): PlayerState {
  const s = champ.data.stats
  const p: PlayerState = {
    idx, name, champ, vit: s.VIT, maxVitBase: s.VIT, mp: 0, hand: [], deck: [], discard: [], equipped: [], perpetuals: [],
    arena: null, boons: [], cons: [], setPrep: [], blood: 0, poisoned: false, disengaged: false, nextAttackRear: false,
    timed: [], roundWins: 0, specialtyUsed: 0, dodgeUsed: 0, painBank: 0, revealed: [], extraDraw: 0,
    stats: { STR: s.STR, DEX: s.DEX, MND: s.MND, SPR: s.SPR, CHR: s.CHR } as Record<Stat, number>,
  }
  for (const id of deckIds) { const inst = newInst(state, getCard(id)); inst.owner = idx; p.deck.push(inst) }
  return p
}

export function createMatch(setup: MatchSetup): GameState {
  const rules = { ...DEFAULT_RULES, ...(setup.rules ?? {}) }
  const rng = new RNG(setup.seed)
  const state = {
    rules, rng, active: 0, toAct: 0, phase: 'main', turn: 0, roundTurn: 0, round: 1, pending: null, winner: null,
    log: setup.logging ? [] : null, uidCounter: 1, endReasons: [], roundLog: [], playedStats: [{}, {}], roundEnd: null, forceEnd: false,
  } as unknown as GameState
  const ch = setup.champions.map(c => (typeof c === 'string' ? CHAMPIONS[c] : c)) as [ChampDef, ChampDef]
  if (!ch[0] || !ch[1]) throw new Error('Unknown champion')
  if (!rules.allowV2Champions && (ch[0].scale === 'v2' || ch[1].scale === 'v2') && ch[0].scale !== ch[1].scale)
    throw new Error('Cannot mix v2-scale champions with legacy champions (see rules.config allowV2Champions)')
  state.players = [
    makePlayer(state, 0, ch[0], setup.decks[0], setup.names?.[0] ?? ch[0].id),
    makePlayer(state, 1, ch[1], setup.decks[1], setup.names?.[1] ?? ch[1].id),
  ]
  for (const p of state.players) { rng.shuffle(p.deck); for (let i = 0; i < rules.startingHand; i++) drawOne(state, p, true) }
  state.active = rules.firstPlayer === 'random' ? (rng.coin() ? 0 : 1) : 0
  return state
}

/** Draw one card. Returns false if nothing could be drawn. */
export function drawOne(state: GameState, p: PlayerState, opening = false): boolean {
  if (p.deck.length === 0) {
    if (state.rules.deckOut === 'reshuffle' && p.discard.length > 0) {
      p.deck = p.discard
      p.discard = []
      state.rng.shuffle(p.deck)
      note(state, p.idx, 'system', `${p.name} reshuffles their discard pile into the deck`)
    } else {
      if (state.rules.deckOut === 'loseRound' && !opening) state.roundEnd ??= { winner: (1 - p.idx) as PlayerIndex, reason: 'deckOut' }
      return false
    }
  }
  const c = p.deck.pop()
  if (!c) return false
  p.hand.push(c)
  return true
}

const ZONES: ZoneName[] = ['hand', 'deck', 'discard', 'equipped', 'perpetuals', 'boons', 'cons', 'setPrep']

export function findInst(p: PlayerState, uid: string): { inst: CardInst; zone: ZoneName } | null {
  for (const z of ZONES) {
    const arr = p[z] as CardInst[]
    for (const c of arr) if (c.uid === uid) return { inst: c, zone: z }
  }
  if (p.arena && p.arena.uid === uid) return { inst: p.arena, zone: 'arena' }
  return null
}

/** Remove an instance from whichever zone holds it (does not trigger removal effects). */
export function detach(p: PlayerState, uid: string): CardInst | null {
  const f = findInst(p, uid)
  if (!f) return null
  if (f.zone === 'arena') { p.arena = null; return f.inst }
  const arr = p[f.zone] as CardInst[]
  arr.splice(arr.indexOf(f.inst), 1)
  return f.inst
}

export function allInsts(p: PlayerState): CardInst[] {
  const out: CardInst[] = []
  for (const z of ZONES) for (const c of p[z] as CardInst[]) out.push(c)
  if (p.arena) out.push(p.arena)
  return out
}

/** After max VIT may have changed (equipment with +VIT came or went). */
export function syncVit(state: GameState, p: PlayerState, oldMax: number): void {
  const nm = maxVit(state, p)
  if (nm > oldMax) p.vit += nm - oldMax
  else if (p.vit > nm) p.vit = Math.max(p.vit > 0 ? 1 : 0, nm)
}

export function playerStatsOf(state: GameState, i: PlayerIndex) { return state.players[i] }
export { CARDS }
