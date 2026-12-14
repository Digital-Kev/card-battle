import { RNG } from '../src/engine'
import { autoTeam, createSquad, squadDeck } from '../src/squad/squad'
import { squadAI } from '../src/squad/ai'
const N = Number(process.argv[2] ?? 100)
let t = 0, caps = 0, w0 = 0, fw = 0, turns: number[] = []
const t0 = Date.now()
for (let g = 1; g <= N; g++) {
  const rng = new RNG(g * 7 + 1)
  const teams = [autoTeam(rng), autoTeam(rng)]
  const decks = [squadDeck(teams[0], rng), squadDeck(teams[1], rng)] as [string[], string[]]
  const sq = createSquad({ teams: [teams[0], teams[1]], decks, seed: g, human: [false, false], logging: false })
  const fs0 = sq.active; const a = new RNG(g + 99); let n = 0
  while (sq.phase !== 'over' && n++ < 6000) if (!squadAI(sq, a)) throw new Error('stuck ' + sq.phase)
  if (sq.phase !== 'over') throw new Error('no end')
  turns.push(sq.turn); if (sq.endReason === 'turnCap') caps++; if (sq.winner === 0) w0++; if (sq.winner === fs0) fw++
}
turns.sort((x, y) => x - y)
console.log({ N, avgTurns: turns.reduce((x, y) => x + y) / N, median: turns[N >> 1], p90: turns[Math.floor(N * .9)], capShare: caps / N, seat0Win: w0 / N, firstWin: fw / N, secs: (Date.now() - t0) / 1000 })
