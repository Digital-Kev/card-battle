// Turn flow, legality, and the two public entry points: getLegalActions() and applyAction().
import {
  cardCost, champTags, effStat, effectiveReq, loadout, loadoutOk, maxVit, mvtFor, other, reqMet, eachPassive, hasAdvantage,
} from './derive'
import {
  applyOutcomes, buildAttack, canEquipReason, dealDamage, equipCard, heal, loseVit, reactionMatches, removeFromPlay,
  resolveAttack, resolveEffects,
} from './effects'
import { CARDS, KATANA } from './data'
import { rollD6 } from './rng'
import { detach, drawOne, findInst, newInst, note, allInsts } from './state'
import type { Action, ActionResult, CardDef, CardInst, EndReason, GameState, PlayerIndex, PlayerState } from './types'

// ---------------------------------------------------------------------------------------------
// Legality
// ---------------------------------------------------------------------------------------------
function isReactive(state: GameState, def: CardDef): boolean {
  return !!def.fx.reaction && (def.fx.quickPlay === true || (def.section === 'prep' && state.rules.prepMode === 'inHand'))
}

/** Reason a card cannot be played in the main phase, or null if it can. */
export function playReason(state: GameState, p: PlayerState, def: CardDef, x?: number, grip?: 1 | 2): string | null {
  if (def.fx.unplayable) return 'Template card'
  if (p.idx !== state.active || state.phase !== 'main') return 'Not your main phase'
  if (isReactive(state, def)) return 'Reaction: play it when attacked'
  if (def.fx.reaction && !def.fx.attack && def.section === 'prep' && state.rules.prepMode === 'setFaceDown') {
    if (p.setPrep.length >= state.rules.maxSetPrep) return 'Too many set Prep cards'
  }
  const cost = cardCost(state, def, x ?? 0)
  if (def.cost === 'X') { if (!x || x < 1) return 'Choose X' }
  if (cost > p.mp) return `Needs ${cost} Movement`
  if (!reqMet(state, p, def)) return 'Requirement not met'
  if (!loadoutOk(state, p, def)) return 'Loadout/champion restriction'
  if (def.fx.equip) { const r = canEquipReason(state, p, def, grip); if (r) return r }
  if (def.fx.becomesEquipment && def.fx.equip) { /* checked above */ }
  if (def.fx.residency === 'perpetual' && def.fx.perpetual && p.perpetuals.some(c => c.def.id === def.id)) return 'Already in play'
  return null
}

/** Reason a card cannot be played as a reaction right now. */
export function reactReason(state: GameState, p: PlayerState, def: CardDef): string | null {
  const pend = state.pending
  if (!pend || state.phase !== 'respond' || p.idx !== pend.defender) return 'No attack to respond to'
  if (!isReactive(state, def)) return 'Not a reaction'
  const rx = def.fx.reaction!
  if (rx.onlyIfMatch && !reactionMatches(pend, rx.filter)) return 'Does not apply to this attack'
  const cost = cardCost(state, def)
  if (cost > p.mp) return `Needs ${cost} Movement`
  if (!reqMet(state, p, def)) return 'Requirement not met'
  if (!loadoutOk(state, p, def)) return 'Loadout/champion restriction'
  return null
}

function setReason(state: GameState, p: PlayerState, inst: CardInst): string | null {
  const pend = state.pending
  const rx = inst.def.fx.reaction
  if (!pend || !rx || state.phase !== 'respond' || p.idx !== pend.defender) return 'No attack'
  if (rx.onlyIfMatch && !reactionMatches(pend, rx.filter)) return 'Does not apply'
  return null
}

export function getLegalActions(state: GameState): Action[] {
  const out: Action[] = []
  if (state.phase === 'over') return out
  const p = state.players[state.toAct]
  if (state.phase === 'discard') {
    for (const c of p.hand) out.push({ type: 'discard', uid: c.uid })
    return out
  }
  if (state.phase === 'respond') {
    for (const c of p.hand) if (reactReason(state, p, c.def) === null) out.push({ type: 'react', uid: c.uid })
    if (state.rules.prepMode === 'setFaceDown') for (const c of p.setPrep) if (setReason(state, p, c) === null) out.push({ type: 'reactSet', uid: c.uid })
    out.push({ type: 'pass' })
    return out
  }
  // main
  const seen = new Set<string>()
  for (const c of p.hand) {
    const d = c.def
    const key = d.id
    if (seen.has(key)) continue   // identical copies are interchangeable
    seen.add(key)
    if (d.cost === 'X') {
      for (let x = 1; x <= p.mp; x++) if (playReason(state, p, d, x) === null) out.push({ type: 'play', uid: c.uid, x })
    } else if (d.fx.equip?.hands === 'either') {
      for (const g of [1, 2] as const) if (playReason(state, p, d, undefined, g) === null) out.push({ type: 'play', uid: c.uid, grip: g })
    } else if (playReason(state, p, d) === null) out.push({ type: 'play', uid: c.uid })
  }
  for (const c of p.equipped) out.push({ type: 'unequip', uid: c.uid })
  if (specialtyReason(state, p) === null) out.push({ type: 'specialty' })
  if (state.rules.heavyDebtCashIn) for (const c of p.perpetuals) if (c.def.fx.debt && (c.counter ?? 0) > 0) out.push({ type: 'cashIn', uid: c.uid })
  out.push({ type: 'endTurn' })
  return out
}

function specialtyReason(state: GameState, p: PlayerState): string | null {
  if (!p.champ.fx.freeKatana) return 'No specialty'
  if (state.phase !== 'main' || p.idx !== state.active) return 'Not your turn'
  if (p.specialtyUsed >= state.rules.specialtyUsesPerTurn) return 'Already used'
  if (p.equipped.some(c => c.def.id === KATANA.id)) return 'Katana already equipped'
  return canEquipReason(state, p, KATANA)
}

// ---------------------------------------------------------------------------------------------
// Turn flow
// ---------------------------------------------------------------------------------------------
export function expireCons(state: GameState, p: PlayerState, inst: CardInst): void {
  note(state, p.idx, 'status', () => `${inst.def.name} wears off on ${p.name}`)
  const oe = inst.def.fx.onExpire
  const oldMax = maxVit(state, p)
  detach(p, inst.uid)
  p.discard.push(inst)
  inst.counter = undefined
  resolveEffects(state, p.idx, oe, { card: inst.def })
  void oldMax
}

export function fireTriggers(state: GameState, when: 'ownerTurnStart' | 'ownerTurnEnd' | 'anyTurnEnd', owner: PlayerIndex): void {
  const p = state.players[owner]
  const list: CardInst[] = [...p.perpetuals, ...p.boons, ...p.cons, ...p.equipped]
  if (p.arena) list.push(p.arena)
  for (const c of list) {
    const tr = c.def.fx.triggers
    if (!tr) continue
    for (const t of tr) if (t.on === when) resolveEffects(state, owner, t.effects, { card: c.def, src: c })
  }
}

function startTurn(state: GameState): void {
  const p = state.players[state.active]
  const o = state.players[other(state.active)]
  state.turn++; state.roundTurn++
  state.phase = 'main'; state.toAct = state.active
  p.disengaged = false
  p.specialtyUsed = 0
  o.dodgeUsed = 0
  for (const c of allInsts(o)) c.used = undefined
  // cons-slot cards tick at the start of their owner's turn
  for (const c of [...p.cons]) {
    c.counter = (c.counter ?? 1) - 1
    if (c.counter <= 0) expireCons(state, p, c)
  }
  let draws = state.rules.drawPerTurn
  eachPassive(state, p.idx, pa => { if (pa.type === 'drawExtra') draws += pa.amount })
  for (let i = 0; i < draws; i++) drawOne(state, p)
  if (p.poisoned) {
    let dmg = state.rules.poisonDamage
    eachPassive(state, p.idx, pa => { if (pa.type === 'poisonTick') dmg += pa.amount })
    loseVit(state, p, dmg, 'poison')
  }
  fireTriggers(state, 'ownerTurnStart', p.idx)
  p.mp = mvtFor(state, p)
  note(state, p.idx, 'system', () => `— Turn ${state.roundTurn} (round ${state.round}): ${p.name}, ${p.mp} Movement, ${p.vit}/${maxVit(state, p)} VIT —`)
  if (state.roundTurn > state.rules.maxTurnsPerRound) {
    const f = (x: PlayerState) => x.vit / maxVit(state, x)
    const a = f(state.players[0]), b = f(state.players[1])
    const w: PlayerIndex = a > b ? 0 : b > a ? 1 : other(state.active)   // tie: the player who did not just start (second mover)
    state.roundEnd ??= { winner: w, reason: 'turnCap' }
  } else if (state.turn > state.rules.maxTurnsPerMatch) {
    state.roundEnd ??= { winner: state.players[0].roundWins >= state.players[1].roundWins ? 0 : 1, reason: 'matchCap' }
  }
}

export function endTurnEffects(state: GameState): void {
  const p = state.players[state.active]
  // Heavy Debt accumulates a D6
  for (const c of p.perpetuals) if (c.def.fx.debt) {
    const r = rollD6(state.rng, hasAdvantage(state, p))
    c.counter = (c.counter ?? 0) + r.value
    note(state, p.idx, 'roll', () => `${p.name} rolls D6 for Heavy Debt: ${r.value} (total ${c.counter})`)
  }
  fireTriggers(state, 'ownerTurnEnd', p.idx)
  fireTriggers(state, 'anyTurnEnd', p.idx)
  fireTriggers(state, 'anyTurnEnd', other(p.idx))
  // timed modifiers tick at the end of their owner's turn
  p.timed = p.timed.filter(t => --t.turnsLeft > 0)
}

function passTurn(state: GameState): void {
  const p = state.players[state.active]
  if (!state.rules.reactionsUseUnspentMp) p.mp = 0
  state.active = other(state.active)
  startTurn(state)
}

function beginEndTurn(state: GameState): void {
  endTurnEffects(state)
  const p = state.players[state.active]
  if (state.roundEnd || p.vit <= 0 || state.players[other(p.idx)].vit <= 0) return
  if (p.hand.length > state.rules.handLimit) { state.phase = 'discard'; state.toAct = p.idx; return }
  passTurn(state)
}

// ---------------------------------------------------------------------------------------------
// Rounds
// ---------------------------------------------------------------------------------------------
export function applyStartEquipped(state: GameState, p: PlayerState): void {
  for (const id of p.champ.fx.startEquipped ?? []) {
    if (p.equipped.some(c => c.token && c.def.id === id)) continue
    const def = CARDS[id]
    if (!def) continue
    const inst = newInst(state, def, true)
    if (canEquipReason(state, p, def, 1) === null) equipCard(state, p, inst, 1)
  }
}

/** Cards taken from the opponent (Hand it Over …) go back to their owner's discard pile when a round ends. */
function returnStolenCards(state: GameState): void {
  for (const p of state.players) {
    for (const c of [...allInsts(p)]) {
      if (c.owner !== undefined && c.owner !== p.idx) { detach(p, c.uid); state.players[c.owner].discard.push(c) }
    }
  }
}

function resetForNewRound(state: GameState): void {
  returnStolenCards(state)
  for (const p of state.players) {
    for (const c of [...p.perpetuals]) { detach(p, c.uid); c.counter = undefined; p.discard.push(c) }
    for (const c of [...p.cons]) { detach(p, c.uid); c.counter = undefined; p.discard.push(c) }
    for (const c of [...p.setPrep]) { detach(p, c.uid); p.discard.push(c) }
    if (p.arena) { const a = p.arena; p.arena = null; p.discard.push(a) }
    p.timed = []; p.blood = 0; p.poisoned = false; p.disengaged = false; p.nextAttackRear = false; p.painBank = 0; p.mp = 0
    applyStartEquipped(state, p)
    p.vit = maxVit(state, p)
    if (state.rules.roundReset === 'full') {
      for (const c of allInsts(p)) { if (c.token) detach(p, c.uid) }
      const all = [...p.hand, ...p.deck, ...p.discard, ...p.equipped, ...p.boons].filter(c => !c.token)
      p.hand = []; p.deck = all; p.discard = []; p.equipped = []; p.boons = []
      state.rng.shuffle(p.deck)
      for (let i = 0; i < state.rules.startingHand; i++) drawOne(state, p, true)
      applyStartEquipped(state, p)
      p.vit = maxVit(state, p)
    }
  }
}

function endRound(state: GameState, winner: PlayerIndex, reason: EndReason): void {
  const w = state.players[winner]
  w.roundWins++
  state.roundLog.push({ winner, reason, turns: state.roundTurn })
  state.endReasons.push(reason)
  note(state, winner, 'system', () => `★ ${w.name} wins round ${state.round} (${reason}). Score ${state.players[0].roundWins}–${state.players[1].roundWins}`)
  state.roundEnd = null
  if (w.roundWins >= state.rules.roundsToWin) {
    state.winner = winner; state.phase = 'over'; state.pending = null
    note(state, winner, 'system', () => `★★ ${w.name} wins the match!`)
    return
  }
  state.pending = null
  state.round++; state.roundTurn = 0
  resetForNewRound(state)
  state.active = other(winner)     // the loser starts the next round
  startTurn(state)
}

function settle(state: GameState): void {
  for (let guard = 0; guard < 20; guard++) {
    if (state.phase === 'over') return
    if (!state.roundEnd) {
      const [a, b] = state.players
      if (a.vit <= 0 || b.vit <= 0) {
        let w: PlayerIndex
        if (a.vit <= 0 && b.vit <= 0) w = other(state.active)   // active player's own effect finished them both
        else w = a.vit <= 0 ? 1 : 0
        state.roundEnd = { winner: w, reason: 'ko' }
      }
    }
    if (state.roundEnd) { const r = state.roundEnd; endRound(state, r.winner, r.reason); continue }
    if (state.forceEnd) { state.forceEnd = false; if (state.phase === 'main') { beginEndTurn(state); continue } }
    return
  }
}

// ---------------------------------------------------------------------------------------------
// Playing cards
// ---------------------------------------------------------------------------------------------
function track(state: GameState, p: PlayerIndex, id: string): void {
  const m = state.playedStats[p]
  m[id] = (m[id] ?? 0) + 1
  state.hooks?.onPlay?.(p, id)
}

function hasResponses(state: GameState, defender: PlayerState): boolean {
  for (const c of defender.hand) if (reactReason(state, defender, c.def) === null) return true
  if (state.rules.prepMode === 'setFaceDown') for (const c of defender.setPrep) if (setReason(state, defender, c) === null) return true
  return false
}

function openWindowOrResolve(state: GameState): void {
  const pend = state.pending!
  const D = state.players[pend.defender]
  state.phase = 'respond'; state.toAct = D.idx
  if (!hasResponses(state, D)) { closeWindow(state) }
  else note(state, D.idx, 'system', () => `${D.name} may respond to ${pend.card.name}`)
}
function closeWindow(state: GameState): void {
  resolveAttack(state)
  if (state.phase !== 'over') { state.phase = 'main'; state.toAct = state.active }
}

function playMain(state: GameState, a: Extract<Action, { type: 'play' }>): ActionResult {
  const p = state.players[state.active]
  const inst = p.hand.find(c => c.uid === a.uid)
  if (!inst) return { ok: false, error: 'Card not in hand' }
  const def = inst.def
  const why = playReason(state, p, def, a.x, a.grip)
  if (why) return { ok: false, error: why }
  const cost = cardCost(state, def, a.x)
  p.mp -= cost
  if (p.mp < 0) p.mp = 0
  detach(p, inst.uid)
  track(state, p.idx, def.id)
  note(state, p.idx, 'play', () => `${p.name} plays ${def.name}${def.cost === 'X' ? ` (X=${a.x})` : ''} for ${cost} Movement`)
  const fx = def.fx
  const ctx = { x: a.x, targetUid: a.targetUid, card: def, src: inst }

  if (fx.reaction && !fx.attack && def.section === 'prep' && state.rules.prepMode === 'setFaceDown') {
    inst.faceDown = true
    p.setPrep.push(inst)
    note(state, p.idx, 'status', () => `${p.name} sets a Prep card face down`)
    return { ok: true }
  }
  if (fx.attack) {
    p.discard.push(inst)
    p.disengaged = false
    state.pending = buildAttack(state, p.idx, def, a.x)
    openWindowOrResolve(state)
    return { ok: true }
  }
  switch (fx.residency ?? 'discard') {
    case 'discard':
      p.discard.push(inst)
      resolveEffects(state, p.idx, fx.onPlay, ctx)
      break
    case 'equipped':
      resolveEffects(state, p.idx, fx.onPlay, ctx)
      equipCard(state, p, inst, a.grip)
      break
    case 'perpetual':
      p.perpetuals.push(inst)
      if (fx.debt) inst.counter = 0
      resolveEffects(state, p.idx, fx.onPlay, ctx)
      break
    case 'cons': {
      while (p.cons.length >= state.rules.consSlots) expireCons(state, p, p.cons[0])
      inst.counter = (fx.duration?.turns ?? 1) + (state.rules.durationIncludesCurrentTurn ? 0 : 1)
      p.cons.push(inst)
      resolveEffects(state, p.idx, fx.onPlay, ctx)
      break
    }
    case 'arena':
      if (p.arena) removeFromPlay(state, p, p.arena.uid)
      p.arena = inst
      resolveEffects(state, p.idx, fx.onPlay, ctx)
      break
    case 'boon':
      p.boons.push(inst)
      resolveEffects(state, p.idx, fx.onPlay, ctx)
      break
  }
  return { ok: true }
}

function react(state: GameState, a: Extract<Action, { type: 'react' }>): ActionResult {
  const p = state.players[state.toAct]
  const inst = p.hand.find(c => c.uid === a.uid)
  if (!inst) return { ok: false, error: 'Card not in hand' }
  const why = reactReason(state, p, inst.def)
  if (why) return { ok: false, error: why }
  const pend = state.pending!
  p.mp -= cardCost(state, inst.def)
  detach(p, inst.uid)
  p.discard.push(inst)
  track(state, p.idx, inst.def.id)
  applyReactionCard(state, p, inst.def)
  return { ok: true }
}

function applyReactionCard(state: GameState, p: PlayerState, def: CardDef): void {
  const pend = state.pending!
  const rx = def.fx.reaction!
  const match = reactionMatches(pend, rx.filter)
  const outs = match ? rx.outcomes : (rx.otherwise ?? [])
  note(state, p.idx, 'play', () => `${p.name} responds with ${def.name}`)
  applyOutcomes(state, p, pend, outs, def.name)
  if (!hasResponses(state, p)) closeWindow(state)
}

// ---------------------------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------------------------
export function applyAction(state: GameState, a: Action): ActionResult {
  if (state.phase === 'over') return { ok: false, error: 'Game over' }
  let r: ActionResult = { ok: true }
  switch (a.type) {
    case 'play':
      if (state.phase !== 'main') return { ok: false, error: 'Not in main phase' }
      r = playMain(state, a); break
    case 'react':
      if (state.phase !== 'respond') return { ok: false, error: 'No attack to respond to' }
      r = react(state, a); break
    case 'reactSet': {
      if (state.phase !== 'respond') return { ok: false, error: 'No attack to respond to' }
      const p = state.players[state.toAct]
      const inst = p.setPrep.find(c => c.uid === a.uid)
      if (!inst) return { ok: false, error: 'Not set' }
      const why = setReason(state, p, inst)
      if (why) return { ok: false, error: why }
      detach(p, inst.uid); p.discard.push(inst); inst.faceDown = false
      applyReactionCard(state, p, inst.def)
      break
    }
    case 'pass':
      if (state.phase !== 'respond') return { ok: false, error: 'Nothing to pass on' }
      note(state, state.toAct, 'info', () => `${state.players[state.toAct].name} does not respond`)
      closeWindow(state); break
    case 'endTurn':
      if (state.phase !== 'main') return { ok: false, error: 'Not in main phase' }
      beginEndTurn(state); break
    case 'discard': {
      if (state.phase !== 'discard') return { ok: false, error: 'Not discarding' }
      const p = state.players[state.toAct]
      const c = p.hand.find(x => x.uid === a.uid)
      if (!c) return { ok: false, error: 'Card not in hand' }
      detach(p, c.uid); p.discard.push(c)
      note(state, p.idx, 'info', () => `${p.name} discards ${c.def.name} (hand limit)`)
      if (p.hand.length <= state.rules.handLimit) passTurn(state)
      break
    }
    case 'unequip': {
      if (state.phase !== 'main') return { ok: false, error: 'Not in main phase' }
      const p = state.players[state.active]
      const c = p.equipped.find(x => x.uid === a.uid)
      if (!c) return { ok: false, error: 'Not equipped' }
      note(state, p.idx, 'info', () => `${p.name} discards equipped ${c.def.name}`)
      removeFromPlay(state, p, c.uid)
      break
    }
    case 'specialty': {
      const p = state.players[state.active]
      const why = specialtyReason(state, p)
      if (why) return { ok: false, error: why }
      p.specialtyUsed++
      note(state, p.idx, 'play', () => `${p.name} uses their Specialty: equips a Katana for 0 Movement`)
      resolveEffects(state, p.idx, [{ type: 'createToken', token: 'katana' }], {})
      break
    }
    case 'cashIn': {
      if (state.phase !== 'main') return { ok: false, error: 'Not in main phase' }
      const p = state.players[state.active]
      const c = p.perpetuals.find(x => x.uid === a.uid && x.def.fx.debt)
      if (!c) return { ok: false, error: 'No debt to cash in' }
      removeFromPlay(state, p, c.uid)
      break
    }
  }
  settle(state)
  return r
}

/** Begin the match: first player's first turn. */
export function startMatch(state: GameState): void {
  for (const p of state.players) { applyStartEquipped(state, p); p.vit = maxVit(state, p) }
  startTurn(state)
  settle(state)
}

export function currentPlayer(state: GameState): PlayerState { return state.players[state.toAct] }
export { findInst, newInst, dealDamage, heal, champTags, effStat, effectiveReq, loadout }
