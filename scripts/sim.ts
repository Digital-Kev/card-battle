// Balance simulator:  npm run sim -- --games 10000 [--seed 1] [--pool all|master] [--rules '{"drawPerTurn":1}'] [--out reports/balance.md]
// Three AI pairings (greedy-greedy, greedy-random, random-random), `games` seeded matches each.
// Champion win rates come from greedy-vs-greedy ("mirror skill") with champions sampled from the SAME tier, random seat order and
// random auto-built decks. Cross-tier play is not measured: tier 3 (VIT 60) cannot reach 45% against tier 5 (VIT 120) by design.
import fs from 'node:fs'
import { autoDeck, CARDS, CHAMPIONS, DEFAULT_RULES, deckableCards, listChampions, makeRules, RNG, type CardDef, type ChampDef, type RulesConfig } from '../src/engine'
import { playMatch } from '../src/engine/play'
import { greedyAI } from '../src/ai/greedy'
import { randomAI, type AI } from '../src/ai/random'

const argv = process.argv.slice(2)
const arg = (k: string, d: string) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d }
const GAMES = Number(arg('games', '10000'))
const SEED = Number(arg('seed', '1'))
const POOL = arg('pool', 'all')
const OUT = arg('out', 'reports/balance.md')
const rulesOver = JSON.parse(arg('rules', '{}'))
const rules: RulesConfig = makeRules(rulesOver)
const QUIET = argv.includes('--quiet')

const pool: CardDef[] = deckableCards().filter(c => POOL === 'all' || !c.isNew)
const champs: ChampDef[] = listChampions().filter(c => POOL === 'all' || !c.isNew)
const tiers = new Map<number, ChampDef[]>()
for (const c of champs) { const a = tiers.get(c.tier) ?? []; a.push(c); tiers.set(c.tier, a) }
const fightableTiers = [...tiers.entries()].filter(([, v]) => v.length >= 2).map(([t]) => t)

interface Agg { games: number; wins: number }
const champStats: Record<string, Agg> = {}
const cardStats: Record<string, { inDeck: number; played: number; plays: number; winWhenPlayed: number; winWhenNot: number; notPlayed: number }> = {}
const reasonCount: Record<string, number> = {}
const turnsPerMatch: Record<string, number[]> = {}
const roundsPerMatch: Record<string, number[]> = {}
const seatWins: Record<string, [number, number]> = {}
const pairingResult: Record<string, { a: number; b: number }> = {}
const matchLenHist: Record<string, number> = {}

function ensureCard(id: string) { return (cardStats[id] ??= { inDeck: 0, played: 0, plays: 0, winWhenPlayed: 0, winWhenNot: 0, notPlayed: 0 }) }

function run(label: string, ai0: AI, ai1: AI, track: boolean, tierMatched: boolean): void {
  const rng = new RNG(SEED * 1000003 + label.length * 7919)
  turnsPerMatch[label] = []; roundsPerMatch[label] = []; seatWins[label] = [0, 0]; pairingResult[label] = { a: 0, b: 0 }
  const t0 = Date.now()
  for (let g = 0; g < GAMES; g++) {
    let A: ChampDef, B: ChampDef
    if (tierMatched) {
      const tier = rng.pick(fightableTiers); const list = tiers.get(tier)!
      A = rng.pick(list); do { B = rng.pick(list) } while (B === A)
    } else { A = rng.pick(champs); B = rng.pick(champs) }
    const decks: [string[], string[]] = [autoDeck(A, rng, rules, pool), autoDeck(B, rng, rules, pool)]
    const s = playMatch({ champions: [A, B], decks, seed: rng.int(2 ** 30), rules: rulesOver }, [ai0, ai1], rng.int(2 ** 30))
    const w = s.winner!
    seatWins[label][w]++
    turnsPerMatch[label].push(s.turn); roundsPerMatch[label].push(s.roundLog.length)
    if (w === 0) pairingResult[label].a++; else pairingResult[label].b++
    if (!track) continue
    const names = [A, B]
    for (let i = 0; i < 2; i++) {
      const cs = (champStats[names[i].id] ??= { games: 0, wins: 0 }); cs.games++; if (w === i) cs.wins++
      const played = s.playedStats[i]
      const uniq = new Set(decks[i])
      for (const id of uniq) {
        const c = ensureCard(id); c.inDeck++
        if (played[id]) { c.played++; if (w === i) c.winWhenPlayed++ } else { c.notPlayed++; if (w === i) c.winWhenNot++ }
      }
      for (const [id, n] of Object.entries(played)) ensureCard(id).plays += n
    }
    for (const r of s.roundLog) reasonCount[r.reason] = (reasonCount[r.reason] ?? 0) + 1
    const bucket = Math.min(200, Math.floor(s.turn / 10) * 10); matchLenHist[bucket] = (matchLenHist[bucket] ?? 0) + 1
  }
  if (!QUIET) console.log(`${label}: ${GAMES} games in ${((Date.now() - t0) / 1000).toFixed(1)}s`)
}

run('greedy vs greedy (tier-matched)', greedyAI, greedyAI, true, true)
const gg = { turns: [...turnsPerMatch['greedy vs greedy (tier-matched)']], rounds: [...roundsPerMatch['greedy vs greedy (tier-matched)']] }
run('greedy vs random', greedyAI, randomAI, false, false)
run('random vs random', randomAI, randomAI, false, false)

const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)
const pct = (x: number) => (100 * x).toFixed(1) + '%'
/** 95% Wilson interval */
function ci(w: number, n: number): [number, number] {
  if (!n) return [0, 1]
  const p = w / n, z = 1.96, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
  return [(c - m) / d, (c + m) / d]
}

const L: string[] = []
L.push('# Balance report', '')
L.push(`Generated by \`npm run sim\` — ${GAMES.toLocaleString()} seeded matches per pairing (seed ${SEED}), card pool: **${POOL === 'all' ? 'master + new cards' : 'master cards only'}**.`, '')
L.push('Rules in force (differences from `DEFAULT_RULES`):', '', '```json', JSON.stringify(rulesOver, null, 1), '```', '')
L.push('## How to read this', '',
  '* **Matchup** = AI pairing. Champion win rates are measured *greedy vs greedy* ("mirror skill") with both champions sampled from the **same tier**, random seats, and a freshly auto-built 30-card deck for each side per game. Cross-tier matches are not used: a tier-3 champion (VIT 60) is designed to be weaker than a tier-5 one (VIT 120).',
  '* Decks are built by `autoDeck` (castable cards only, one loadout style: bare-handed or melee). This is a proxy for a human deck builder, not an optimal one.',
  '* 45–55% is the target band. With ~' + Math.round(2 * GAMES / Math.max(1, champs.length)) + ' games per champion the 95% interval is about ±' + (100 * 1.96 * 0.5 / Math.sqrt(2 * GAMES / Math.max(1, champs.length))).toFixed(1) + ' points, so a rate outside the band is only a *significant* finding when its interval excludes the band (marked 🔴).', '')

L.push('## AI pairings', '', '| Pairing | Seat-0 win rate | Avg turns / match | Avg rounds / match |', '|---|---|---|---|')
for (const k of Object.keys(pairingResult)) L.push(`| ${k} | ${pct(pairingResult[k].a / GAMES)} | ${avg(turnsPerMatch[k]).toFixed(1)} | ${avg(roundsPerMatch[k]).toFixed(2)} |`)
const grWin = pairingResult['greedy vs random'].a / GAMES
L.push('', `Sanity check: the greedy AI beats the random AI in **${pct(grWin)}** of matches (it should win clearly more than half).`, '')

const totalRounds = Object.values(reasonCount).reduce((a, b) => a + b, 0)
L.push('## How rounds end (greedy vs greedy)', '', '| Reason | Rounds | Share |', '|---|---|---|')
for (const [k, v] of Object.entries(reasonCount).sort((a, b) => b[1] - a[1])) L.push(`| ${k} | ${v} | ${pct(v / totalRounds)} |`)
const cap = (reasonCount['turnCap'] ?? 0) / totalRounds
L.push('', cap > 0.1 ? `⚠️ ${pct(cap)} of rounds end at the turn cap, so those results partly measure the tiebreak (higher VIT%), not the cards.` : `Only ${pct(cap)} of rounds hit the turn cap, so results mostly reflect actual knock-outs.`, '')
L.push(`Average match length: **${avg(gg.turns).toFixed(1)} turns** (both players' turns), **${avg(gg.rounds).toFixed(2)} rounds**.`, '')

// champions
const rows = Object.entries(champStats).map(([name, a]) => ({ name, ...a, rate: a.wins / a.games, ci: ci(a.wins, a.games), tier: CHAMPIONS[name].tier, isNew: CHAMPIONS[name].isNew }))
L.push('## Champion win rates (greedy vs greedy, same tier)', '', '| Champion | Tier | Games | Win rate | 95% CI | Band |', '|---|---|---|---|---|---|')
let outside = 0, sigOutside = 0
for (const r of rows.sort((a, b) => a.tier - b.tier || b.rate - a.rate)) {
  const inBand = r.rate >= 0.45 && r.rate <= 0.55
  const sig = r.ci[0] > 0.55 || r.ci[1] < 0.45
  if (!inBand) outside++
  if (sig) sigOutside++
  L.push(`| ${r.name}${r.isNew ? ' *(new)*' : ''} | ${r.tier} | ${r.games} | ${pct(r.rate)} | ${pct(r.ci[0])}–${pct(r.ci[1])} | ${inBand ? '✓' : sig ? '🔴 outside (significant)' : '⚠️ outside (noise-level)'} |`)
}
L.push('', `${rows.length - outside} of ${rows.length} champions are inside 45–55%; ${sigOutside} are outside with statistical significance.`, '')
L.push('### Per tier', '', '| Tier | Champions | Win-rate spread (min – max) |', '|---|---|---|')
for (const t of [...tiers.keys()].sort()) { const rr = rows.filter(r => r.tier === t); if (rr.length) L.push(`| ${t} | ${rr.length} | ${pct(Math.min(...rr.map(r => r.rate)))} – ${pct(Math.max(...rr.map(r => r.rate)))} |`) }

// cards
const cr = Object.entries(cardStats).map(([id, c]) => ({ id, ...c, playRate: c.inDeck ? c.played / c.inDeck : 0, wwp: c.played ? c.winWhenPlayed / c.played : 0, wwn: c.notPlayed ? c.winWhenNot / c.notPlayed : 0, isNew: CARDS[id].isNew }))
const withEnough = cr.filter(c => c.played >= 100)
L.push('', '## Card usage', '', '"Played rate" = share of games where the card was in a deck and got played at least once. "Win rate when played" is the match win rate of the player who played it (correlation, not causation: strong decks play more cards).', '')
const tbl = (title: string, list: typeof cr) => {
  L.push(`### ${title}`, '', '| Card | Section | Decks | Played rate | Total plays | Win rate when played | Win rate when not played |', '|---|---|---|---|---|---|---|')
  for (const c of list) L.push(`| ${CARDS[c.id].name}${c.isNew ? ' *(new)*' : ''} | ${CARDS[c.id].section} | ${c.inDeck} | ${pct(c.playRate)} | ${c.plays} | ${pct(c.wwp)} | ${pct(c.wwn)} |`)
  L.push('')
}
const byPlays = [...cr].sort((a, b) => b.plays - a.plays)
tbl('Most played (by total plays)', byPlays.slice(0, 15))
tbl('Least played (cards in at least 100 decks, by play rate)', [...cr].filter(c => c.inDeck >= 100).sort((a, b) => a.playRate - b.playRate).slice(0, 15))
tbl('Highest win rate when played (min 100 plays)', [...withEnough].sort((a, b) => b.wwp - a.wwp).slice(0, 12))
tbl('Lowest win rate when played (min 100 plays)', [...withEnough].sort((a, b) => a.wwp - b.wwp).slice(0, 12))
const newRows = cr.filter(c => c.isNew).sort((a, b) => b.wwp - a.wwp)
if (newRows.length) tbl('New cards', newRows)
L.push('<details><summary>All cards</summary>', '')
L.push('| Card | Section | Decks | Played rate | Plays | Win rate when played |', '|---|---|---|---|---|---|')
for (const c of [...cr].sort((a, b) => CARDS[a.id].section.localeCompare(CARDS[b.id].section) || CARDS[a.id].name.localeCompare(CARDS[b.id].name))) L.push(`| ${CARDS[c.id].name} | ${CARDS[c.id].section} | ${c.inDeck} | ${pct(c.playRate)} | ${c.plays} | ${pct(c.wwp)} |`)
L.push('', '</details>', '')
fs.mkdirSync('reports', { recursive: true })
fs.writeFileSync(OUT, L.join('\n'))
// machine-readable summary for the card-balance test
fs.writeFileSync(OUT.replace(/\.md$/, '.json'), JSON.stringify({ games: GAMES, seed: SEED, pool: POOL, champions: rows, cards: cr, reasons: reasonCount, greedyVsRandom: grWin, avgTurns: avg(gg.turns), capShare: cap }, null, 1))
if (!QUIET) console.log(`wrote ${OUT}; ${rows.length - outside}/${rows.length} champions in band; greedy beats random ${pct(grWin)}; turn-cap share ${pct(cap)}`)
void DEFAULT_RULES
