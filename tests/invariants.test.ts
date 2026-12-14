import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import { applyAction, autoDeck, deckableCards, getLegalActions, listChampions, makeRules, maxVit, newGame, RNG, type GameState } from '../src/engine'
import { allInsts } from '../src/engine/state'
import { greedyAI } from '../src/ai/greedy'

const champs = listChampions()

function check(s: GameState, expectedCounts: [number, number]): void {
  const seen = new Set<string>()
  const owned: [number, number] = [0, 0]
  for (const p of s.players) {
    expect(Number.isInteger(p.vit)).toBe(true)
    expect(p.vit).toBeGreaterThanOrEqual(0)
    expect(p.vit).toBeLessThanOrEqual(maxVit(s, p))
    expect(p.blood).toBeGreaterThanOrEqual(0)
    expect(Number.isInteger(p.blood)).toBe(true)
    expect(p.mp).toBeGreaterThanOrEqual(0)
    expect(Number.isInteger(p.mp)).toBe(true)
    expect(p.painBank).toBeGreaterThanOrEqual(0)
    for (const c of allInsts(p)) {
      expect(seen.has(c.uid), `duplicate zone entry ${c.uid}`).toBe(false)
      seen.add(c.uid)
      if (!c.token) owned[c.owner ?? p.idx]++
    }
  }
  // every card still exists exactly once, and belongs to the player it started with (it may be held by the opponent after a steal)
  expect(owned).toEqual(expectedCounts)
}

function runRandom(seed: number, ci: [number, number], style: 'legal' | 'greedy', wild: boolean, rules = {}): GameState {
  const rng = new RNG(seed)
  const r = makeRules(rules)
  const pool = deckableCards()
  const mk = (i: number) => (wild ? Array.from({ length: r.deckSize }, () => rng.pick(pool).id) : autoDeck(champs[ci[i] % champs.length], rng, r))
  const s = newGame({ champions: [champs[ci[0] % champs.length], champs[ci[1] % champs.length]], decks: [mk(0), mk(1)], seed, rules, logging: false })
  const ai = new RNG(seed ^ 0x9e3779b9)
  let n = 0
  while (s.phase !== 'over' && n++ < 30000) {
    const acts = getLegalActions(s)
    expect(acts.length).toBeGreaterThan(0)
    const a = style === 'greedy' ? greedyAI(s, ai) : acts[ai.int(acts.length)]
    const res = applyAction(s, a)
    expect(res.ok, JSON.stringify(a) + res.error).toBe(true)
    check(s, [r.deckSize, r.deckSize])
  }
  expect(s.phase).toBe('over')           // the game always terminates
  return s
}

describe('invariants (property based)', () => {
  it('random legal play: integers, bounds, one zone per card, termination (curated decks)', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 1e6 }), fc.integer({ min: 0, max: 80 }), fc.integer({ min: 0, max: 80 }), (seed, a, b) => { runRandom(seed, [a, b], 'legal', false); return true }), { numRuns: 25 })
  })
  it('random legal play with arbitrary (even nonsensical) decks', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 1e6 }), fc.integer({ min: 0, max: 80 }), fc.integer({ min: 0, max: 80 }), (seed, a, b) => { runRandom(seed, [a, b], 'legal', true); return true }), { numRuns: 25, examples: [[111406, 7, 59]] })
  })
  it('greedy play keeps invariants too', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 1e6 }), fc.integer({ min: 0, max: 80 }), fc.integer({ min: 0, max: 80 }), (seed, a, b) => { runRandom(seed, [a, b], 'greedy', false); return true }), { numRuns: 25 })
  })
  it('invariants also hold in set-face-down prep mode and with literal draw=1', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 1e6 }), (seed) => { runRandom(seed, [seed % 7, seed % 5], 'legal', true, { prepMode: 'setFaceDown', drawPerTurn: 1 }); return true }), { numRuns: 15 })
  })
  it('is deterministic for a given seed', () => {
    const a = runRandom(42, [0, 1], 'greedy', false), b = runRandom(42, [0, 1], 'greedy', false)
    expect(a.turn).toBe(b.turn); expect(a.winner).toBe(b.winner); expect(a.roundLog).toEqual(b.roundLog)
  })
  it('Movement never goes negative in X-cost / reaction edge cases (mp is clamped)', () => {
    const s = runRandom(7, [0, 3], 'legal', true)
    for (const p of s.players) expect(p.mp).toBeGreaterThanOrEqual(0)
  })
})
