// Champion VIT auto-tuner: iterates tier-matched greedy-vs-greedy sims and nudges VIT (in steps of 5) of NEW champions only.
// Master champions are never touched. Output: data/tuning.json  { name: { vit, base, rate } }, consumed by gen_new_content.mjs.
import fs from 'node:fs'
import { autoDeck, CHAMPIONS, deckableCards, listChampions, makeRules, RNG, type ChampDef } from '../src/engine'
import { playMatch } from '../src/engine/play'
import { greedyAI } from '../src/ai/greedy'
const ITER = Number(process.argv[2] ?? 8), GAMES = Number(process.argv[3] ?? 12000), CAP = 40
const rules = makeRules({}); const pool = deckableCards(); const champs = listChampions()
let prev: any = {}; try { prev = JSON.parse(fs.readFileSync('data/tuning.json', 'utf8')) } catch {}
const base: Record<string, number> = {}
for (const c of champs) if (c.isNew) base[c.id] = prev[c.id]?.base ?? c.data.stats.VIT
const tiers = new Map<number, ChampDef[]>(); for (const c of champs) { const a = tiers.get(c.tier) ?? []; a.push(c); tiers.set(c.tier, a) }
const ft = [...tiers.entries()].filter(([, v]) => v.length >= 2).map(([t]) => t)
let last: Record<string, number> = {}
for (let it = 0; it < ITER; it++) {
  const rng = new RNG(1000 + it); const st: Record<string, [number, number]> = {}
  for (let g = 0; g < GAMES; g++) {
    const list = tiers.get(rng.pick(ft))!; const A = rng.pick(list); let B: ChampDef; do { B = rng.pick(list) } while (B === A)
    const decks: [string[], string[]] = [autoDeck(A, rng, rules, pool), autoDeck(B, rng, rules, pool)]
    const w = playMatch({ champions: [A, B], decks, seed: rng.int(2 ** 30), rules: {} }, [greedyAI, greedyAI], rng.int(2 ** 30)).winner!
    for (const [i, c] of [A, B].entries()) { const s = (st[c.id] ??= [0, 0]); s[1]++; if (w === i) s[0]++ }
  }
  let out = 0
  for (const c of champs) {
    if (!c.isNew) continue
    const [w, n] = st[c.id]; const r = w / n; last[c.id] = r
    if (r >= 0.47 && r <= 0.53) continue
    out++
    const raw = (0.5 - r) * (it < 2 ? 70 : 40)      // +VIT when losing
    const step = Math.round(raw / 5) * 5
    const v = Math.max(base[c.id] - CAP, Math.min(base[c.id] + CAP, c.data.stats.VIT + step))
    if (v < 10) continue
    c.data.stats.VIT = Math.max(10, v)
  }
  console.log(`iter ${it}: ${out} champions outside 47-53%`)
}
const tuning: Record<string, { vit: number; base: number; rate: number }> = {}
for (const c of champs) if (c.isNew && c.data.stats.VIT !== base[c.id]) tuning[c.id] = { vit: c.data.stats.VIT, base: base[c.id], rate: +last[c.id].toFixed(3) }
fs.writeFileSync('data/tuning.json', JSON.stringify(tuning, null, 1)); console.log(Object.keys(tuning).length, 'champions tuned')
