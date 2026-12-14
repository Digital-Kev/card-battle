import type { RNG } from '../engine'
import { maxVit } from '../engine/derive'
import { buildAttack } from '../engine/effects'
import { cardValue, greedyAI } from '../ai/greedy'
import { aliveUnits, discard, endTurn, needsEnemy, play, playCheck, playVariants, respond, type SquadState, type Unit } from './squad'
import { dummyEnemyOf, viewFor } from './query'

/** Who has to act right now (null when the game is over). */
export function toAct(sq: SquadState): 0 | 1 | null {
  if (sq.phase === 'over') return null
  return sq.phase === 'respond' ? (sq.active === 0 ? 1 : 0) : sq.active
}

interface Cand { uid: string; actor: number; target: number | null; ex: { x?: number; grip?: 1 | 2 }; score: number }

/** One greedy decision for whoever must act. Returns false if nothing was done. */
export function squadAI(sq: SquadState, rng: RNG): boolean {
  const who = toAct(sq)
  if (who === null) return false
  if (sq.phase === 'respond') {
    const v = sq.cur!.view
    const a = greedyAI(v, rng)
    return respond(sq, a).ok
  }
  const side = sq.sides[sq.active], foe = sq.sides[sq.active === 0 ? 1 : 0]
  if (sq.phase === 'discard') {
    let worst = side.hand[0], wv = Infinity
    const u = aliveUnits(side)[0]
    for (const c of side.hand) {
      const val = viewFor(sq, u, dummyEnemyOf(sq, side), v => (c.def.fx.unplayable ? -99 : Math.max(-50, cardValue(v, u, c.def, 1))))
      if (val < wv) { wv = val; worst = c }
    }
    return discard(sq, worst.uid).ok
  }
  // main phase: score every (card, actor, target, variant)
  const cands: Cand[] = []
  const seen = new Set<string>()
  for (const inst of side.hand) {
    const def = inst.def
    if (seen.has(def.id)) continue; seen.add(def.id)
    if (def.fx.reaction && !def.fx.attack) continue     // reactions are for the defence window
    const need = needsEnemy(def)
    const targets: (number | null)[] = need ? aliveUnits(foe).map(u => u.slot) : [null]
    for (const A of aliveUnits(side)) for (const t of targets) {
      for (const ex of playVariants(sq, inst.uid, A.slot, t)) {
        const B: Unit = t !== null ? foe.units[t] : dummyEnemyOf(sq, side)
        const score = viewFor(sq, A, B, v => {
          let val = cardValue(v, A, def, ex.x)
          const cost = typeof def.cost === 'number' ? def.cost : (ex.x ?? 1)
          if (def.fx.attack && t !== null) {
            const dmg = buildAttack(v, 0, def, ex.x, true).raw
            const mv = maxVit(v, B)
            if (dmg >= B.vit) val += 8 + B.champ.tier * 1.5            // finishing blow
            else val += (1 - B.vit / mv) * 2.5 + dmg * 0.05            // focus the wounded
          }
          if (def.fx.equip) val += 0.05 * (A.stats.STR + A.stats.DEX + A.stats.MND + A.stats.SPR + A.stats.CHR) + (A.slot < 2 ? 0.1 : 0)
          if (def.fx.equip?.hands === 'either' && ex.grip === 2) val += 0.3
          return val / (cost + 0.6) + val * 0.15 + rng.next() * 0.01
        })
        cands.push({ uid: inst.uid, actor: A.slot, target: t, ex, score })
      }
    }
  }
  cands.sort((a, b) => b.score - a.score)
  const best = cands[0]
  if (!best || best.score < 0.3) return endTurn(sq).ok
  const r = play(sq, best.uid, best.actor, best.target, best.ex)
  if (!r.ok) return endTurn(sq).ok
  void playCheck
  return true
}
