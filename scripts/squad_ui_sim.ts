import { RNG } from '../src/engine'
import { allInsts } from '../src/engine/state'
import { aliveUnits, autoTeam, createSquad, endTurn, needsEnemy, play, playCheck, playVariants, respond, squadDeck, type SquadState } from '../src/squad/squad'
import { squadAI, toAct } from '../src/squad/ai'
import { cardOptions } from '../src/squad/query'
function total(sq: SquadState, i: 0 | 1) { let n = 0; for (const s of sq.sides) { for (const c of [...s.hand, ...s.deck, ...s.discard, ...s.boons, ...(s.arena ? [s.arena] : [])]) if (c.owner === i) n++; for (const u of s.units) for (const c of allInsts(u)) if (!c.token && c.owner === i) n++ } return n }
for (let seed = 1; seed < 40; seed++) {
  const rng = new RNG(seed); const t = [autoTeam(rng), autoTeam(rng)]
  const sq = createSquad({ teams: [t[0], t[1]], decks: [squadDeck(t[0], rng), squadDeck(t[1], rng)], seed, human: [true, false], logging: false })
  const ai = new RNG(seed + 5); let steps = 0
  while (sq.phase !== 'over' && steps++ < 3000) {
    const w = toAct(sq)
    if (w === 1) { squadAI(sq, ai); }
    else if (sq.phase === 'respond') respond(sq, { type: 'pass' })
    else if (sq.phase === 'discard') { squadAI(sq, ai) }
    else {
      const side = sq.sides[0]; let played = false
      for (const c of side.hand) {
        const o = cardOptions(sq, c.uid, (a, tt) => playCheck(sq, c.uid, a, tt))
        if (o.length) { const r = play(sq, c.uid, o[0].actor, o[0].targets[0], playVariants(sq, c.uid, o[0].actor, o[0].targets[0])[0] ?? {}); if (r.ok) { played = true; break } }
      }
      if (!played) endTurn(sq)
    }
    if (!sq.cur) for (const i of [0, 1] as const) if (total(sq, i) !== 40) { console.log('LEAK seed', seed, 'side', i, total(sq, i), 'step', steps, 'phase', sq.phase); process.exit(1) }
  }
}
console.log('ok')
// render-style queries while a response window is open must not disturb the game
import { unitMaxVit, unitStats } from '../src/squad/query'
for (let seed = 1; seed < 30; seed++) {
  const rng = new RNG(seed); const t = [autoTeam(rng), autoTeam(rng)]
  const sq = createSquad({ teams: [t[0], t[1]], decks: [squadDeck(t[0], rng), squadDeck(t[1], rng)], seed, human: [true, true], logging: false })
  const ai = new RNG(seed); let steps = 0
  while (sq.phase !== 'over' && steps++ < 3000) {
    if (sq.cur) for (const s of sq.sides) for (const u of s.units) { unitStats(sq, u); unitMaxVit(sq, u) }
    squadAI(sq, ai)
    if (!sq.cur) for (const i of [0, 1] as const) if (total(sq, i) !== 40) { console.log('LEAK2 seed', seed, i, total(sq, i)); process.exit(1) }
  }
}
console.log('ok2')
