import { useMemo, useState } from 'react'
import { CARDS, DEFAULT_RULES, RNG, listChampions, type ChampDef } from '../engine'
import { autoTeam, squadDeck, validateTeam } from '../squad/squad'
import { ChampCard } from './CardView'
import { DeckBuilder } from './Setup'

export interface SquadConfig { mode: 'ai' | 'hotseat'; teams: [string[], string[]]; decks: [string[], string[]]; seed: number }

const R = DEFAULT_RULES
const byId = (id: string): ChampDef => listChampions().find(c => c.id === id)!
const rngNow = () => new RNG((Date.now() ^ Math.floor(Math.random() * 1e9)) % 2 ** 30)

export function SquadSetup({ onStart, onBack }: { onStart: (c: SquadConfig) => void; onBack: () => void }) {
  const [mode, setMode] = useState<'ai' | 'hotseat'>('ai')
  const init = useMemo(() => { const r = rngNow(); const t = [autoTeam(r), autoTeam(r)]; return { teams: t.map(x => x.map(c => c.id)) as [string[], string[]], decks: [squadDeck(t[0], r), squadDeck(t[1], r)] as [string[], string[]] } }, [])
  const [teams, setTeams] = useState<[string[], string[]]>(init.teams)
  const [decks, setDecks] = useState<[string[], string[]]>(init.decks)
  const [tab, setTab] = useState<0 | 1>(0)
  const [tier, setTier] = useState('all')
  const [q, setQ] = useState('')
  const [editDeck, setEditDeck] = useState(false)
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6))
  const pool = useMemo(() => listChampions().sort((a, b) => a.tier - b.tier || a.id.localeCompare(b.id)), [])
  const team = teams[tab].map(byId)
  const used = team.reduce((n, c) => n + c.tier, 0)
  const setTeam = (i: 0 | 1, ids: string[], rebuild = true) => {
    setTeams(p => (i === 0 ? [ids, p[1]] : [p[0], ids]))
    if (rebuild && ids.length === R.squadTeamSize) setDecks(p => { const d = squadDeck(ids.map(byId), rngNow()); return i === 0 ? [d, p[1]] : [p[0], d] })
  }
  const add = (c: ChampDef) => {
    const cur = teams[tab]
    if (cur.includes(c.id)) { setTeam(tab, cur.filter(x => x !== c.id), false); return }
    if (cur.length >= R.squadTeamSize || used + c.tier > R.squadTierBudget) return
    setTeam(tab, [...cur, c.id])
  }
  const move = (i: number, d: number) => { const a = [...teams[tab]]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setTeam(tab, a, false) }
  const draft = () => { const r = rngNow(); const t = autoTeam(r); setTeam(tab, t.map(c => c.id)) }
  const errs = ([0, 1] as const).map(i => validateTeam(teams[i].map(byId)).concat(decks[i].length === R.squadDeckSize ? [] : [`Deck needs ${R.squadDeckSize} cards`]))
  const ready = errs.every(e => e.length === 0)
  const label = (i: 0 | 1) => (i === 1 && mode === 'ai' ? 'AI opponent' : `Player ${i + 1}`)
  const shown = pool.filter(c => (tier === 'all' || String(c.tier) === tier) && (!q || c.id.toLowerCase().includes(q.toLowerCase())))
  const counts: Record<string, number> = {}
  for (const id of decks[tab]) { const s = CARDS[id].section; counts[s] = (counts[s] ?? 0) + 1 }

  return (
    <div className="setup">
      <div className="row"><button onClick={onBack}>← Menu</button><h1 style={{ margin: 0 }}>Build your squads</h1></div>
      <p className="hint" style={{ margin: '4px 0' }}>Each side fields <b>5 champions</b> with a combined tier of at most <b>{R.squadTierBudget}</b>. The first two stand in the <b>front row</b>, the other three behind them. Your team shares one 40-card deck.</p>
      <div className="row">
        <label>Mode <select value={mode} onChange={e => setMode(e.target.value as 'ai' | 'hotseat')}><option value="ai">Player vs AI</option><option value="hotseat">Pass-and-play (2 players, one device)</option></select></label>
        <label>Seed <input type="number" value={seed} onChange={e => setSeed(Number(e.target.value))} /></label>
        <button className="primary big" disabled={!ready} onClick={() => onStart({ mode, teams, decks, seed })}>⚔ Start battle</button>
        {!ready && <span className="bad">{errs.flat()[0]}</span>}
      </div>
      <div className="tabs">{([0, 1] as const).map(i => <button key={i} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>{label(i)} — tier {teams[i].map(byId).reduce((n, c) => n + c.tier, 0)}/{R.squadTierBudget} {errs[i].length ? '⚠' : '✔'}</button>)}</div>
      <div className="teamrow">
        {Array.from({ length: R.squadTeamSize }, (_, i) => {
          const c = team[i]
          return (
            <div key={i} className={`slot${i < R.squadFrontRow ? ' frontslot' : ''}`}>
              <div className="slotlabel">{i < R.squadFrontRow ? 'FRONT' : 'BACK'}</div>
              {c ? <><ChampCard champ={c} size="unit" onClick={() => add(c)} />
                <div className="slotbtns"><button onClick={() => move(i, -1)}>◀</button><button onClick={() => move(i, 1)}>▶</button></div></>
                : <div className="emptyslot">pick a champion</div>}
            </div>
          )
        })}
      </div>
      <div className="row">
        <button onClick={draft}>🎲 Random squad</button>
        <button onClick={() => setTeam(tab, [], false)}>Clear</button>
        <button onClick={() => setDecks(p => { const d = squadDeck(team, rngNow()); return tab === 0 ? [d, p[1]] : [p[0], d] })} disabled={team.length !== R.squadTeamSize}>♻ Rebuild shared deck</button>
        <button onClick={() => setEditDeck(v => !v)}>{editDeck ? 'Hide deck editor' : '✎ Edit deck'}</button>
        <span className="hint">Deck: {Object.entries(counts).map(([s, n]) => `${n} ${s}`).join(' · ')}</span>
      </div>
      <div className="row"><b>Champions</b>
        <select value={tier} onChange={e => setTier(e.target.value)}><option value="all">All tiers</option>{[1, 2, 3, 4, 5].map(t => <option key={t}>{t}</option>)}</select>
        <input placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} />
        <span className="hint">tap to add / remove · tier is the big number top-left</span></div>
      <div className="champgrid">{shown.map(c => <ChampCard key={c.id} champ={c} size="unit" selected={teams[tab].includes(c.id)} dim={!teams[tab].includes(c.id) && (teams[tab].length >= R.squadTeamSize || used + c.tier > R.squadTierBudget)} onClick={() => add(c)} />)}</div>
      {editDeck && <DeckBuilder side={{ deck: decks[tab] }} set={s => setDecks(p => (tab === 0 ? [s.deck, p[1]] : [p[0], s.deck]))} label={label(tab)} size={R.squadDeckSize} champs={team} onAuto={() => squadDeck(team, rngNow())} />}
    </div>
  )
}
