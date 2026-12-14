import { useEffect, useMemo, useRef, useState } from 'react'
import { applyAction, getLegalActions, maxVit, newGame, RNG, type Action, type GameState, type PlayerState } from '../engine'
import { greedyAI } from '../ai/greedy'
import { CardView, ChampView } from './CardView'
import type { MatchConfig } from './Setup'

const label = (s: GameState, a: Action): string => {
  const find = (uid: string) => [...s.players[0].hand, ...s.players[1].hand].find(c => c.uid === uid)?.def.name ?? uid
  switch (a.type) {
    case 'play': return `${find(a.uid)}${a.x !== undefined ? ` (X=${a.x})` : ''}${a.grip ? ` (${a.grip}H grip)` : ''}${a.choice !== undefined ? ` (option ${a.choice + 1})` : ''}`
    case 'react': return `React: ${find(a.uid)}${a.x !== undefined ? ` (X=${a.x})` : ''}`
    default: return a.type
  }
}

function Zone({ p, s, onCard }: { p: PlayerState; s: GameState; onCard?: (uid: string) => void }) {
  const mv = maxVit(s, p)
  const pct = Math.max(0, Math.min(100, (100 * p.vit) / mv))
  const all = [...p.equipped, ...p.perpetuals, ...(p.arena ? [p.arena] : []), ...p.boons, ...p.cons, ...p.setPrep]
  return (
    <div className="zone">
      <div className="zhead">
        <b>{p.name}</b> — {p.champ.id} <span className="pill">Rounds won {p.roundWins}</span>
      </div>
      <div className="vitbar"><div style={{ width: pct + '%' }} className={pct < 30 ? 'low' : ''} /><span>VIT {p.vit}/{mv}</span></div>
      <div className="pills">
        <span className="pill mp">Movement {p.mp}</span>
        {p.blood > 0 && <span className="pill bad">Blood Loss {p.blood}</span>}
        {p.poisoned && <span className="pill bad">Poisoned</span>}
        {p.disengaged && <span className="pill">Disengaged</span>}
        {p.timed.length > 0 && <span className="pill">{p.timed.length} timed mod(s)</span>}
        <span className="pill">Deck {p.deck.length}</span><span className="pill">Discard {p.discard.length}</span><span className="pill">Hand {p.hand.length}</span>
      </div>
      <div className="inplay">{all.map(c => <CardView key={c.uid} def={c.def} small onClick={() => onCard?.(c.uid)} title={`${c.def.name} (in play)`} />)}</div>
    </div>
  )
}

export function Game({ cfg, onExit }: { cfg: MatchConfig; onExit: () => void }) {
  const ref = useRef<GameState | undefined>(undefined)
  if (!ref.current) {
    ref.current = newGame({ champions: [cfg.sides[0].champ!, cfg.sides[1].champ!], decks: [cfg.sides[0].deck, cfg.sides[1].deck], seed: cfg.seed, logging: true, names: ['Player 1', cfg.mode === 'ai' ? 'AI' : 'Player 2'] })
  }
  const s = ref.current!
  const [, setV] = useState(0)
  const bump = () => setV(v => v + 1)
  const aiRng = useRef(new RNG(cfg.seed + 17))
  const [revealed, setRevealed] = useState<number>(0)
  const [menu, setMenu] = useState<{ uid: string; acts: Action[] } | null>(null)
  const [msg, setMsg] = useState('')
  const logEnd = useRef<HTMLDivElement>(null)
  const isAI = (i: number) => cfg.mode === 'ai' && i === 1

  const act = (a: Action) => { const r = applyAction(s, a); if (!r.ok) setMsg(r.error ?? 'Illegal action'); else setMsg(''); setMenu(null); bump() }

  // AI turns
  useEffect(() => {
    if (s.phase === 'over' || !isAI(s.toAct)) return
    const t = setTimeout(() => { const a = greedyAI(s, aiRng.current); act(a) }, 550)
    return () => clearTimeout(t)
  })
  useEffect(() => { logEnd.current?.scrollIntoView({ block: 'end' }) })

  const viewer = cfg.mode === 'ai' ? 0 : s.toAct
  const curtain = cfg.mode === 'hotseat' && s.phase !== 'over' && revealed !== s.toAct
  const me = s.players[viewer], opp = s.players[viewer === 0 ? 1 : 0]
  const myTurnToAct = s.toAct === viewer && s.phase !== 'over'
  const legal = useMemo(() => (myTurnToAct ? getLegalActions(s) : []), [s.turn, s.toAct, s.phase, s.pending, me.hand.length, me.mp, me.vit, opp.vit, myTurnToAct, s.players[0].equipped.length, s.players[1].equipped.length])  // eslint-disable-line
  const playsFor = (uid: string) => legal.filter(a => (a.type === 'play' || a.type === 'react' || a.type === 'reactSet') && a.uid === uid)
  const tryPlay = (uid: string) => {
    if (s.phase === 'discard') { const d = legal.find(a => a.type === 'discard' && a.uid === uid); if (d) act(d); return }
    const acts = playsFor(uid)
    if (!acts.length) { setMsg('That card cannot be played right now (check Movement, requirement, loadout and phase).'); return }
    if (acts.length === 1) act(acts[0]); else setMenu({ uid, acts })
  }
  const pend = s.pending
  const endTurn = legal.find(a => a.type === 'endTurn')
  const pass = legal.find(a => a.type === 'pass')
  const specialty = legal.find(a => a.type === 'specialty')
  const reacts = legal.filter(a => a.type === 'react' || a.type === 'reactSet')

  return (
    <div className="game">
      {curtain && <div className="curtain" onClick={() => setRevealed(s.toAct)}><h2>Pass to {s.players[s.toAct].name}</h2><p>Click to reveal their hand</p></div>}
      <div className="board">
        <div className="topbar">
          <button onClick={onExit}>← Menu</button>
          <span>Round {s.round} · turn {s.roundTurn} · {s.players[s.active].name}'s turn</span>
          <span className="hint">{msg}</span>
        </div>
        <Zone p={opp} s={s} />
        <div className="ohand">{opp.hand.map(c => <div key={c.uid} className="cardback" />)}</div>
        <div className="dropzone" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const u = e.dataTransfer.getData('text/plain'); if (u) tryPlay(u) }}>
          {s.phase === 'over' && <div className="winner">{s.players[s.winner ?? 0].name} wins the match ({s.players[0].roundWins}–{s.players[1].roundWins})</div>}
          {s.phase === 'respond' && pend && (
            <div className="respond">
              <b>{s.players[pend.attacker].name} attacks with {pend.card.name}</b> — {pend.raw} damage ({pend.breakdown.join(', ')}){pend.reach ? ' · Reach' : ''}
              {myTurnToAct && <div>Defend: drag a Preparation card here, or choose: {reacts.map((a, i) => <button key={i} onClick={() => act(a)}>{label(s, a)}</button>)} {pass && <button className="primary" onClick={() => act(pass)}>Take the hit</button>}</div>}
            </div>
          )}
          {s.phase === 'main' && myTurnToAct && <div className="hint">Drag a card here (or click it) to play it.</div>}
          {s.phase === 'discard' && myTurnToAct && <div className="hint">Hand limit exceeded — click a card to discard it.</div>}
          {menu && <div className="menu">Choose how to play: {menu.acts.map((a, i) => <button key={i} onClick={() => act(a)}>{label(s, a)}</button>)} <button onClick={() => setMenu(null)}>cancel</button></div>}
          <div className="buttons">
            {specialty && <button onClick={() => act(specialty)}>Use specialty</button>}
            {endTurn && <button className="primary" onClick={() => act(endTurn)}>End turn</button>}
          </div>
        </div>
        <Zone p={me} s={s} onCard={uid => { const u = legal.find(a => (a.type === 'unequip' || a.type === 'cashIn') && a.uid === uid); if (u) act(u) }} />
        <div className="hand">
          {me.hand.map(c => {
            const ok = s.phase === 'discard' ? legal.some(a => a.type === 'discard' && a.uid === c.uid) : playsFor(c.uid).length > 0
            return <CardView key={c.uid} def={c.def} dim={myTurnToAct && !ok} draggable={myTurnToAct} onClick={() => myTurnToAct && tryPlay(c.uid)} onDragStart={e => e.dataTransfer.setData('text/plain', c.uid)} />
          })}
        </div>
      </div>
      <div className="log">
        <h3>Combat log</h3>
        {(s.log ?? []).map((l, i) => <div key={i} className={`log-${l.kind} p${l.player}`}>{l.msg}</div>)}
        <div ref={logEnd} />
      </div>
    </div>
  )
}

export { ChampView }
