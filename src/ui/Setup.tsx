import { useMemo, useState } from 'react'
import { autoDeck, CARDS, DEFAULT_RULES, deckableCards, listChampions, RNG, validateDeck, type CardDef, type ChampDef, type Section, type Stat } from '../engine'
import { CardView, ChampView } from './CardView'

export interface Side { champ: string | null; deck: string[] }
export interface MatchConfig { mode: 'hotseat' | 'ai'; sides: [Side, Side]; seed: number }

const SECTIONS: Section[] = ['mvnt', 'prep', 'eqip', 'cons', 'arena', 'boon']
const STATS: Stat[] = ['STR', 'DEX', 'MND', 'SPR', 'CHR']

export function DeckBuilder({ side, set, label, size = DEFAULT_RULES.deckSize, champs, onAuto }: { side: { deck: string[] }; set: (s: any) => void; label: string; size?: number; champs: ChampDef[]; onAuto: () => string[] }) {
  const [sec, setSec] = useState<'all' | Section>('all')
  const [cost, setCost] = useState<'all' | string>('all')
  const [req, setReq] = useState<'all' | 'Basic' | Stat>('all')
  const [q, setQ] = useState('')
  const [castable, setCastable] = useState(true)
  const pool = useMemo(() => deckableCards(), [])
  const count = (id: string) => side.deck.filter(d => d === id).length
  const usable = (c: CardDef) => {
    if (!champs.length || !c.req) return true
    const entries = Object.entries(c.req.stats ?? {})
    if (!entries.length) return true
    return champs.some(ch => { const s = ch.data.stats as Record<string, number>; return c.req!.mode === 'any' ? entries.some(([k, v]) => s[k] >= (v as number)) : entries.every(([k, v]) => s[k] >= (v as number)) })
  }
  const shown = pool.filter(c =>
    (sec === 'all' || c.section === sec) && (cost === 'all' || String(c.cost) === cost) &&
    (req === 'all' || (req === 'Basic' ? !c.req || !Object.keys(c.req.stats ?? {}).length : !!c.req?.stats?.[req])) &&
    (!q || c.name.toLowerCase().includes(q.toLowerCase())) && (!castable || usable(c)))
  const errs = validateDeck(side.deck, { ...DEFAULT_RULES, deckSize: size })
  const add = (c: CardDef) => { if (count(c.id) < Math.min(c.copies || DEFAULT_RULES.maxCopies, DEFAULT_RULES.maxCopies) && side.deck.length < size) set({ ...side, deck: [...side.deck, c.id] }) }
  const remove = (id: string) => { const i = side.deck.indexOf(id); if (i >= 0) set({ ...side, deck: side.deck.filter((_, j) => j !== i) }) }
  const grouped = [...new Set(side.deck)].map(id => CARDS[id]).sort((a, b) => a.section.localeCompare(b.section) || a.name.localeCompare(b.name))
  return (
    <div className="builder">
      <div className="filters">
        <b>{label} deck</b>
        <select value={sec} onChange={e => setSec(e.target.value as any)}><option value="all">All sections</option>{SECTIONS.map(s => <option key={s}>{s}</option>)}</select>
        <select value={cost} onChange={e => setCost(e.target.value)}><option value="all">Any cost</option>{['0', '1', '2', '3', '4', '5', 'X'].map(c => <option key={c}>{c}</option>)}</select>
        <select value={req} onChange={e => setReq(e.target.value as any)}><option value="all">Any requirement</option><option>Basic</option>{STATS.map(s => <option key={s}>{s}</option>)}</select>
        <input placeholder="Search name…" value={q} onChange={e => setQ(e.target.value)} />
        <label><input type="checkbox" checked={castable} onChange={e => setCastable(e.target.checked)} /> only cards my champion(s) can use</label>
        <button disabled={!champs.length} onClick={() => set({ ...side, deck: onAuto() })}>Auto-build</button>
        <button onClick={() => set({ ...side, deck: [] })}>Clear</button>
      </div>
      <div className="builder-cols">
        <div className="pool">
          {shown.map(c => <div key={c.id} className="poolcard"><CardView def={c} small onClick={() => add(c)} /><span className="copies">{count(c.id)}/{Math.min(c.copies || 2, DEFAULT_RULES.maxCopies)}</span></div>)}
          {!shown.length && <p>No cards match these filters.</p>}
        </div>
        <div className="decklist">
          <div className={errs.length ? 'bad' : 'good'}>{side.deck.length}/{size} cards {errs.length ? '— ' + errs[0] : '— valid'}</div>
          {grouped.map(c => <div key={c.id} className={`deckrow sec-${c.section}`} onClick={() => remove(c.id)} title="Click to remove one copy"><span>{c.cost}</span> {c.name} <b>×{count(c.id)}</b></div>)}
        </div>
      </div>
    </div>
  )
}

export function Setup({ onStart }: { onStart: (c: MatchConfig) => void }) {
  const [mode, setMode] = useState<'hotseat' | 'ai'>('ai')
  const [sides, setSides] = useState<[Side, Side]>([{ champ: null, deck: [] }, { champ: null, deck: [] }])
  const [tab, setTab] = useState<0 | 1>(0)
  const [tier, setTier] = useState<'all' | string>('all')
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6))
  const champs = useMemo(() => listChampions().sort((a, b) => a.tier - b.tier || a.id.localeCompare(b.id)), [])
  const setSide = (i: 0 | 1, s: Side) => setSides(p => (i === 0 ? [s, p[1]] : [p[0], s]))
  const pick = (c: ChampDef) => { const rng = new RNG(Date.now() % 2 ** 30); setSide(tab, { champ: c.id, deck: autoDeck(c, rng, DEFAULT_RULES) }) }
  const ready = sides.every(s => s.champ && validateDeck(s.deck, DEFAULT_RULES).length === 0)
  const shownChamps = champs.filter(c => tier === 'all' || String(c.tier) === tier)
  const name = (i: 0 | 1) => (i === 1 && mode === 'ai' ? 'AI opponent' : `Player ${i + 1}`)
  return (
    <div className="setup">
      <h1>Battle Tendency</h1>
      <div className="row">
        <label>Mode <select value={mode} onChange={e => setMode(e.target.value as any)}><option value="ai">Player vs AI</option><option value="hotseat">Hot-seat (2 players)</option></select></label>
        <label>Seed <input type="number" value={seed} onChange={e => setSeed(Number(e.target.value))} /></label>
        <button onClick={() => setSeed(Math.floor(Math.random() * 1e6))}>Random seed</button>
        <button className="primary" disabled={!ready} onClick={() => onStart({ mode, sides, seed })}>Start match</button>
        {!ready && <span className="hint">Pick both champions and give each a valid 30-card deck (picking a champion auto-builds one).</span>}
      </div>
      <div className="tabs">{([0, 1] as const).map(i => <button key={i} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>{name(i)}: {sides[i].champ ?? 'choose champion'}</button>)}</div>
      <div className="row"><b>Champion</b> <select value={tier} onChange={e => setTier(e.target.value)}><option value="all">All tiers</option>{[1, 2, 3, 4, 5].map(t => <option key={t}>{t}</option>)}</select></div>
      <div className="champgrid">{shownChamps.map(c => <ChampView key={c.id} champ={c} selected={sides[tab].champ === c.id} onClick={() => pick(c)} />)}</div>
      <DeckBuilder side={sides[tab]} set={s => setSide(tab, s)} label={name(tab)} champs={champs.filter(c => c.id === sides[tab].champ)} onAuto={() => { const c = champs.find(c => c.id === sides[tab].champ); return c ? autoDeck(c, new RNG(Date.now() % 2 ** 30), DEFAULT_RULES) : [] }} />
    </div>
  )
}
