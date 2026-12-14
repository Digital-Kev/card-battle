// Structural validation of data/*.effects.json against the effect schema. Returns a list of problems.
import { ALL_TAGS, STATS } from './types'

const EFFECT_TYPES: Record<string, string[]> = {
  damage: ['amount'], loseVit: ['amount'], heal: ['amount'], statMod: ['stat', 'amount'], mvtMod: ['amount'],
  addCounters: ['counter', 'amount'], removeCounters: ['counter', 'amount'], poison: [], curePoison: [], discardRandom: ['count'],
  removeEquipped: [], stealEquipped: [], removeArena: [], disengage: [], drawExtra: ['count'], drawCards: ['count'],
  requirementMod: ['stat', 'amount'], nextAttackFromRear: [], selfDamage: ['amount'], coinFlips: ['count', 'damagePerHit'],
  rollD6Multiply: ['stat'], winRoundIf: ['oppVitBelow'], revealRandomCard: [], createToken: ['token'], bankPrevented: [],
  ignoreDamage: [], reduceDamage: ['amount'], endOpponentTurn: [], cleanse: [],
}
const PASSIVE_TYPES = ['statMod', 'vitMax', 'attackBonus', 'weaponBonus', 'reduceMelee', 'reduceAll', 'ignoreMeleeOncePerTurn', 'bloodOnAttack', 'poisonOnAttack', 'blockBloodLoss', 'bloodThresholdMod', 'advantage', 'reach', 'cybernetic', 'requirementMod', 'mvtMod', 'drawExtra', 'halveDamage', 'negateDmgType', 'ignoreAllDamage', 'lifestealOnOppLoss', 'immune', 'dodgePerOppTurn', 'poisonTick']
const OUTCOMES = ['ignoreDamage', 'reflectDamage', 'reduceD6', 'reduceFlat', 'endAttackerTurn', 'zeroAttackerMpAfterHit']
const RESIDENCY = ['discard', 'perpetual', 'equipped', 'cons', 'arena', 'boon']
const CARD_KEYS = ['tags', 'usableWith', 'needs', 'quickPlay', 'perpetual', 'residency', 'unplayable', 'attack', 'onPlay', 'equip', 'passive', 'triggers', 'reaction', 'duration', 'onExpire', 'becomesEquipment', 'debt', 'note']

export function validateEffect(e: any, where: string, out: string[]): void {
  if (!e || typeof e !== 'object') { out.push(`${where}: effect is not an object`); return }
  const req = EFFECT_TYPES[e.type]
  if (!req) { out.push(`${where}: unknown effect type "${e.type}"`); return }
  for (const k of req) if (e[k] === undefined) out.push(`${where}: effect ${e.type} missing "${k}"`)
  if (e.stat !== undefined && ![...STATS, 'VIT'].includes(e.stat)) out.push(`${where}: bad stat ${e.stat}`)
}
function validateTags(tags: any, where: string, out: string[]): void {
  if (!Array.isArray(tags)) { out.push(`${where}: tags must be an array`); return }
  for (const t of tags) if (!ALL_TAGS.includes(t)) out.push(`${where}: unknown tag "${t}"`)
}
export function validateCardEffects(id: string, fx: any): string[] {
  const out: string[] = []
  if (!fx || typeof fx !== 'object') return [`${id}: no effects mapping`]
  for (const k of Object.keys(fx)) if (!CARD_KEYS.includes(k)) out.push(`${id}: unknown key "${k}"`)
  validateTags(fx.tags, id, out)
  if (fx.usableWith) validateTags(fx.usableWith, id + '.usableWith', out)
  if (fx.needs) validateTags(fx.needs, id + '.needs', out)
  if (fx.residency && !RESIDENCY.includes(fx.residency)) out.push(`${id}: bad residency`)
  if (fx.attack) {
    if (typeof fx.attack.dmg !== 'number') out.push(`${id}: attack.dmg must be a number`)
    for (const e of fx.attack.onHit ?? []) validateEffect(e, id + '.attack.onHit', out)
  }
  for (const e of fx.onPlay ?? []) validateEffect(e, id + '.onPlay', out)
  for (const e of fx.onExpire ?? []) validateEffect(e, id + '.onExpire', out)
  for (const t of fx.triggers ?? []) for (const e of t.effects ?? []) validateEffect(e, id + '.triggers', out)
  for (const p of fx.passive ?? []) if (!PASSIVE_TYPES.includes(p.type)) out.push(`${id}: unknown passive "${p.type}"`)
  if (fx.reaction) for (const o of [...(fx.reaction.outcomes ?? []), ...(fx.reaction.otherwise ?? [])]) if (!OUTCOMES.includes(o.type)) out.push(`${id}: bad reaction outcome ${o.type}`)
  if (fx.equip && !['hand', 'wearable'].includes(fx.equip.slot)) out.push(`${id}: bad equip slot`)
  if (fx.residency === 'equipped' && !fx.equip) out.push(`${id}: equipped card without equip spec`)
  return out
}

/** Numbers printed as "+N Dmg" / "Dmg +N" / "N Dmg" in the text must appear somewhere in the structured effect. */
export function crossCheckDamageText(id: string, text: string, fx: unknown): string[] {
  const nums = new Set<number>()
  const re = /(?:\+|-)?(\d+)\s*(?:dmg|damage)|dmg\s*\+?(\d+)|(?:dmg|damage)\s*[+-]?(\d+)/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) nums.add(Number(m[1] ?? m[2] ?? m[3]))
  const fxNums = new Set<number>((JSON.stringify(fx).match(/-?\d+/g) ?? []).map(n => Math.abs(Number(n))))
  const out: string[] = []
  for (const n of nums) if (!fxNums.has(n)) out.push(`${id}: text mentions ${n} damage but the effect encodes no ${n}`)
  return out
}
