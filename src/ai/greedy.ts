// Simple greedy AI: scores each legal action with a heuristic value and plays the best value-per-Movement one.
import {
  eachPassive, effStat, getLegalActions, getCard, loadout, maxVit, other,
  type Action, type CardDef, type Effect, type GameState, type PlayerState, type RNG, type Stat,
} from '../engine'
import { buildAttack, weaponBonus } from '../engine/effects'
import type { AI } from './random'

function effectValue(state: GameState, me: PlayerState, e: Effect, x?: number): number {
  const opp = state.players[other(me.idx)]
  switch (e.type) {
    case 'damage': return e.amount * (e.target === 'self' ? -1 : (e.target === 'allEngagedOpp' && opp.disengaged ? 0 : 1))
    case 'loseVit': return e.target === 'opp' ? e.amount : -e.amount * 0.5
    case 'selfDamage': return -e.amount
    case 'heal': return Math.min(e.amount, maxVit(state, me) - me.vit) * 0.8
    case 'statMod': return (e.target === 'opp' ? -e.amount : e.amount) * 1.2
    case 'mvtMod': return (e.target === 'opp' ? -e.amount : e.amount) * 2
    case 'addCounters': { const n = e.amount === 'X' ? (x ?? 0) : e.amount; return n * 1.6 + (e.loseRoundOnTrigger && opp.blood + n >= state.rules.bloodThreshold ? 60 : 0) }
    case 'removeCounters': return Math.min(me.blood, e.amount === 'all' ? 99 : e.amount) * 1.5
    case 'poison': return opp.poisoned ? 0 : 5
    case 'curePoison': return me.poisoned ? 4 : 0
    case 'discardRandom': return opp.hand.length ? 1.5 * e.count : 0
    case 'removeEquipped': return opp.equipped.length + opp.perpetuals.length ? 3.5 : 0
    case 'stealEquipped': return opp.equipped.length ? 4.5 : 0
    case 'removeArena': return opp.arena ? 2 : 0
    case 'disengage': return 0.4
    case 'drawExtra': case 'drawCards': return 2 * e.count
    case 'nextAttackFromRear': return 0.2
    case 'coinFlips': return e.count * e.damagePerHit * 0.5
    case 'winRoundIf': return opp.vit < 25 ? 20 : 0
    case 'revealRandomCard': return 0.2
    default: return 0
  }
}

function passiveValue(state: GameState, me: PlayerState, def: CardDef): number {
  const opp = state.players[other(me.idx)]
  let v = 0
  for (const pa of def.fx.passive ?? []) {
    switch (pa.type) {
      case 'statMod': {
        const s = pa.stat as Stat
        const useful = me.hand.some(c => c.def.req && s in c.def.req.stats) || me.champ.data.stats[s] > 0
        v += pa.amount * (useful ? 2.2 : 0.6) * (pa.who === 'all' ? 0.4 : 1)
        break
      }
      case 'vitMax': v += pa.amount * 0.35; break
      case 'attackBonus': v += pa.amount * 3; break
      case 'weaponBonus': { const cur = weaponBonus(state, me).bonus; v += Math.max(0, Math.max(pa.oneHand, pa.twoHand) - cur) * 3.2; break }
      case 'reduceMelee': v += pa.amount * (opp.champ.fx.noMelee ? 0.5 : 1.8); break
      case 'reduceAll': v += (typeof pa.amount === 'number' ? pa.amount : 1) * 2; break
      case 'ignoreMeleeOncePerTurn': v += 4; break
      case 'bloodOnAttack': v += pa.amount * 2.2; break
      case 'poisonOnAttack': v += 4; break
      case 'blockBloodLoss': v += opp.champ.fx.tags.length >= 0 ? 1.5 : 0; break
      case 'advantage': v += 2; break
      case 'reach': v += 1; break
      case 'cybernetic': v += 0.5; break
      case 'requirementMod': v += me.hand.some(c => c.def.req && pa.stat in c.def.req.stats) ? 3 : 0.5; break
      case 'mvtMod': {
        if (pa.who === 'all') {
          const hits = (p: PlayerState) => !pa.condition || ('statBelow' in pa.condition ? effStat(state, p, pa.condition.statBelow.stat) < pa.condition.statBelow.value : true)
          v += (hits(opp) ? -pa.amount : 0) * 2.2 - (hits(me) ? -pa.amount : 0) * 2.2
        } else v += pa.amount * 2.2
        break
      }
      case 'drawExtra': v += 4; break
      case 'halveDamage': v += 3; break
      case 'ignoreAllDamage': v += 1.5; break
      case 'lifestealOnOppLoss': v += 2; break
      case 'dodgePerOppTurn': v += 3.5; break
      default: break
    }
  }
  for (const t of def.fx.triggers ?? []) for (const e of t.effects) v += effectValue(state, me, e) * 2.5
  return v
}

/** Heuristic value of playing a card from hand right now. */
export function cardValue(state: GameState, me: PlayerState, def: CardDef, x?: number): number {
  const fx = def.fx
  const opp = state.players[other(me.idx)]
  let v = 0
  if (fx.attack) {
    const pend = buildAttack(state, me.idx, def, x, true)
    let dmg = pend.raw
    // anticipate the defender's likely mitigation
    eachPassive(state, opp.idx, pa => { if (pa.type === 'reduceMelee' && pend.melee) dmg -= pa.amount })
    if (opp.disengaged && !pend.reach) dmg = 0
    v += Math.max(0, dmg)
    for (const e of [...pend.onHit, ...pend.extraOnHit]) v += effectValue(state, me, e, x) * (dmg > 0 ? 1 : 0)
  }
  for (const e of fx.onPlay ?? []) v += effectValue(state, me, e, x)
  v += passiveValue(state, me, def)
  if (fx.equip) v += 0.2
  if (fx.perpetual && fx.debt) v += 3
  if (fx.reaction && !fx.attack) v -= 100   // do not waste reactions in the main phase (set mode handled below)
  if (def.fx.reaction && state.rules.prepMode === 'setFaceDown') v += 2 + 100
  return v
}

function reactionValue(state: GameState, me: PlayerState, def: CardDef): number {
  const pend = state.pending!
  const rx = def.fx.reaction!
  const match = rx.filter ? (rx.filter.tag ? pend.tags.includes(rx.filter.tag) : true) : true
  const outs = (match ? rx.outcomes : rx.otherwise) ?? []
  const A = state.players[pend.attacker]
  let dmg = Math.max(0, pend.raw - pend.reduce)
  let v = 0
  for (const o of outs) {
    if (o.type === 'ignoreDamage') v += dmg
    else if (o.type === 'reflectDamage') v += dmg * 2
    else if (o.type === 'reduceD6') v += Math.min(dmg, 3.5)
    else if (o.type === 'zeroAttackerMpAfterHit') v += A.mp * 1.5
    else if (o.type === 'endAttackerTurn') v += A.mp * 1.5
  }
  return v - cardPrice(def) - 1
}
function cardPrice(def: CardDef): number { return (typeof def.cost === 'number' ? def.cost : 1) * 0.6 }

export const greedyAI: AI = (state: GameState, rng: RNG): Action => {
  const acts = getLegalActions(state)
  const me = state.players[state.toAct]
  if (state.phase === 'discard') {
    let worst = acts[0], wv = Infinity
    for (const a of acts) {
      if (a.type !== 'discard') continue
      const c = me.hand.find(h => h.uid === a.uid)!
      const v = c.def.fx.unplayable ? -99 : Math.max(-50, cardValue(state, me, c.def, 1)) + (typeof c.def.cost === 'number' ? 0.1 * c.def.cost : 0)
      if (v < wv) { wv = v; worst = a }
    }
    return worst
  }
  if (state.phase === 'respond') {
    let best: Action = { type: 'pass' }, bv = 0.5
    for (const a of acts) {
      if (a.type === 'react') { const c = me.hand.find(h => h.uid === a.uid)!; const v = reactionValue(state, me, c.def); if (v > bv) { bv = v; best = a } }
      else if (a.type === 'reactSet') { const c = me.setPrep.find(h => h.uid === a.uid)!; const v = reactionValue(state, me, c.def) + 1; if (v > bv) { bv = v; best = a } }
    }
    return best
  }
  let best: Action = { type: 'endTurn' }, bv = 0.3
  for (const a of acts) {
    let v = -Infinity, cost = 1
    if (a.type === 'play') {
      const c = me.hand.find(h => h.uid === a.uid)!
      v = cardValue(state, me, c.def, a.x)
      cost = typeof c.def.cost === 'number' ? c.def.cost : (a.x ?? 1)
      if (a.grip === 2 && c.def.fx.equip) v += 0.3
      v = v / (cost + 0.6) + v * 0.15      // value per Movement, but still prefer big plays
    } else if (a.type === 'specialty') v = 3
    else if (a.type === 'cashIn') { const c = me.perpetuals.find(h => h.uid === a.uid)!; v = (c.counter ?? 0) >= 10 || state.players[other(me.idx)].vit <= (c.counter ?? 0) ? 5 : -1 }
    if (v > bv) { bv = v; best = a }
  }
  void rng; void loadout; void effStat; void getCard
  return best
}
