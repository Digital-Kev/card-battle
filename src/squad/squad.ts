// SQUAD MODE (5 v 5). Every champion is a full engine "player" (PlayerState); the team shares one deck, hand, discard pile,
// Movement pool, Arena and Boons. Whenever a card is played we build a small two-champion *view* (actor vs target) whose
// arrays are the team's shared arrays, run the proven duel engine on it, then copy the results back. This keeps all 150
// card behaviours identical to the duel game while adding teams, formation and targeting. See DECISIONS.md.
import {
  CHAMPIONS, DEFAULT_RULES, RNG, autoDeck, listChampions, makeRules,
  type Action, type ActionResult, type CardDef, type CardInst, type ChampDef, type GameState, type LogEntry, type PlayerState, type RulesConfig,
} from '../engine'
import { applyAction } from '../engine'
import { buildAttack, loseVit } from '../engine/effects'
import { expireCons, fireTriggers, playReason, applyStartEquipped } from '../engine/game'
import { eachPassive, hasAdvantage, maxVit, mvtFor } from '../engine/derive'
import { allInsts, detach, drawOne, newInst, note } from '../engine/state'
import { rollD6 } from '../engine/rng'

export interface Unit extends PlayerState { ko: boolean; side: 0 | 1; slot: number }
export interface Side {
  idx: 0 | 1; name: string; human: boolean
  deck: CardInst[]; hand: CardInst[]; discard: CardInst[]; arena: CardInst | null; boons: CardInst[]
  units: Unit[]; mp: number
}
interface Cur { view: GameState; A: Unit; B: Unit; aA: boolean; aB: boolean }
export interface SquadState {
  rules: RulesConfig; viewRules: RulesConfig; rng: RNG
  sides: [Side, Side]
  active: 0 | 1
  phase: 'main' | 'respond' | 'discard' | 'over'
  turn: number
  winner: 0 | 1 | null
  endReason: string
  log: LogEntry[]
  logging: boolean
  uid: number
  cur: Cur | null            // open response window
}
export interface SquadSetup {
  teams: [(string | ChampDef)[], (string | ChampDef)[]]
  decks: [string[], string[]]
  seed: number
  human?: [boolean, boolean]
  names?: [string, string]
  logging?: boolean
  rules?: Partial<RulesConfig>
}

const other = (i: 0 | 1): 0 | 1 => (i === 0 ? 1 : 0)

// ------------------------------------------------------------------ positions
export const aliveUnits = (s: Side): Unit[] => s.units.filter(u => !u.ko)
export const frontRow = (sq: SquadState, s: Side): Unit[] => aliveUnits(s).slice(0, sq.rules.squadFrontRow)
export const backRow = (sq: SquadState, s: Side): Unit[] => aliveUnits(s).slice(sq.rules.squadFrontRow)
export const isFront = (sq: SquadState, u: Unit): boolean => frontRow(sq, sq.sides[u.side]).includes(u)

// ------------------------------------------------------------------ views
function buildView(sq: SquadState, A: Unit, B: Unit, aA = true, aB = true): Cur {
  const sa = sq.sides[A.side], sb = sq.sides[B.side]
  for (const [u, s, att, i] of [[A, sa, aA, 0], [B, sb, aB, 1]] as [Unit, Side, boolean, 0 | 1][]) {
    u.idx = i; u.hand = s.hand; u.deck = s.deck; u.discard = s.discard; u.mp = s.mp
    u.arena = att ? s.arena : null; u.boons = att ? s.boons : []
  }
  const view = {
    rules: sq.viewRules, rng: sq.rng, players: [A, B], active: 0, toAct: 0, phase: 'main', turn: sq.turn, roundTurn: sq.turn, round: 1,
    pending: null, winner: null, log: sq.logging ? [] : null, uidCounter: sq.uid, endReasons: [], roundLog: [], playedStats: [{}, {}],
    roundEnd: null, forceEnd: false,
  } as unknown as GameState
  return { view, A, B, aA, aB }
}

function closeView(sq: SquadState, c: Cur): void {
  const { view, A, B } = c
  for (const [u, s, att] of [[A, sq.sides[A.side], c.aA], [B, sq.sides[B.side], c.aB]] as [Unit, Side, boolean][]) {
    s.hand = u.hand; s.deck = u.deck; s.discard = u.discard; s.mp = u.mp
    if (att) { s.arena = u.arena; s.boons = u.boons }
    u.hand = []; u.deck = []; u.discard = []; u.arena = null; u.boons = []
  }
  sq.uid = view.uidCounter
  if (view.log) {
    for (const e of view.log) {
      if (e.kind === 'system' && e.msg.startsWith('★')) continue
      sq.log.push({ ...e, turn: sq.turn, player: e.player === -1 ? -1 : e.player === 0 ? A.side : B.side })
    }
  }
}

function withView<T>(sq: SquadState, A: Unit, B: Unit, fn: (v: GameState) => T, aA = true, aB = true): T {
  // A response window is open: its two champions are attached to the shared arrays and must not be re-attached. Read-only questions about
  // them are answered from the open view; questions about other champions use a stand-in opponent that is not part of the window.
  const open = sq.cur
  if (open) {
    if (A === open.A || A === open.B) return fn(open.view)
    if (B === open.A || B === open.B) {
      const alt = sq.sides[B.side].units.find(u => !u.ko && u !== open.A && u !== open.B) ?? sq.sides[A.side].units.find(u => !u.ko && u !== A && u !== open.A && u !== open.B)
      B = alt ?? makeUnit(B.champ, B.side, B.slot, B.name, 1)   // no free stand-in: use a throw-away ghost
    }
  }
  const c = buildView(sq, A, B, aA, aB)
  try { return fn(c.view) } finally { closeViewQuiet(sq, c) }
}
/** Close a view that was only used for read-only questions: restore without logging. */
function closeViewQuiet(sq: SquadState, c: Cur): void { const l = c.view.log; c.view.log = null; closeView(sq, c); c.view.log = l }

const dummyEnemy = (sq: SquadState, s: Side): Unit => { const o = sq.sides[other(s.idx)]; return frontRow(sq, o)[0] ?? aliveUnits(o)[0] ?? o.units[0] }

// ------------------------------------------------------------------ KOs and winning
function processKOs(sq: SquadState): void {
  for (const s of sq.sides) for (const u of s.units) {
    if (u.ko || u.vit > 0) continue
    u.ko = true; u.vit = 0
    sq.log.push({ turn: sq.turn, round: 1, player: s.idx, kind: 'damage', msg: `💀 ${u.name} is knocked out!` })
    for (const c of allInsts(u)) { detach(u, c.uid); if (!c.token) s.discard.push(c) }
    u.timed = []; u.blood = 0; u.poisoned = false
  }
  const dead = sq.sides.map(s => aliveUnits(s).length === 0)
  if (dead[0] || dead[1]) {
    sq.phase = 'over'; sq.cur = null
    sq.winner = dead[0] && dead[1] ? other(sq.active) : dead[0] ? 1 : 0
    sq.endReason = 'ko'
    sq.log.push({ turn: sq.turn, round: 1, player: sq.winner, kind: 'system', msg: `★★ ${sq.sides[sq.winner].name} wins — all enemy champions are knocked out!` })
  }
}

const teamVitPct = (sq: SquadState, s: Side): number => {
  const a = aliveUnits(s); if (!a.length) return 0
  return a.reduce((t, u) => t + u.vit / withView(sq, u, dummyEnemy(sq, s), v => maxVit(v, u)), 0) / s.units.length
}

// ------------------------------------------------------------------ setup
function makeUnit(champ: ChampDef, side: 0 | 1, slot: number, name: string, vitScale: number): Unit {
  const s = { ...champ.data.stats, VIT: Math.max(5, Math.round(champ.data.stats.VIT * vitScale)) }
  return {
    idx: 0, name, champ, vit: s.VIT, maxVitBase: s.VIT, mp: 0, hand: [], deck: [], discard: [], equipped: [], perpetuals: [], arena: null, boons: [], cons: [],
    setPrep: [], blood: 0, poisoned: false, disengaged: false, nextAttackRear: false, timed: [], roundWins: 0, specialtyUsed: 0, dodgeUsed: 0, painBank: 0,
    revealed: [], extraDraw: 0, stats: { STR: s.STR, DEX: s.DEX, MND: s.MND, SPR: s.SPR, CHR: s.CHR } as PlayerState['stats'],
    ko: false, side, slot,
  }
}

export function createSquad(setup: SquadSetup): SquadState {
  const rules = makeRules(setup.rules ?? {})
  const rng = new RNG(setup.seed)
  const sq = {
    rules, viewRules: { ...rules, roundsToWin: 1, handLimit: 99 }, rng, active: 0, phase: 'main', turn: 0, winner: null, endReason: '', log: [], logging: setup.logging ?? true,
    uid: 1, cur: null,
  } as unknown as SquadState
  const teams = setup.teams.map(t => t.map(c => (typeof c === 'string' ? CHAMPIONS[c] : c))) as [ChampDef[], ChampDef[]]
  const sides = [0, 1].map(i => {
    const idx = i as 0 | 1
    const s: Side = { idx, name: setup.names?.[idx] ?? (idx === 0 ? 'Player 1' : 'Player 2'), human: setup.human?.[idx] ?? true, deck: [], hand: [], discard: [], arena: null, boons: [], units: [], mp: 0 }
    s.units = teams[idx].map((c, k) => makeUnit(c, idx, k, idx === 1 && teams[0].some(x => x.id === c.id) ? `${c.id} (2)` : c.id, rules.squadVitScale))
    for (const id of setup.decks[idx]) { const inst = newInst({ uidCounter: sq.uid++ } as GameState, getCardDef(id)); inst.owner = idx; s.deck.push(inst) }
    return s
  }) as [Side, Side]
  sq.sides = sides
  for (const s of sides) { rng.shuffle(s.deck); for (let i = 0; i < rules.squadStartingHand; i++) { const c = s.deck.pop(); if (c) s.hand.push(c) } }
  for (const s of sides) for (const u of s.units) {
    const c = buildView(sq, u, dummyEnemy(sq, s))
    applyStartEquipped(c.view, u); u.vit = maxVit(c.view, u)
    closeViewQuiet(sq, c)
  }
  sq.active = rules.firstPlayer === 'random' ? (rng.coin() ? 0 : 1) : 0
  { const second = sq.sides[other(sq.active)]; for (let i = 0; i < rules.squadSecondPlayerExtraCards; i++) { const c = second.deck.pop(); if (c) second.hand.push(c) } }
  startSideTurn(sq)
  return sq
}
import { CARDS } from '../engine'
const getCardDef = (id: string): CardDef => { const c = CARDS[id]; if (!c) throw new Error('Unknown card ' + id); return c }

// ------------------------------------------------------------------ turn flow
function startSideTurn(sq: SquadState): void {
  const side = sq.sides[sq.active], foe = sq.sides[other(sq.active)]
  sq.turn++; sq.phase = 'main'
  if (sq.turn > sq.rules.squadMaxTurns) {
    const a = teamVitPct(sq, sq.sides[0]), b = teamVitPct(sq, sq.sides[1])
    sq.winner = a > b ? 0 : b > a ? 1 : other(sq.active); sq.phase = 'over'; sq.endReason = 'turnCap'
    sq.log.push({ turn: sq.turn, round: 1, player: sq.winner, kind: 'system', msg: `★★ Turn limit reached — ${sq.sides[sq.winner].name} wins on remaining VIT.` })
    return
  }
  for (const u of foe.units) { u.dodgeUsed = 0; for (const c of allInsts(u)) c.used = undefined }
  const alive = aliveUnits(side)
  alive.forEach((u, k) => {
    u.disengaged = false; u.specialtyUsed = 0
    const c = buildView(sq, u, dummyEnemy(sq, side), true, true)
    const v = c.view
    for (const cc of [...u.cons]) { cc.counter = (cc.counter ?? 1) - 1; if (cc.counter <= 0) expireCons(v, u, cc) }
    if (u.poisoned) {
      let dmg = sq.rules.poisonDamage
      eachPassive(v, 0, pa => { if (pa.type === 'poisonTick') dmg += pa.amount })
      loseVit(v, u, dmg, 'poison')
    }
    if (k > 0) { const ar = u.arena, bo = u.boons; u.arena = null; u.boons = []; fireTriggers(v, 'ownerTurnStart', 0); u.arena = ar; u.boons = bo }
    else fireTriggers(v, 'ownerTurnStart', 0)
    closeView(sq, c)
  })
  processKOs(sq); if ((sq.phase as string) === 'over') return
  // draw and Movement pool
  const live = aliveUnits(side)
  let draws = sq.rules.squadDrawPerTurn, mvt = 0
  for (const u of live) withView(sq, u, dummyEnemy(sq, side), v => { eachPassive(v, 0, pa => { if (pa.type === 'drawExtra') draws += pa.amount }); mvt += mvtFor(v, u) })
  const c = buildView(sq, live[0], dummyEnemy(sq, side))
  for (let i = 0; i < draws; i++) drawOne(c.view, live[0])
  closeView(sq, c)
  side.mp = Math.max(1, Math.ceil(mvt / sq.rules.squadMpDivisor))
  sq.log.push({ turn: sq.turn, round: 1, player: side.idx, kind: 'system', msg: `— Turn ${sq.turn}: ${side.name} — ${side.mp} Movement, draws ${draws}, ${live.length} champions standing —` })
}

export function endTurn(sq: SquadState): ActionResult {
  if (sq.phase !== 'main' || sq.cur) return { ok: false, error: 'Cannot end the turn now' }
  const side = sq.sides[sq.active]
  aliveUnits(side).forEach((u, k) => {
    const c = buildView(sq, u, dummyEnemy(sq, side), true, false)
    const v = c.view
    for (const cc of u.perpetuals) if (cc.def.fx.debt) {
      const r = rollD6(v.rng, hasAdvantage(v, u)); cc.counter = (cc.counter ?? 0) + r.value
      note(v, 0, 'roll', () => `${u.name} rolls D6 for Heavy Debt: ${r.value} (total ${cc.counter})`)
    }
    const run = (when: 'ownerTurnEnd' | 'anyTurnEnd') => {
      if (k > 0) { const ar = u.arena, bo = u.boons; u.arena = null; u.boons = []; fireTriggers(v, when, 0); u.arena = ar; u.boons = bo } else fireTriggers(v, when, 0)
    }
    run('ownerTurnEnd'); run('anyTurnEnd')
    u.timed = u.timed.filter(t => --t.turnsLeft > 0)
    closeView(sq, c)
  })
  // the opposing side's "any turn end" triggers (Arena effects) also fire
  const foe = sq.sides[other(sq.active)]
  aliveUnits(foe).forEach((u, k) => {
    const c = buildView(sq, u, dummyEnemy(sq, foe), true, false); const v = c.view
    if (k > 0) { const ar = u.arena, bo = u.boons; u.arena = null; u.boons = []; fireTriggers(v, 'anyTurnEnd', 0); u.arena = ar; u.boons = bo } else fireTriggers(v, 'anyTurnEnd', 0)
    closeView(sq, c)
  })
  processKOs(sq); if ((sq.phase as string) === 'over') return { ok: true }
  if (side.hand.length > sq.rules.squadHandLimit) { sq.phase = 'discard'; return { ok: true } }
  sq.active = other(sq.active); startSideTurn(sq)
  return { ok: true }
}

export function discard(sq: SquadState, uid: string): ActionResult {
  if (sq.phase !== 'discard') return { ok: false, error: 'Not discarding' }
  const side = sq.sides[sq.active]
  const i = side.hand.findIndex(c => c.uid === uid)
  if (i < 0) return { ok: false, error: 'Card not in hand' }
  const [c] = side.hand.splice(i, 1); side.discard.push(c)
  sq.log.push({ turn: sq.turn, round: 1, player: side.idx, kind: 'info', msg: `${side.name} discards ${c.def.name} (hand limit)` })
  if (side.hand.length <= sq.rules.squadHandLimit) { sq.active = other(sq.active); startSideTurn(sq) }
  return { ok: true }
}

// ------------------------------------------------------------------ playing cards
const OPP_DEFAULT = new Set(['damage', 'addCounters', 'poison', 'discardRandom', 'removeEquipped', 'removeArena', 'stealEquipped', 'endOpponentTurn'])
/** Does playing this card need an enemy champion chosen as its target? */
export function needsEnemy(def: CardDef): boolean {
  const fx = def.fx
  if (fx.attack) return true
  const all = [...(fx.onPlay ?? [])]
  for (const e of all as { type: string; target?: string }[]) {
    if (e.target === 'opp' || e.target === 'both' || e.target === 'allEngagedOpp') return true
    if (e.target === undefined && OPP_DEFAULT.has(e.type)) return true
  }
  return false
}
/** Attacks that can be made from / against the back row: Reach, Fire, Ranged, Firearm, Mind, Charisma, Thrown. */
export function isLongRange(a: { reach: boolean; tags: string[]; dmgType: string }): boolean {
  return a.reach || a.dmgType === 'Fire' || a.tags.some(t => ['Ranged', 'Firearm', 'Fire', 'Mind', 'Charisma', 'Thrown', 'Reach'].includes(t))
}

export interface PlayExtra { x?: number; grip?: 1 | 2; choice?: number }

/** null = legal. Does not change the game. */
export function playCheck(sq: SquadState, uid: string, actorSlot: number, targetSlot: number | null, ex: PlayExtra = {}): string | null {
  if (sq.phase !== 'main' || sq.cur) return 'Not your main phase'
  const side = sq.sides[sq.active], foe = sq.sides[other(sq.active)]
  const card0 = side.hand.find(c => c.uid === uid)
  if (card0) {
    if (card0.def.cost === 'X' && ex.x === undefined) return playCheck(sq, uid, actorSlot, targetSlot, { ...ex, x: 1 })
    if (card0.def.fx.equip?.hands === 'either' && ex.grip === undefined) { const a = playCheck(sq, uid, actorSlot, targetSlot, { ...ex, grip: 1 }); return a === null ? null : playCheck(sq, uid, actorSlot, targetSlot, { ...ex, grip: 2 }) }
  }
  const A = side.units[actorSlot]
  if (!A || A.ko) return 'No such champion'
  const inst = side.hand.find(c => c.uid === uid)
  if (!inst) return 'Card not in hand'
  const def = inst.def
  const need = needsEnemy(def)
  let B = targetSlot !== null ? foe.units[targetSlot] : undefined
  if (need && (!B || B.ko)) return 'Choose an enemy champion'
  if (!B || B.ko) B = dummyEnemy(sq, side)
  return withView(sq, A, B, v => {
    if (def.fx.attack) {
      const pa = buildAttack(v, 0, def, ex.x, true)
      const long = isLongRange(pa)
      if (!isFront(sq, A) && !long) return 'Back row: only Reach, ranged, Fire, Mind or Charisma attacks can be made from here'
      if (!isFront(sq, B!) && !long) return 'Protected by the front row — needs a Reach / ranged / spell attack'
      if (B!.disengaged && !pa.reach) return 'Target is disengaged (needs Reach)'
    }
    return playReason(v, A, def, ex.x, ex.grip)
  })
}

/** Legal X / grip variants of a card for an actor (usually just [{}]). */
export function playVariants(sq: SquadState, uid: string, actorSlot: number, targetSlot: number | null): PlayExtra[] {
  const side = sq.sides[sq.active]
  const inst = side.hand.find(c => c.uid === uid); if (!inst) return []
  const def = inst.def, out: PlayExtra[] = []
  if (def.cost === 'X') { for (let x = 1; x <= side.mp; x++) if (playCheck(sq, uid, actorSlot, targetSlot, { x }) === null) out.push({ x }) }
  else if (def.fx.equip?.hands === 'either') { for (const g of [1, 2] as const) if (playCheck(sq, uid, actorSlot, targetSlot, { grip: g }) === null) out.push({ grip: g }) }
  else if (playCheck(sq, uid, actorSlot, targetSlot) === null) out.push({})
  return out
}

export function play(sq: SquadState, uid: string, actorSlot: number, targetSlot: number | null, ex: PlayExtra = {}): ActionResult {
  const why = playCheck(sq, uid, actorSlot, targetSlot, ex)
  if (why) return { ok: false, error: why }
  const side = sq.sides[sq.active], foe = sq.sides[other(sq.active)]
  const A = side.units[actorSlot]
  const B = targetSlot !== null && needsEnemy(side.hand.find(c => c.uid === uid)!.def) ? foe.units[targetSlot] : dummyEnemy(sq, side)
  const c = buildView(sq, A, B)
  const r = applyAction(c.view, { type: 'play', uid, x: ex.x, grip: ex.grip, choice: ex.choice })
  if (!r.ok) { closeViewQuiet(sq, c); return r }
  if (c.view.phase === 'respond') { sq.cur = c; sq.phase = 'respond'; return r }
  closeView(sq, c); processKOs(sq)
  return r
}

/** Reactions the defending champion could play right now (uids). */
export function reactionOptions(sq: SquadState): string[] {
  if (!sq.cur) return []
  const v = sq.cur.view
  return v.players[1].hand.filter(c => {
    try { return applyReactCheck(v, c) } catch { return false }
  }).map(c => c.uid)
}
import { reactReason } from '../engine/game'
function applyReactCheck(v: GameState, c: CardInst): boolean { return reactReason(v, v.players[1], c.def) === null }

export function respond(sq: SquadState, a: Action): ActionResult {
  const c = sq.cur
  if (!c || sq.phase !== 'respond') return { ok: false, error: 'No attack to respond to' }
  if (a.type !== 'react' && a.type !== 'pass' && a.type !== 'reactSet') return { ok: false, error: 'Respond or pass' }
  const r = applyAction(c.view, a)
  if (!r.ok) return r
  if (c.view.phase !== 'respond') { sq.cur = null; sq.phase = 'main'; closeView(sq, c); processKOs(sq) }
  return r
}

// ------------------------------------------------------------------ deck / team helpers
export function validateTeam(champs: ChampDef[], rules: RulesConfig = DEFAULT_RULES): string[] {
  const e: string[] = []
  if (champs.length !== rules.squadTeamSize) e.push(`Pick exactly ${rules.squadTeamSize} champions (${champs.length} chosen)`)
  if (new Set(champs.map(c => c.id)).size !== champs.length) e.push('A champion can only be on the team once')
  const t = champs.reduce((n, c) => n + c.tier, 0)
  if (t > rules.squadTierBudget) e.push(`Tier budget ${t}/${rules.squadTierBudget} exceeded`)
  return e
}

export function autoTeam(rng: RNG, rules: RulesConfig = DEFAULT_RULES): ChampDef[] {
  const pool = listChampions()
  for (let tries = 0; tries < 500; tries++) {
    const team: ChampDef[] = []; let budget = rules.squadTierBudget
    const shuffled = [...pool]; rng.shuffle(shuffled)
    for (const c of shuffled) {
      const left = rules.squadTeamSize - team.length - 1
      if (team.length < rules.squadTeamSize && c.tier <= budget - left) { team.push(c); budget -= c.tier }
    }
    if (validateTeam(team, rules).length === 0) return team
  }
  throw new Error('could not draft a team')
}

/** A shared 40-card deck that serves every champion on the team: section quotas, cards drawn from what each champion can actually cast. */
const QUOTA: Record<string, number> = { mvnt: 0.45, eqip: 0.17, prep: 0.12, cons: 0.12, boon: 0.08, arena: 0.06 }
export function squadDeck(team: ChampDef[], rng: RNG, rules: RulesConfig = DEFAULT_RULES): string[] {
  const duelRules = makeRules({ ...rules })
  const freq: Record<string, number> = {}
  for (const c of team) for (let k = 0; k < 4; k++) for (const id of autoDeck(c, rng, duelRules)) freq[id] = (freq[id] ?? 0) + 1
  const counts: Record<string, number> = {}
  const out: string[] = []
  const cap = (id: string) => Math.min(rules.maxCopies, CARDS[id].copies || rules.maxCopies)
  const pick = (section: string | null): boolean => {
    const cands = Object.keys(freq).filter(id => (section === null || CARDS[id].section === section) && (counts[id] ?? 0) < cap(id))
    if (!cands.length) return false
    const total = cands.reduce((n, id) => n + freq[id], 0)
    let r = rng.next() * total, chosen = cands[0]
    for (const id of cands) { r -= freq[id]; if (r <= 0) { chosen = id; break } }
    counts[chosen] = (counts[chosen] ?? 0) + 1; out.push(chosen); return true
  }
  for (const [sec, share] of Object.entries(QUOTA)) { const n = Math.round(rules.squadDeckSize * share); for (let i = 0; i < n && out.length < rules.squadDeckSize; i++) if (!pick(sec)) break }
  while (out.length < rules.squadDeckSize) if (!pick(null)) break
  // still short (tiny pools): top up with anything castable by the team
  for (const id of Object.keys(CARDS)) { while (out.length < rules.squadDeckSize && (counts[id] ?? 0) < cap(id) && !CARDS[id].fx.unplayable && CARDS[id].copies !== 0) { counts[id] = (counts[id] ?? 0) + 1; out.push(id) } }
  return out
}

// exported for query.ts / ai.ts
export const __withView = withView
export const __dummy = dummyEnemy
