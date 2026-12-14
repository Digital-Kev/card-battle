// Derived values: stats, passives, loadout, requirements, movement. Pure functions of GameState.
import type { CardDef, CardInst, Condition, GameState, Passive, PlayerIndex, PlayerState, Stat, Tag } from './types'
import { STATS } from './types'

export const other = (i: PlayerIndex): PlayerIndex => (i === 0 ? 1 : 0)

/** Normalise champion Type / Sub-Type strings into tags. */
const TYPE_TAGS: Record<string, Tag> = {
  humanoid: 'Humanoid', knight: 'Knight', samurai: 'Samurai', beastkin: 'BeastKin', cybernetic: 'Cybernetic',
  gunslinger: 'Gunslinger', 'martial artist': 'MartialArtist', martialartist: 'MartialArtist',
}
const champTagCache = new WeakMap<object, Set<Tag>>()
export function champTags(p: PlayerState): Set<Tag> {
  let s = champTagCache.get(p.champ)
  if (s) return s
  s = new Set<Tag>(p.champ.fx.tags)
  const raw = `${p.champ.data.type} ${p.champ.data.subType}`.toLowerCase()
  for (const [k, v] of Object.entries(TYPE_TAGS)) if (raw.includes(k)) s.add(v)
  champTagCache.set(p.champ, s)
  return s
}

/** Iterate every passive that currently applies to player `i`. */
export function eachPassive(state: GameState, i: PlayerIndex, cb: (pa: Passive, src: CardInst | null) => void): void {
  const p = state.players[i]
  const cp = p.champ.fx.passive
  if (cp) for (const pa of cp) cb(pa, null)
  for (const c of p.equipped) { const ps = c.def.fx.passive; if (ps) for (const pa of ps) cb(pa, c) }
  for (const c of p.boons) { const ps = c.def.fx.passive; if (ps) for (const pa of ps) cb(pa, c) }
  for (const c of p.cons) { const ps = c.def.fx.passive; if (ps) for (const pa of ps) cb(pa, c) }
  for (const c of p.perpetuals) { const ps = c.def.fx.passive; if (ps) for (const pa of ps) cb(pa, c) }
  if (p.arena) { const ps = p.arena.def.fx.passive; if (ps) for (const pa of ps) cb(pa, p.arena) }
  // opponent's arena applies to us when its passive says who:'all'
  const oa = state.players[other(i)].arena
  if (oa) { const ps = oa.def.fx.passive; if (ps) for (const pa of ps) if ((pa as any).who === 'all') cb(pa, oa) }
}

export interface Loadout { bare: boolean; melee: boolean; reach: boolean; cyber: boolean; tags: Set<Tag> }
export function loadout(state: GameState, p: PlayerState): Loadout {
  const tags = new Set<Tag>(champTags(p))
  let melee = false
  for (const c of p.equipped) {
    if (c.def.fx.equip?.melee) melee = true
    for (const t of c.def.fx.tags) tags.add(t)
  }
  let reach = !!(p.champ.fx.reach || p.champ.fx.rangedAttacks)
  let cyber = tags.has('Cybernetic')
  eachPassive(state, p.idx, pa => { if (pa.type === 'reach') reach = true; else if (pa.type === 'cybernetic') cyber = true })
  if (cyber) tags.add('Cybernetic')
  if (!melee) tags.add('BareHanded'); else tags.add('MeleeWeapon')
  return { bare: !melee, melee, reach, cyber, tags }
}

export function effStat(state: GameState, p: PlayerState, stat: Stat): number {
  let v = p.stats[stat]
  eachPassive(state, p.idx, pa => { if (pa.type === 'statMod' && pa.stat === stat) v += pa.amount })
  for (const t of p.timed) if (t.kind === 'stat' && t.stat === stat) v += t.amount
  return v < 0 ? 0 : v
}

export function maxVit(state: GameState, p: PlayerState): number {
  let v = p.maxVitBase
  eachPassive(state, p.idx, pa => { if (pa.type === 'vitMax') v += pa.amount })
  return v
}

export function hasAdvantage(state: GameState, p: PlayerState): boolean {
  let a = false
  eachPassive(state, p.idx, pa => { if (pa.type === 'advantage') a = true })
  return a
}

export function immuneTo(state: GameState, p: PlayerState, what: 'poison' | 'blood'): boolean {
  let r = false
  eachPassive(state, p.idx, pa => {
    if (pa.type === 'immune' && pa.to === what) r = true
    if (what === 'blood' && pa.type === 'blockBloodLoss') r = true
  })
  return r
}

export function bloodThreshold(state: GameState, p: PlayerState): number {
  let t = state.rules.bloodThreshold
  eachPassive(state, p.idx, pa => { if (pa.type === 'bloodThresholdMod') t += pa.amount })
  return t
}

function condOk(state: GameState, p: PlayerState, c: Condition | undefined): boolean {
  if (!c) return true
  if ('statBelow' in c) return effStat(state, p, c.statBelow.stat) < c.statBelow.value
  if ('cybernetic' in c) return loadout(state, p).cyber
  if ('humanoid' in c) return champTags(p).has('Humanoid')
  return true
}
export { condOk }

export function mvtFor(state: GameState, p: PlayerState): number {
  let m = p.champ.data.movement
  eachPassive(state, p.idx, pa => {
    if (pa.type === 'mvtMod' && condOk(state, p, pa.condition)) m += pa.amount
  })
  for (const t of p.timed) if (t.kind === 'mvt') m += t.amount
  return Math.max(state.rules.minMvt, m)
}

/** Requirement value after Blessings / Cybernetic Arm etc. */
export function effectiveReq(state: GameState, p: PlayerState, card: CardDef, stat: Stat): number {
  const base = card.req?.stats[stat]
  if (base === undefined) return 0
  let v = base
  eachPassive(state, p.idx, pa => {
    if (pa.type === 'requirementMod' && pa.stat === stat && (!pa.section || pa.section === card.section)) v += pa.amount
  })
  return Math.max(0, v)
}

export function reqMet(state: GameState, p: PlayerState, card: CardDef): boolean {
  const r = card.req
  if (!r) return true
  const keys = Object.keys(r.stats) as Stat[]
  if (keys.length === 0) return true
  if (r.mode === 'any') return keys.some(s => effStat(state, p, s) >= effectiveReq(state, p, card, s))
  return keys.every(s => effStat(state, p, s) >= effectiveReq(state, p, card, s))
}

/** Loadout / champion restrictions of a card (usableWith any-of, needs all-of). */
export function loadoutOk(state: GameState, p: PlayerState, card: CardDef): boolean {
  const fx = card.fx
  const lo = loadout(state, p)
  if (fx.needs) for (const t of fx.needs) if (!lo.tags.has(t)) return false
  const uw = fx.usableWith
  if (uw && uw.length) {
    let ok = false
    for (const t of uw) {
      if (t === 'BareHanded') { if (lo.bare) ok = true }
      else if (t === 'MeleeWeapon') { if (lo.melee) ok = true }
      else if (lo.tags.has(t)) ok = true
    }
    if (!ok) return false
  }
  return true
}

export function handsUsed(p: PlayerState): number {
  let n = 0
  for (const c of p.equipped) {
    const e = c.def.fx.equip
    if (e?.slot === 'hand') n += e.hands === 'either' ? (c.grip ?? 1) : (e.hands ?? 1)
  }
  return n
}
export function wearablesUsed(p: PlayerState): number {
  let n = 0
  for (const c of p.equipped) if (c.def.fx.equip?.slot === 'wearable') n++
  return n
}
export function wearableCap(state: GameState, p: PlayerState): number {
  return p.champ.fx.wearableSlots ?? state.rules.defaultWearableSlots
}

export function allStats(state: GameState, p: PlayerState): Record<Stat, number> {
  const r = {} as Record<Stat, number>
  for (const s of STATS) r[s] = effStat(state, p, s)
  return r
}

export function cardCost(state: GameState, card: CardDef, x?: number): number {
  let c = card.cost === 'X' ? (x ?? 0) : card.cost
  if (state.rules.secondaryNumber === 'extraCost' && card.secondary) c += card.secondary
  return c
}

export function consumableInSlots(p: PlayerState): CardInst[] { return p.cons }
