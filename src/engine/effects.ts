// Effect resolution: damage, healing, status, removal, attacks.
import { KATANA } from './data'
import { rollD6 } from './rng'
import {
  bloodThreshold, champTags, effStat, eachPassive, handsUsed, hasAdvantage, immuneTo, loadout, maxVit, other,
  wearablesUsed, wearableCap,
} from './derive'
import { detach, drawOne, findInst, newInst, note, syncVit } from './state'
import type {
  AttackSpec, CardDef, CardInst, DmgType, Effect, GameState, PendingAttack, PlayerIndex, PlayerState, ReactionOutcome, Stat, Tag, Who,
} from './types'
import { STATS } from './types'

export interface Ctx { x?: number; targetUid?: string; card?: CardDef; hit?: boolean; src?: CardInst }

export function targetsOf(state: GameState, owner: PlayerIndex, who: Who | undefined, dflt: Who): PlayerIndex[] {
  const w = who ?? dflt
  switch (w) {
    case 'self': return [owner]
    case 'opp': return [other(owner)]
    case 'both': return [0, 1]
    case 'active': return [state.active]
    case 'allEngagedOpp': { const o = state.players[other(owner)]; return o.disengaged ? [] : [o.idx] }
    case 'cybernetic': return ([0, 1] as PlayerIndex[]).filter(i => loadout(state, state.players[i]).cyber)
  }
}

// ---------------------------------------------------------------------------------------------
// Damage and VIT
// ---------------------------------------------------------------------------------------------
function lifesteal(state: GameState, victim: PlayerState, lost: number): void {
  if (lost <= 0) return
  const o = state.players[other(victim.idx)]
  let has = false
  eachPassive(state, o.idx, pa => { if (pa.type === 'lifestealOnOppLoss') has = true })
  if (has) heal(state, o, lost, false)
}

/** Raw VIT loss (poison, blood loss, self cost, "-5 VIT" effects). Not affected by damage prevention. */
export function loseVit(state: GameState, t: PlayerState, amount: number, why = ''): number {
  const a = Math.min(Math.max(0, Math.floor(amount)), t.vit)
  if (a <= 0) return 0
  t.vit -= a
  note(state, t.idx, 'damage', () => `${t.name} loses ${a} VIT${why ? ' (' + why + ')' : ''} → ${t.vit}`)
  lifesteal(state, t, a)
  return a
}

/** Damage after the defender's global modifiers (Pain Pills, halving, type negation). */
export function dealDamage(state: GameState, t: PlayerState, amount: number, dmgType: DmgType = 'Physical', why = ''): number {
  let a = Math.max(0, Math.floor(amount))
  if (a <= 0) return 0
  let ignoreAll = false, halve = false, negate = false
  eachPassive(state, t.idx, pa => {
    if (pa.type === 'ignoreAllDamage') ignoreAll = true
    else if (pa.type === 'halveDamage') halve = true
    else if (pa.type === 'negateDmgType' && pa.dmgType === dmgType) negate = true
  })
  if (negate) { note(state, t.idx, 'damage', () => `${t.name} is immune to ${dmgType} damage`); return 0 }
  if (halve) a = state.rules.halveRounding === 'floor' ? Math.floor(a / 2) : Math.ceil(a / 2)
  if (ignoreAll) {
    t.painBank += a
    note(state, t.idx, 'damage', () => `${t.name} ignores ${a} damage (banked ${t.painBank})`)
    return 0
  }
  return loseVit(state, t, a, why || `${a} damage`)
}

export function heal(state: GameState, t: PlayerState, amount: number, overMax: boolean): number {
  const cap = overMax ? Infinity : maxVit(state, t)
  const a = Math.max(0, Math.min(Math.floor(amount), cap - t.vit))
  if (a > 0) { t.vit += a; note(state, t.idx, 'status', () => `${t.name} heals ${a} VIT → ${t.vit}`) }
  return a
}

export function addBlood(state: GameState, t: PlayerState, n: number, loseRoundOnTrigger = false): void {
  if (n <= 0) return
  if (immuneTo(state, t, 'blood')) { note(state, t.idx, 'status', () => `${t.name} is protected from Blood Loss`); return }
  t.blood += n
  note(state, t.idx, 'status', () => `${t.name} gains ${n} Blood Loss counter(s) (${t.blood}/${bloodThreshold(state, t)})`)
  if (t.blood >= bloodThreshold(state, t)) {
    if (loseRoundOnTrigger) {
      note(state, t.idx, 'damage', () => `${t.name} bleeds out and loses the round!`)
      state.roundEnd ??= { winner: other(t.idx), reason: 'bloodLoss' }
      t.blood = 0
      return
    }
    const loss = Math.floor(t.vit / 2)
    t.blood = 0
    note(state, t.idx, 'damage', () => `Blood Loss triggers on ${t.name}: loses half current VIT (${loss})`)
    loseVit(state, t, loss, 'Blood Loss')
  }
}

// ---------------------------------------------------------------------------------------------
// Zone helpers with removal side-effects
// ---------------------------------------------------------------------------------------------
/** Send an in-play card to the discard pile, firing removal triggers (Heavy Debt, VIT mods). */
export function removeFromPlay(state: GameState, owner: PlayerState, uid: string): CardInst | null {
  const oldMax = maxVit(state, owner)
  const inst = detach(owner, uid)
  if (!inst) return null
  if (inst.token) { syncVit(state, owner, oldMax); return inst }   // tokens vanish
  if (inst.def.fx.debt && (inst.counter ?? 0) > 0) {
    const tot = inst.counter ?? 0
    note(state, owner.idx, 'damage', () => `Heavy Debt is called in: ${tot} damage to ${state.players[other(owner.idx)].name}`)
    dealDamage(state, state.players[other(owner.idx)], tot, 'Physical', 'Heavy Debt')
  }
  inst.counter = undefined; inst.used = undefined; inst.grip = undefined
  owner.discard.push(inst)
  syncVit(state, owner, oldMax)
  return inst
}

function cardValue(c: CardInst): number {
  const fx = c.def.fx
  let v = typeof c.def.cost === 'number' ? c.def.cost : 1
  for (const pa of fx.passive ?? []) if (pa.type === 'weaponBonus') v += pa.twoHand + 1
  if (fx.debt) v += (c.counter ?? 0)
  return v
}

export function chooseRemovalTarget(state: GameState, victim: PlayerState, uid?: string): CardInst | null {
  const cands = [...victim.equipped, ...victim.perpetuals]
  if (uid) { const f = cands.find(c => c.uid === uid); if (f) return f }
  if (cands.length === 0) return null
  let best = cands[0]
  for (const c of cands) if (cardValue(c) > cardValue(best)) best = c
  return best
}

export function canEquipReason(state: GameState, p: PlayerState, def: CardDef, grip?: 1 | 2): string | null {
  const e = def.fx.equip
  if (!e) return null
  if (e.weapon && p.champ.fx.noWeapons) return 'Champion cannot equip weapons'
  if (e.melee && p.champ.fx.noMelee) return 'Champion fights bare handed only'
  if (e.slot === 'wearable') {
    if (wearablesUsed(p) >= wearableCap(state, p)) return 'No free wearable slot'
    return null
  }
  const need = e.hands === 'either' ? (grip ?? 1) : (e.hands ?? 1)
  if (handsUsed(p) + need > state.rules.handSlots) return 'Not enough free hands'
  // bare-handed gloves cannot be worn while holding a melee weapon and vice versa
  if (def.fx.usableWith?.length === 1 && def.fx.usableWith[0] === 'BareHanded' && loadout(state, p).melee) return 'Hands hold a melee weapon'
  if (e.melee && p.equipped.some(c => c.def.fx.tags.includes('BareHanded') && c.def.fx.equip?.slot === 'hand')) return 'Hands are wrapped in fists'
  return null
}

/** Put a card into the equipped zone (cost already handled). */
export function equipCard(state: GameState, p: PlayerState, inst: CardInst, grip?: 1 | 2): void {
  const oldMax = maxVit(state, p)
  if (inst.def.fx.equip?.hands === 'either') inst.grip = grip ?? 1
  p.equipped.push(inst)
  syncVit(state, p, oldMax)
  const oe = inst.def.fx.equip?.onEquip
  if (oe) resolveEffects(state, p.idx, oe, { card: inst.def, src: inst })
}

// ---------------------------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------------------------
export function resolveEffects(state: GameState, owner: PlayerIndex, effs: Effect[] | undefined, ctx: Ctx = {}): void {
  if (!effs) return
  for (const e of effs) applyEffect(state, owner, e, ctx)
}

function addTimed(state: GameState, t: PlayerState, kind: 'stat' | 'mvt', stat: Stat | 'VIT' | undefined, amount: number, turns: number | undefined, src: string): void {
  let left = 9999
  if (turns !== undefined) {
    // effects on the active player: current turn is not counted unless configured; on the other player: counts from their next turn.
    left = t.idx === state.active ? turns + (state.rules.durationIncludesCurrentTurn ? 0 : 1) : turns
    if (left <= 0) left = 1
  }
  t.timed.push({ kind, stat, amount, turnsLeft: left, src })
}

export function applyEffect(state: GameState, owner: PlayerIndex, e: Effect, ctx: Ctx): void {
  const me = state.players[owner]
  switch (e.type) {
    case 'damage':
      for (const i of targetsOf(state, owner, e.target, 'opp')) dealDamage(state, state.players[i], e.amount, e.dmgType ?? 'Physical', ctx.card?.name)
      break
    case 'loseVit':
      for (const i of targetsOf(state, owner, e.target, 'self')) loseVit(state, state.players[i], e.amount, ctx.card?.name)
      break
    case 'selfDamage': loseVit(state, me, e.amount, ctx.card?.name); break
    case 'heal':
      for (const i of targetsOf(state, owner, e.target, 'self')) heal(state, state.players[i], e.amount, !!e.overMax)
      break
    case 'statMod':
      for (const i of targetsOf(state, owner, e.target, 'self')) {
        addTimed(state, state.players[i], 'stat', e.stat, e.amount, e.duration?.turns, ctx.card?.name ?? '')
        note(state, i, 'status', () => `${state.players[i].name} ${e.amount >= 0 ? '+' : ''}${e.amount} ${e.stat}`)
      }
      break
    case 'mvtMod':
      for (const i of targetsOf(state, owner, e.target, 'self')) {
        addTimed(state, state.players[i], 'mvt', undefined, e.amount, e.duration?.turns, ctx.card?.name ?? '')
        note(state, i, 'status', () => `${state.players[i].name} ${e.amount >= 0 ? '+' : ''}${e.amount} Movement next turn`)
      }
      break
    case 'addCounters': {
      const n = e.amount === 'X' ? (ctx.x ?? 0) : e.amount
      for (const i of targetsOf(state, owner, e.target, 'opp')) addBlood(state, state.players[i], n, !!e.loseRoundOnTrigger)
      break
    }
    case 'removeCounters':
      for (const i of targetsOf(state, owner, e.target, 'self')) {
        const t = state.players[i]
        const before = t.blood
        t.blood = e.amount === 'all' ? 0 : Math.max(0, t.blood - e.amount)
        if (t.blood !== before) note(state, i, 'status', () => `${t.name} Blood Loss counters ${before} → ${t.blood}`)
      }
      break
    case 'poison':
      for (const i of targetsOf(state, owner, e.target, 'opp')) {
        const t = state.players[i]
        if (!immuneTo(state, t, 'poison')) { t.poisoned = true; note(state, i, 'status', () => `${t.name} is poisoned`) }
      }
      break
    case 'curePoison':
      for (const i of targetsOf(state, owner, e.target, 'self')) { state.players[i].poisoned = false; note(state, i, 'status', () => `${state.players[i].name} is cured of poison`) }
      break
    case 'discardRandom':
      for (const i of targetsOf(state, owner, e.target, 'opp')) {
        const t = state.players[i]
        for (let k = 0; k < e.count && t.hand.length > 0; k++) {
          const c = t.hand.splice(state.rng.int(t.hand.length), 1)[0]
          t.discard.push(c)
          note(state, i, 'status', () => `${t.name} discards ${c.def.name} at random`)
        }
      }
      break
    case 'removeEquipped':
      for (const i of targetsOf(state, owner, e.target, 'opp')) {
        const t = state.players[i]
        const c = chooseRemovalTarget(state, t, ctx.targetUid)
        if (c) { note(state, i, 'status', () => `${c.def.name} is removed from ${t.name}`); removeFromPlay(state, t, c.uid) }
      }
      break
    case 'stealEquipped': {
      const t = state.players[other(owner)]
      const c = chooseRemovalTarget(state, { ...t, perpetuals: [] } as PlayerState, ctx.targetUid)
      if (c) {
        const oldMaxT = maxVit(state, t)
        detach(t, c.uid); syncVit(state, t, oldMaxT)
        if (c.token) break
        const reason = canEquipReason(state, me, c.def, c.grip)
        if (reason === null && !(c.def.fx.needs && !c.def.fx.needs.every(tg => loadout(state, me).tags.has(tg)))) {
          note(state, owner, 'status', () => `${me.name} takes and equips ${c.def.name}`)
          equipCard(state, me, c, c.grip)
        } else { note(state, owner, 'status', () => `${me.name} takes ${c.def.name} but cannot equip it; it is discarded`); me.discard.push(c) }
      }
      break
    }
    case 'removeArena':
      for (const i of targetsOf(state, owner, e.target, 'opp')) {
        const t = state.players[i]
        if (t.arena) { note(state, i, 'status', () => `${t.arena!.def.name} is removed`); removeFromPlay(state, t, t.arena.uid) }
      }
      break
    case 'disengage':
      for (const i of targetsOf(state, owner, e.target, 'self')) { state.players[i].disengaged = true; note(state, i, 'status', () => `${state.players[i].name} disengages`) }
      break
    case 'drawExtra': case 'drawCards':
      for (let k = 0; k < e.count; k++) drawOne(state, me)
      break
    case 'nextAttackFromRear': me.nextAttackRear = true; note(state, owner, 'status', () => `${me.name}'s next attack comes from the rear`); break
    case 'coinFlips': {
      const opp = state.players[other(owner)]
      const adv = state.rules.advantageAppliesToCoins && hasAdvantage(state, me)
      let hits = 0
      for (let k = 0; k < e.count; k++) {
        const call = state.rng.coin()
        let flip = state.rng.coin()
        if (adv && flip !== call) flip = state.rng.coin()
        const ok = call === flip
        if (ok) hits++
        note(state, owner, 'roll', () => `Coin flip ${k + 1}: call ${call ? 'heads' : 'tails'}, lands ${flip ? 'heads' : 'tails'} → ${ok ? 'hit' : 'miss'}`)
      }
      if (hits > 0) dealDamage(state, opp, hits * e.damagePerHit, 'Physical', 'Kunai')
      break
    }
    case 'winRoundIf': {
      const opp = state.players[other(owner)]
      if (opp.vit > 0 && opp.vit < e.oppVitBelow) {
        note(state, owner, 'damage', () => `${opp.name} has less than ${e.oppVitBelow} VIT: ${me.name} wins the round!`)
        state.roundEnd ??= { winner: owner, reason: 'fester' }
      }
      break
    }
    case 'revealRandomCard': {
      const opp = state.players[other(owner)]
      if (opp.hand.length) {
        const c = opp.hand[state.rng.int(opp.hand.length)]
        me.revealed.push(c.def.name)
        if (me.revealed.length > 5) me.revealed.shift()
        note(state, owner, 'status', () => `${me.name} sees ${c.def.name} in ${opp.name}'s hand`)
      }
      break
    }
    case 'createToken': {
      const inst = newInst(state, KATANA, true)
      equipCard(state, me, inst)
      note(state, owner, 'status', () => `${me.name} equips a Katana`)
      break
    }
    case 'bankPrevented': {
      const n = me.painBank
      me.painBank = 0
      if (n > 0) { note(state, owner, 'damage', () => `Pain Pills wear off: ${n} banked damage hits ${me.name}`); loseVit(state, me, n, 'Pain Pills') }
      break
    }
    case 'cleanse': me.poisoned = false; me.blood = 0; break
    case 'requirementMod': case 'rollD6Multiply': case 'ignoreDamage': case 'reduceDamage': case 'endOpponentTurn': break
  }
}

// ---------------------------------------------------------------------------------------------
// Attacks
// ---------------------------------------------------------------------------------------------
function statsFor(card: CardDef, a: AttackSpec): Stat[] {
  const s = a.stat ?? 'req'
  if (s === 'none') return []
  if (Array.isArray(s)) return s
  if (s === 'req') {
    const k = card.req ? (Object.keys(card.req.stats) as Stat[]) : []
    return k.length ? k : ['STR', 'DEX']
  }
  return [s]
}
function bestStat(state: GameState, p: PlayerState, list: Stat[]): number {
  let b = 0
  for (const s of list) b = Math.max(b, effStat(state, p, s))
  return b
}

export function weaponBonus(state: GameState, p: PlayerState): { bonus: number; text: string } {
  let best = 0, sum = 0, name = ''
  for (const c of p.equipped) {
    for (const pa of c.def.fx.passive ?? []) if (pa.type === 'weaponBonus') {
      const b = c.grip === 2 || c.def.fx.equip?.hands === 2 ? pa.twoHand : pa.oneHand
      sum += b
      if (b >= best) { best = b; name = c.def.name }
    }
  }
  const dual = p.champ.fx.dualWield || state.rules.weaponBonusRule === 'sum'
  return { bonus: dual ? sum : best, text: name }
}

export function buildAttack(state: GameState, attackerIdx: PlayerIndex, card: CardDef, x?: number, preview = false): PendingAttack {
  const a = state.players[attackerIdx]
  const atk = card.fx.attack!
  const lo = loadout(state, a)
  const tags = [...card.fx.tags] as Tag[]
  const bd: string[] = []
  let raw = 0
  const statList = statsFor(card, atk)
  if (atk.d6x) {
    const list = Array.isArray(atk.d6x) ? atk.d6x : [atk.d6x]
    const r = preview ? { value: 3.5, rolls: [3.5] } : rollD6(state.rng, hasAdvantage(state, a))
    const sv = bestStat(state, a, list)
    raw = r.value * sv
    bd.push(`D6 ${r.rolls.length > 1 ? `[${r.rolls.join(',')}] adv → ${r.value}` : r.value} × ${list.join('/')} ${sv} = ${raw}`)
    if (!preview) note(state, attackerIdx, 'roll', () => `${a.name} rolls D6${r.rolls.length > 1 ? ` with advantage (${r.rolls.join(', ')})` : ''}: ${r.value} × ${list.join('/')} ${sv} = ${raw}`)
  } else {
    raw = atk.dmg
    if (atk.dmg) bd.push(`card +${atk.dmg}`)
    if (state.rules.statDamage === 'listed') {
      const sv = bestStat(state, a, statList)
      if (sv > 0 && statList.length) { raw += sv; bd.push(`${statList.join('/')} ${sv}`) }
    }
  }
  if (atk.bonusIfOppPoisoned && state.players[other(attackerIdx)].poisoned) { raw += atk.bonusIfOppPoisoned; bd.push(`poisoned target +${atk.bonusIfOppPoisoned}`) }
  const melee = atk.melee ?? (tags.includes('MeleeWeapon') || false)
  if (melee && !atk.noWeaponBonus) {
    const w = weaponBonus(state, a)
    if (w.bonus) { raw += w.bonus; bd.push(`${w.text} +${w.bonus}`) }
  }
  if (atk.bonusIfWeapon && a.equipped.some(c => c.def.fx.tags.includes(atk.bonusIfWeapon!.tag))) {
    raw += atk.bonusIfWeapon.amount; bd.push(`${atk.bonusIfWeapon.tag} +${atk.bonusIfWeapon.amount}`)
  }
  const punch = tags.includes('Punch')
  const chrAttack = statList.length === 1 && statList[0] === 'CHR'
  const onHit: Effect[] = []
  const bonusFrom = (pa: { amount: number; appliesTo: string }, src: string) => {
    const t = pa.appliesTo
    const ok = t === 'all' || (t === 'punch' && punch) || (t === 'melee' && melee) || (t === 'BareHanded' && lo.bare && !melee) || (t === 'chr' && chrAttack)
      || (t === 'kick' && tags.includes('Kick')) || (t === 'ranged' && (tags.includes('Ranged') || tags.includes('Firearm'))) || (t === 'fire' && (tags.includes('Fire') || atk.dmgType === 'Fire'))
      || (t === 'Sword' && tags.includes('Sword')) || (t === 'Firearm' && tags.includes('Firearm'))
    if (ok && pa.amount) { raw += pa.amount; bd.push(`${src} +${pa.amount}`) }
  }
  eachPassive(state, attackerIdx, (pa, src) => {
    if (pa.type === 'attackBonus') bonusFrom(pa, src?.def.name ?? a.champ.id)
    else if (pa.type === 'bloodOnAttack' && (pa.appliesTo !== 'punch' || punch)) onHit.push({ type: 'addCounters', counter: 'blood', amount: pa.amount, target: 'opp' })
    else if (pa.type === 'poisonOnAttack' && (pa.appliesTo !== 'punch' || punch)) onHit.push({ type: 'poison', target: 'opp' })
  })
  for (const ab of a.champ.fx.attackBonus ?? []) bonusFrom(ab, a.champ.id)
  const reach = !!atk.reach || lo.reach
  const direction = atk.direction ?? (a.nextAttackRear ? 'rear' : 'frontal')
  if (a.nextAttackRear) { if (!preview) a.nextAttackRear = false; bd.push('from the rear') }
  return {
    attacker: attackerIdx, defender: other(attackerIdx), card, attack: atk, tags, height: atk.height ?? state.rules.defaultHeight, direction,
    melee: !!melee, punch, reach, dmgType: atk.dmgType ?? a.champ.fx.attackDmgType ?? 'Physical', raw: Math.max(0, raw), breakdown: bd,
    onHit: [...(atk.onHit ?? [])], extraOnHit: onHit, ignore: false, reflect: false, reduce: 0, endAttackerTurn: false, zeroMpAfterHit: false, reactions: [],
  }
}

export function reactionMatches(pend: PendingAttack, f: { tag?: Tag; height?: string; direction?: string; melee?: boolean } | undefined): boolean {
  if (!f) return true
  if (f.tag && !pend.tags.includes(f.tag)) return false
  if (f.height && pend.height !== f.height) return false
  if (f.direction && pend.direction !== f.direction) return false
  if (f.melee !== undefined && pend.melee !== f.melee) return false
  return true
}

export function applyOutcomes(state: GameState, defender: PlayerState, pend: PendingAttack, outs: ReactionOutcome[], name: string): void {
  for (const o of outs) {
    switch (o.type) {
      case 'ignoreDamage': pend.ignore = true; break
      case 'reflectDamage': pend.reflect = true; break
      case 'reduceD6': {
        const r = rollD6(state.rng, hasAdvantage(state, defender))
        pend.reduce += r.value
        note(state, defender.idx, 'roll', () => `${defender.name} rolls D6${r.rolls.length > 1 ? ` with advantage (${r.rolls.join(', ')})` : ''} for ${name}: damage reduced by ${r.value}`)
        break
      }
      case 'reduceFlat': pend.reduce += o.amount; break
      case 'endAttackerTurn': pend.endAttackerTurn = true; break
      case 'zeroAttackerMpAfterHit': pend.zeroMpAfterHit = true; break
    }
  }
  pend.reactions.push(name)
}

/** Resolve a declared attack (all reactions already applied). */
export function resolveAttack(state: GameState): void {
  const pend = state.pending!
  state.pending = null
  const A = state.players[pend.attacker], D = state.players[pend.defender]
  note(state, A.idx, 'damage', () => `${A.name} attacks with ${pend.card.name} (${pend.raw} damage: ${pend.breakdown.join(', ') || 'no bonuses'})`)
  if (D.disengaged && !pend.reach) { note(state, D.idx, 'damage', () => `${D.name} is disengaged — the attack misses`); return finishAttack(state, pend, A, 0) }
  let dodge = 0
  eachPassive(state, D.idx, pa => { if (pa.type === 'dodgePerOppTurn') dodge += pa.amount })
  if (dodge > D.dodgeUsed && !pend.ignore) {
    D.dodgeUsed++
    note(state, D.idx, 'damage', () => `${D.name} dodges the attack (Flash Step)`)
    return finishAttack(state, pend, A, 0)
  }
  if (pend.ignore && !pend.reflect) {
    note(state, D.idx, 'damage', () => `${D.name} ignores all damage (${pend.reactions.join(', ')})`)
    return finishAttack(state, pend, A, 0)
  }
  if (pend.reflect) {
    note(state, A.idx, 'damage', () => `${D.name} reflects ${pend.raw} damage back at ${A.name} (${pend.reactions.join(', ')})`)
    dealDamage(state, A, pend.raw, pend.dmgType, 'reflected')
    return finishAttack(state, pend, A, 0)
  }
  let dmg = pend.raw
  const steps: string[] = []
  // passive reductions
  let redMelee = 0, redAll = 0, parried = false
  eachPassive(state, D.idx, (pa, src) => {
    if (pa.type === 'reduceMelee') redMelee += pa.amount
    else if (pa.type === 'reduceAll') {
      const ok = !pa.condition || ('humanoid' in pa.condition && champTags(D).has('Humanoid'))
      if (ok) redAll += pa.amount === 'forestArmor' ? state.rules.forestArmor : pa.amount
    } else if (pa.type === 'ignoreMeleeOncePerTurn' && pend.melee && src && !src.used && !parried) { src.used = true; parried = true }
  })
  if (parried) { note(state, D.idx, 'damage', () => `${D.name} deflects the blow (Parry Buckler)`); return finishAttack(state, pend, A, 0) }
  if (pend.melee && redMelee) { dmg -= redMelee; steps.push(`-${redMelee} melee reduction`) }
  if (redAll) { dmg -= redAll; steps.push(`-${redAll} armour`) }
  if (pend.reduce) { dmg -= pend.reduce; steps.push(`-${pend.reduce} reaction`) }
  dmg = Math.max(0, dmg)
  if (steps.length) note(state, D.idx, 'damage', () => `Reductions: ${steps.join(', ')} → ${dmg}`)
  const dealt = dealDamage(state, D, dmg, pend.dmgType, pend.card.name)
  finishAttack(state, pend, A, dealt, dmg)
}

function finishAttack(state: GameState, pend: PendingAttack, A: PlayerState, dealt: number, afterReduction = 0): void {
  const D = state.players[pend.defender]
  const connected = state.rules.onHitRequiresDamage ? dealt > 0 : afterReduction > 0
  if (connected) {
    resolveEffects(state, A.idx, pend.onHit, { card: pend.card, hit: true })
    resolveEffects(state, A.idx, pend.extraOnHit, { card: pend.card, hit: true })
    if (pend.zeroMpAfterHit && A.mp > 0) { A.mp = 0; note(state, A.idx, 'status', () => `${A.name} is held fast and can make no more movements`) }
  }
  // Fester-type win conditions are in onHit. Perfect Parry ends the turn:
  if (pend.endAttackerTurn && A.idx === state.active) { A.mp = 0; state.forceEnd = true; note(state, A.idx, 'status', () => `${A.name}'s turn is ended`) }
  void D
}

export function pendingStatLabel(): string { return STATS.join('') }
