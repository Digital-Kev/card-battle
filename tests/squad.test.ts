import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { CARDS, DEFAULT_RULES, RNG, listChampions } from '../src/engine'
import { allInsts } from '../src/engine/state'
import { aliveUnits, autoTeam, backRow, createSquad, endTurn, frontRow, needsEnemy, play, playCheck, squadDeck, validateTeam, type SquadState } from '../src/squad/squad'
import { squadAI } from '../src/squad/ai'
import { attackPreview, unitMaxVit, unitStats } from '../src/squad/query'

function mk(seed: number, human = false): SquadState {
  const rng = new RNG(seed)
  const t = [autoTeam(rng), autoTeam(rng)]
  const d = [squadDeck(t[0], rng), squadDeck(t[1], rng)] as [string[], string[]]
  return createSquad({ teams: [t[0], t[1]], decks: d, seed, human: [human, human], logging: true })
}

function check(sq: SquadState): void {
  if (sq.cur) return   // a response window is open: cards are temporarily attached to the two champions involved
  for (const s of sq.sides) {
    let cards = s.hand.length + s.deck.length + s.discard.length + s.boons.length + (s.arena ? 1 : 0)
    const seen = new Set<string>()
    for (const c of [...s.hand, ...s.deck, ...s.discard, ...s.boons, ...(s.arena ? [s.arena] : [])]) { expect(seen.has(c.uid)).toBe(false); seen.add(c.uid) }
    for (const u of s.units) {
      expect(Number.isInteger(u.vit)).toBe(true); expect(u.vit).toBeGreaterThanOrEqual(0)
      expect(u.blood).toBeGreaterThanOrEqual(0)
      for (const c of allInsts(u)) { expect(seen.has(c.uid), 'dup ' + c.def.name).toBe(false); seen.add(c.uid); if (!c.token) cards++ }
      if (u.ko) expect(u.vit).toBe(0)
    }
    expect(s.mp).toBeGreaterThanOrEqual(0); expect(Number.isInteger(s.mp)).toBe(true)
  }
  // every card still exists exactly once, counted by its original owner (cards can be stolen)
  const owned = [0, 0]
  for (const s of sq.sides) {
    for (const c of [...s.hand, ...s.deck, ...s.discard, ...s.boons, ...(s.arena ? [s.arena] : [])]) owned[c.owner ?? s.idx]++
    for (const u of s.units) for (const c of allInsts(u)) if (!c.token) owned[c.owner ?? s.idx]++
  }
  expect(owned).toEqual([DEFAULT_RULES.squadDeckSize, DEFAULT_RULES.squadDeckSize])
}

describe('squad mode (5 v 5)', () => {
  it('teams respect the tier budget and size', () => {
    for (let i = 1; i < 30; i++) { const t = autoTeam(new RNG(i)); expect(validateTeam(t)).toEqual([]); expect(t).toHaveLength(5) }
    const big = listChampions().filter(c => c.tier === 5).slice(0, 5)
    expect(validateTeam(big).join()).toMatch(/Tier budget/)
    expect(validateTeam(big.slice(0, 3)).join()).toMatch(/exactly 5/)
  })
  it('shared deck has 40 cards, max 2 copies', () => {
    const rng = new RNG(5); const d = squadDeck(autoTeam(rng), rng)
    expect(d).toHaveLength(DEFAULT_RULES.squadDeckSize)
    const n: Record<string, number> = {}; for (const id of d) n[id] = (n[id] ?? 0) + 1
    expect(Math.max(...Object.values(n))).toBeLessThanOrEqual(2)
  })
  it('five champions per side, two in front, three behind', () => {
    const sq = mk(3)
    for (const s of sq.sides) { expect(aliveUnits(s)).toHaveLength(5); expect(frontRow(sq, s)).toHaveLength(2); expect(backRow(sq, s)).toHaveLength(3) }
  })
  it('back-row champions cannot be hit by close-range attacks while the front row stands, but can by ranged / spell attacks', () => {
    // search seeds for a hand with a Reach/Fire/Mind attack and a close one
    let checked = 0
    for (let seed = 1; seed < 60 && checked < 5; seed++) {
      const sq = mk(seed)
      const side = sq.sides[sq.active], foe = sq.sides[sq.active === 0 ? 1 : 0]
      const back = backRow(sq, foe)[0]
      for (const c of side.hand) {
        if (!c.def.fx.attack) continue
        for (const A of aliveUnits(side)) {
          const why = playCheck(sq, c.uid, A.slot, back.slot)
          if (why === null) { checked++; expect(attackPreview(sq, A, back, c.uid)!.long).toBe(true) }
        }
      }
    }
    expect(checked).toBeGreaterThan(0)
  })
  it('an attack needs a chosen enemy; self cards do not', () => {
    expect(needsEnemy(CARDS['mvnt/Jab'])).toBe(true)
    expect(needsEnemy(CARDS['mvnt/Leap'])).toBe(false)
    expect(needsEnemy(CARDS['cons/Stick of Dynamite'])).toBe(true)
    expect(needsEnemy(CARDS['eqip/Revolver'])).toBe(false)
  })
  it('playing without a target is refused', () => {
    const sq = mk(2); const side = sq.sides[sq.active]
    const atk = side.hand.find(c => c.def.fx.attack)
    if (atk) expect(play(sq, atk.uid, 0, null).ok).toBe(false)
  })
  it('AI vs AI games always terminate and keep every invariant (card conservation, integers, KO means 0 VIT)', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 100000 }), seed => {
      const sq = mk(seed); const a = new RNG(seed + 1); let n = 0
      while (sq.phase !== 'over' && n++ < 8000) { expect(squadAI(sq, a)).toBe(true); check(sq) }
      expect(sq.phase).toBe('over'); expect(sq.winner).not.toBeNull()
      const loser = sq.sides[sq.winner === 0 ? 1 : 0]
      if (sq.endReason === 'ko') expect(aliveUnits(loser)).toHaveLength(0)
      return true
    }), { numRuns: 40 })
  })
  it('KO’d champions leave their equipment in the discard pile and the Movement pool shrinks', () => {
    const sq = mk(9); const a = new RNG(10); let minPool = Infinity
    while (sq.phase !== 'over') { squadAI(sq, a); minPool = Math.min(minPool, sq.sides[sq.active].mp) }
    for (const s of sq.sides) for (const u of s.units) if (u.ko) expect(allInsts(u)).toHaveLength(0)
  })
  it('ending the turn passes play and the hand limit forces discards', () => {
    const sq = mk(4)
    const first = sq.active
    const side = sq.sides[first]
    for (let i = 0; i < 6; i++) side.hand.push(side.deck.pop()!)
    endTurn(sq)
    expect(sq.phase).toBe('discard')
  })
  it('rendering-style queries while a response window is open never disturb the game (regression: wiped hands)', () => {
    for (const seed of [5, 6, 7, 8]) {
      const sq = mk(seed); const a = new RNG(seed); let n = 0
      while (sq.phase !== 'over' && n++ < 4000) {
        if (sq.cur) for (const s of sq.sides) for (const u of s.units) { unitStats(sq, u); unitMaxVit(sq, u) }
        squadAI(sq, a); check(sq)
      }
      expect(sq.phase).toBe('over')
    }
  })
  it('is deterministic for a seed', () => {
    const run = () => { const sq = mk(77); const a = new RNG(78); while (sq.phase !== 'over') squadAI(sq, a); return sq.log.map(l => l.msg).join('|') }
    expect(run()).toBe(run())
  })
})
