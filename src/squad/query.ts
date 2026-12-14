// Read-only helpers for the UI and the AI: run a question against a temporary engine view.
import type { GameState } from '../engine'
import { maxVit, mvtFor } from '../engine/derive'
import { reactReason } from '../engine/game'
import { buildAttack } from '../engine/effects'
import { aliveUnits, frontRow, isLongRange, needsEnemy, type Side, type SquadState, type Unit } from './squad'
import { __withView, __dummy } from './squad'

export const viewFor = __withView
export const dummyEnemyOf = __dummy

export const unitMaxVit = (sq: SquadState, u: Unit): number => __withView(sq, u, __dummy(sq, sq.sides[u.side]), v => maxVit(v, u))
export const unitMvt = (sq: SquadState, u: Unit): number => __withView(sq, u, __dummy(sq, sq.sides[u.side]), v => mvtFor(v, u))
/** Effective stats shown on a champion token (with equipment / buffs). */
export function unitStats(sq: SquadState, u: Unit): Record<string, number> {
  return __withView(sq, u, __dummy(sq, sq.sides[u.side]), v => {
    const out: Record<string, number> = {}
    for (const s of ['STR', 'DEX', 'MND', 'SPR', 'CHR'] as const) out[s] = effStatOf(v, u, s)
    return out
  })
}
import { effStat } from '../engine/derive'
const effStatOf = (v: GameState, u: Unit, s: 'STR' | 'DEX' | 'MND' | 'SPR' | 'CHR') => effStat(v, u, s)

/** Preview of an attack: damage, whether it is long-range. */
export function attackPreview(sq: SquadState, A: Unit, B: Unit, uid: string, x?: number) {
  const inst = sq.sides[A.side].hand.find(c => c.uid === uid)
  if (!inst?.def.fx.attack) return null
  return __withView(sq, A, B, v => { const pa = buildAttack(v, 0, inst.def, x, true); return { raw: pa.raw, breakdown: pa.breakdown, long: isLongRange(pa), reach: pa.reach } })
}

/** What each champion can do with a hand card: map actorSlot → legal target slots (or [null] for no target). */
export function cardOptions(sq: SquadState, uid: string, check: (actor: number, target: number | null) => string | null): { actor: number; targets: (number | null)[] }[] {
  const side: Side = sq.sides[sq.active], foe: Side = sq.sides[sq.active === 0 ? 1 : 0]
  const inst = side.hand.find(c => c.uid === uid); if (!inst) return []
  const need = needsEnemy(inst.def)
  const out: { actor: number; targets: (number | null)[] }[] = []
  for (const A of aliveUnits(side)) {
    const ts = need ? aliveUnits(foe).map(u => u.slot).filter(t => check(A.slot, t) === null) : (check(A.slot, null) === null ? [null] : [])
    if (ts.length) out.push({ actor: A.slot, targets: ts })
  }
  return out
}

export function reactableUids(sq: SquadState): string[] {
  if (!sq.cur) return []
  const v = sq.cur.view
  return v.players[1].hand.filter(c => reactReason(v, v.players[1], c.def) === null).map(c => c.uid)
}
export { frontRow }
