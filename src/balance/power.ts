// Card power calculator.
//
// THE CURVE (from GAME_DESIGN.md §2, fit by the designer's data):
//     attack bonus  ≈  0.2 + 0.75 × RequirementPoints + 0.7 × Cost
// where RequirementPoints = the single stat value for "either" requirements, the SUM for "+" requirements.
//
// Power is measured in "damage-equivalent points per play". Attack cards are valued by their printed bonus
// (high confidence: the curve was fit on exactly these cards). Everything else uses the value table below:
// my reconstruction, tuned so the designer's own families (rings, shields, weapons) land near the curve.
// Treat non-attack numbers as MEDIUM/LOW confidence; they exist so new cards can be priced consistently.
import { CARDS, CHAMPIONS } from '../engine/data'
import type { CardDef, ChampDef, Effect, Passive, Stat } from '../engine/types'

export const CURVE = { base: 0.2, perReq: 0.75, perCost: 0.7 }
export const OUTLIER_THRESHOLD = 0.25

export function reqPoints(card: CardDef): number {
  const r = card.req
  if (!r) return 0
  const v = Object.values(r.stats) as number[]
  if (!v.length) return 0
  return r.mode === 'all' ? v.reduce((a, b) => a + b, 0) : Math.min(...v)
}
export function costValue(card: CardDef, x = 2): number { return card.cost === 'X' ? x : card.cost }
export function budget(card: CardDef): number {
  return CURVE.base + CURVE.perReq * reqPoints(card) + CURVE.perCost * costValue(card)
}

// -------- value table (damage-equivalent points) --------
export const VALUE = {
  heal: 0.5, vitMax: 0.2, selfLoss: -1, blood: 0.8, discard: 1.1, removeEquipped: 1.5, removeArena: 1.1, poison: 2.4, mvtDebuff: 2.5,
  mvtBuff: 2, statPoint: 1, statTurnFactor: 0.5, reduceMelee: 1, reduceAll: 1.5, reach: 1, advantage: 1.5, draw: 2, dodge: 1.5,
  coinHit: 0.5, bloodImmunity: 1.5, quickPlayPremium: 0, perTurnEffect: 3, steal: 2, winRound: 3,
} as const

function effectValue(e: Effect, x = 2): number {
  switch (e.type) {
    case 'damage': return e.amount * (e.target === 'self' ? -1 : 1)
    case 'loseVit': return e.target === 'opp' ? e.amount : 0
    case 'selfDamage': return -e.amount * 0.5
    case 'heal': return e.amount * VALUE.heal
    case 'statMod': {
      const t = (e.duration?.turns ?? 3) + 1
      return (e.target === 'opp' ? Math.abs(e.amount) * 0.5 : e.amount) * VALUE.statTurnFactor * t
    }
    case 'mvtMod': return (e.target === 'opp' ? VALUE.mvtDebuff * Math.abs(e.amount) : VALUE.mvtBuff * e.amount)
    case 'addCounters': return (e.amount === 'X' ? x : e.amount) * VALUE.blood + (e.loseRoundOnTrigger ? 4 : 0)
    case 'removeCounters': return 1
    case 'poison': return VALUE.poison
    case 'curePoison': return 1.5
    case 'discardRandom': return VALUE.discard * e.count
    case 'removeEquipped': return VALUE.removeEquipped
    case 'stealEquipped': return VALUE.steal
    case 'removeArena': return VALUE.removeArena
    case 'disengage': return 1
    case 'drawExtra': case 'drawCards': return VALUE.draw * e.count
    case 'coinFlips': return e.count * e.damagePerHit * VALUE.coinHit
    case 'winRoundIf': return VALUE.winRound
    case 'nextAttackFromRear': return 0.5
    case 'revealRandomCard': return 0.5
    default: return 0
  }
}
function passiveValue(p: Passive, turns = 3): number {
  switch (p.type) {
    case 'statMod': return p.amount * VALUE.statPoint * ((p.who === 'all') ? 0.5 : 1) * (turns > 3 ? 1 : 1)
    case 'vitMax': return p.amount * VALUE.vitMax
    case 'attackBonus': return p.amount * (p.appliesTo === 'all' ? 1 : 0.8)
    case 'weaponBonus': return Math.max(p.oneHand, p.twoHand)
    case 'reduceMelee': return p.amount * VALUE.reduceMelee
    case 'reduceAll': return (typeof p.amount === 'number' ? p.amount : 1) * VALUE.reduceAll
    case 'ignoreMeleeOncePerTurn': return 3
    case 'bloodOnAttack': return p.amount * VALUE.blood * (p.appliesTo === 'punch' ? 0.7 : 1)
    case 'poisonOnAttack': return 2
    case 'blockBloodLoss': return VALUE.bloodImmunity
    case 'advantage': return VALUE.advantage
    case 'reach': return VALUE.reach
    case 'cybernetic': return 0
    case 'requirementMod': return 1.2
    case 'mvtMod': return p.who === 'all' ? 0 : VALUE.mvtBuff * p.amount * (p.condition ? 0.5 : 1)
    case 'drawExtra': return VALUE.draw * p.amount
    case 'halveDamage': return 3
    case 'negateDmgType': return 0.5
    case 'ignoreAllDamage': return 3
    case 'lifestealOnOppLoss': return 2
    case 'immune': return 1.5
    case 'dodgePerOppTurn': return VALUE.dodge * p.amount * 2
    case 'bloodThresholdMod': return 0
    case 'poisonTick': return 1.5
  }
}

export interface PowerResult {
  id: string; name: string; section: string; cost: string; req: string
  power: number; budget: number; deviation: number; flagged: boolean; confidence: 'high' | 'medium' | 'low'
  kind: string; notes: string[]
  /** curve outlier (|deviation| > threshold) */
  curveFlag: boolean
  /** another attack card is at least 25% stronger at the same-or-lower cost AND requirement */
  dominatedBy?: string
}

/** Expected value of an attack's bonus (excluding the stat modifier that every attack gets equally). */
function attackValue(card: CardDef, notes: string[]): number {
  const a = card.fx.attack!
  let v = a.dmg
  if (a.d6x) { v = 2.5 * Math.max(1, reqPoints(card)); notes.push('D6×stat valued as 3.5×S − S (S = requirement)') }
  if (a.bonusIfOppPoisoned) { v += a.bonusIfOppPoisoned * 0.5; notes.push(`+${a.bonusIfOppPoisoned} vs poisoned worth half`) }
  if (a.bonusIfWeapon) { v += a.bonusIfWeapon.amount * 0.5; notes.push(`conditional +${a.bonusIfWeapon.amount} worth half`) }
  for (const e of a.onHit ?? []) { const ev = effectValue(e); v += ev; notes.push(`on-hit ${e.type} ≈ ${ev.toFixed(1)}`) }
  if (card.id === 'mvnt/Strike') notes.push('stat-only attack')
  return v
}

export function cardPower(card: CardDef): PowerResult {
  const notes: string[] = []
  const fx = card.fx
  let power = 0, confidence: PowerResult['confidence'] = 'low', kind = 'utility'
  if (fx.unplayable) { return { id: card.id, name: card.name, section: card.section, cost: String(card.cost), req: card.data.requirementRaw, power: 0, budget: 0, deviation: 0, flagged: false, curveFlag: false, confidence: 'low', kind: 'template', notes: ['template row'] } }
  if (fx.attack) { power = attackValue(card, notes); confidence = 'high'; kind = 'attack' }
  else if (fx.reaction) {
    kind = 'reaction'
    const o = [...fx.reaction.outcomes, ...(fx.reaction.otherwise ?? [])].map(x => x.type)
    const flat = [...fx.reaction.outcomes].find(x => x.type === 'reduceFlat') as { amount: number } | undefined
    power = flat ? flat.amount : o.includes('reflectDamage') ? 7 : o.includes('ignoreDamage') ? 5 : o.includes('reduceD6') ? 3.5 : o.includes('zeroAttackerMpAfterHit') ? 4 : 3
    if (o.includes('endAttackerTurn')) power += 1.5
    if (fx.reaction.onlyIfMatch) power *= 0.7
    if (fx.quickPlay) power *= 1
    notes.push('reaction valued as damage prevented in a typical hit (~5)')
    confidence = 'low'
  } else {
    for (const e of fx.onPlay ?? []) power += effectValue(e)
    for (const p of fx.passive ?? []) {
      // hand-slot equipment: weapon bonuses count once
      power += passiveValue(p, fx.duration?.turns)
    }
    for (const t of fx.triggers ?? []) for (const e of t.effects) power += effectValue(e) * VALUE.perTurnEffect * (t.on === 'anyTurnEnd' ? 0.3 : 1) * 0.5
    if (fx.debt) power += 4
    if (fx.duration && fx.residency === 'cons') notes.push(`lasts ${fx.duration.turns} turn(s)`)
    if (fx.residency === 'equipped') { kind = 'equipment'; confidence = 'medium' }
    else if (fx.residency === 'arena') kind = 'arena'
    else if (fx.residency === 'boon') kind = 'boon'
    else if (fx.residency === 'cons') kind = 'consumable'
    if (fx.equip?.onEquip) for (const e of fx.equip.onEquip) power += effectValue(e)
    if (fx.residency === 'equipped' && fx.equip?.slot === 'hand' && (fx.passive ?? []).some(p => p.type === 'weaponBonus')) confidence = 'high'
  }
  const b = budget(card)
  const dev = b > 0 ? power / b - 1 : 0
  return {
    id: card.id, name: card.name, section: card.section, cost: String(card.cost), req: card.data.requirementRaw,
    power: round(power), budget: round(b), deviation: round(dev), flagged: Math.abs(dev) > OUTLIER_THRESHOLD, curveFlag: Math.abs(dev) > OUTLIER_THRESHOLD, confidence, kind, notes,
  }
}
const round = (n: number) => Math.round(n * 100) / 100

/** Least-squares fit of the damage curve on the designer's pure-damage cards (for transparency). */
export function fitCurve(cards: CardDef[]): { base: number; perReq: number; perCost: number; n: number } {
  const rows = cards.filter(c => c.fx.attack && !c.fx.attack.d6x && !(c.fx.attack.onHit?.length) && typeof c.cost === 'number' && !c.isNew && !['mvnt/Strike'].includes(c.id) && c.section === 'mvnt')
  // normal equations for y = a + b*R + c*C
  const n = rows.length
  let sR = 0, sC = 0, sY = 0, sRR = 0, sCC = 0, sRC = 0, sRY = 0, sCY = 0
  for (const r of rows) { const R = reqPoints(r), C = costValue(r), Y = r.fx.attack!.dmg; sR += R; sC += C; sY += Y; sRR += R * R; sCC += C * C; sRC += R * C; sRY += R * Y; sCY += C * Y }
  const A = [[n, sR, sC], [sR, sRR, sRC], [sC, sRC, sCC]], B = [sY, sRY, sCY]
  const sol = solve3(A, B)
  return { base: sol[0], perReq: sol[1], perCost: sol[2], n }
}
function solve3(A: number[][], B: number[]): number[] {
  const M = A.map((r, i) => [...r, B[i]])
  for (let i = 0; i < 3; i++) {
    let p = i; for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r
    ;[M[i], M[p]] = [M[p], M[i]]
    for (let r = 0; r < 3; r++) if (r !== i) { const f = M[r][i] / M[i][i]; for (let c = i; c < 4; c++) M[r][c] -= f * M[i][c] }
  }
  return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]]
}

export function allCardPowers(cards: CardDef[] = Object.values(CARDS)): PowerResult[] {
  const res = cards.map(cardPower)
  // dominance check among plain attack cards
  const atk = res.filter(r => r.kind === 'attack' && !CARDS[r.id].fx.attack!.d6x)
  for (const a of atk) {
    const A = CARDS[a.id]
    for (const b of atk) {
      if (a === b) continue
      const B = CARDS[b.id]
      if (A.section !== B.section) continue
      if (JSON.stringify(A.fx.usableWith ?? []) !== JSON.stringify(B.fx.usableWith ?? [])) continue
      if (JSON.stringify(A.fx.needs ?? []) !== JSON.stringify(B.fx.needs ?? [])) continue
      if (costValue(B) <= costValue(A) && reqPoints(B) <= reqPoints(A) && b.power >= a.power * 1.25 && b.power - a.power >= 1) { a.dominatedBy = B.name; a.flagged = true; break }
    }
  }
  return res
}

// ---------------- champions ----------------
export interface ChampBudget {
  name: string; tier: number; scale: string; stats: number; expectedStats: number; vit: number; expectedVit: number; mvt: number
  statDelta: number; vitDelta: number; ok: boolean; notes: string[]
}
/** stat points ≈ 2×tier, VIT ≈ 20×tier + 20×(3 − MVT). Tolerance: ±1 stat point, ±10 VIT. */
export function championBudget(c: ChampDef): ChampBudget {
  const s = c.data.stats
  const stats = s.STR + s.DEX + s.MND + s.SPR + s.CHR
  const tier = c.tier
  const expectedStats = 2 * tier
  const mvt = c.data.movement
  const expectedVit = 20 * tier + 20 * (3 - mvt)
  const notes: string[] = []
  if (c.scale === 'v2') notes.push('v2 (level-1) scale: not comparable with the legacy curve')
  const statDelta = stats - expectedStats, vitDelta = s.VIT - expectedVit
  const ok = c.scale === 'v2' ? true : Math.abs(statDelta) <= 1 && Math.abs(vitDelta) <= 10
  if (c.scale !== 'v2' && (statDelta !== 0 || vitDelta !== 0)) notes.push(`stats ${statDelta >= 0 ? '+' : ''}${statDelta}, VIT ${vitDelta >= 0 ? '+' : ''}${vitDelta} vs budget`)
  return { name: c.id, tier, scale: c.scale, stats, expectedStats, vit: s.VIT, expectedVit, mvt, statDelta, vitDelta, ok, notes }
}
export function allChampionBudgets(): ChampBudget[] { return Object.values(CHAMPIONS).map(championBudget) }
export type { Stat }
