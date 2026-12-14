import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { RNG, type CardDef, type CardInst } from '../engine'
import {
  aliveUnits, backRow, createSquad, discard, endTurn, frontRow, needsEnemy, play, playCheck, playVariants, respond,
  type PlayExtra, type SquadState, type Unit,
} from '../squad/squad'
import { squadAI, toAct } from '../squad/ai'
import { attackPreview, cardOptions, reactableUids, unitMaxVit, unitStats } from '../squad/query'
import { CardBack, CardView, ChampCard } from './CardView'
import type { SquadConfig } from './SquadSetup'

// ---------------------------------------------------------------- inspect (hover on desktop, long-press on touch)
type Inspected = { kind: 'card'; def: CardDef } | { kind: 'unit'; unit: Unit } | null
const InspectCtx = createContext<(i: Inspected) => void>(() => {})
function useInspectProps(item: Inspected) {
  const set = useContext(InspectCtx)
  const timer = useRef<number | undefined>(undefined)
  return {
    onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') set(item) },
    onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') set(null); window.clearTimeout(timer.current) },
    onPointerDown: (e: React.PointerEvent) => { if (e.pointerType !== 'mouse') timer.current = window.setTimeout(() => set(item), 420) },
    onPointerUp: () => window.clearTimeout(timer.current),
    onPointerCancel: () => window.clearTimeout(timer.current),
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); set(item) },
  }
}

interface Float { id: number; side: number; slot: number; delta: number }
let floatId = 1

function Mini({ c }: { c: CardInst }) {
  const p = useInspectProps({ kind: 'card', def: c.def })
  return <span {...p}><CardView def={c.def} size="mini" /></span>
}

function UnitToken({ sq, u, cls, floats, onTap, onDropCard }: {
  sq: SquadState; u: Unit; cls: string; floats: Float[]; onTap: () => void; onDropCard: (uid: string) => void
}) {
  const st = unitStats(sq, u), mv = unitMaxVit(sq, u)
  const p = useInspectProps({ kind: 'unit', unit: u })
  const gear = [...u.equipped, ...u.perpetuals, ...u.cons]
  const pct = Math.max(0, Math.min(100, (100 * u.vit) / mv))
  return (
    <div className={`unit ${cls}`} onClick={onTap} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) onDropCard(id) }} {...p}>
      <ChampCard champ={u.champ} size="unit" stats={st} />
      <div className="vitbar"><div style={{ width: pct + '%' }} className={pct < 35 ? 'low' : ''} /><span>♥ {u.vit}/{mv}</span></div>
      <div className="chips">
        {u.blood > 0 && <span className="chip bad">🩸{u.blood}</span>}
        {u.poisoned && <span className="chip bad">☠</span>}
        {u.disengaged && <span className="chip">↷ away</span>}
        {u.timed.length > 0 && <span className="chip">✦{u.timed.length}</span>}
      </div>
      {gear.length > 0 && <div className="gear">{gear.map(c => <Mini key={c.uid} c={c} />)}</div>}
      {floats.filter(f => f.side === u.side && f.slot === u.slot).map(f => <div key={f.id} className={`float ${f.delta < 0 ? 'dmg' : 'heal'}`}>{f.delta > 0 ? '+' : ''}{f.delta}</div>)}
    </div>
  )
}

function Row({ sq, units, label, area, cls, selUid, sel, hl, floats, onTap, onDrop }: {
  sq: SquadState; units: Unit[]; label: string; area: string; cls: (u: Unit) => string; selUid?: string; sel?: unknown; hl?: unknown; floats: Float[]
  onTap: (u: Unit) => void; onDrop: (u: Unit, uid: string) => void
}) {
  void selUid; void sel; void hl
  return (
    <div className={`rowwrap ${area}`}>
      <div className="rowlabel">{label}</div>
      <div className="unitrow">{units.map(u => <UnitToken key={u.slot + '-' + u.side} sq={sq} u={u} cls={cls(u)} floats={floats} onTap={() => onTap(u)} onDropCard={uid => onDrop(u, uid)} />)}
        {!units.length && <div className="emptyrow">—</div>}</div>
    </div>
  )
}

export function SquadGame({ cfg, onExit }: { cfg: SquadConfig; onExit: () => void }) {
  const ref = useRef<SquadState | null>(null)
  if (!ref.current) ref.current = createSquad({ teams: cfg.teams, decks: cfg.decks, seed: cfg.seed, human: [true, cfg.mode === 'hotseat'], names: ['Player 1', cfg.mode === 'ai' ? 'AI' : 'Player 2'], logging: true })
  const sq = ref.current
  const [rev, setRev] = useState(0)
  const bump = () => setRev(v => v + 1)
  const aiRng = useRef(new RNG(cfg.seed + 4242))
  const [sel, setSel] = useState<{ uid: string; actor: number | null; target: number | null } | null>(null)
  const [menu, setMenu] = useState<{ uid: string; actor: number; target: number | null; vars: PlayExtra[] } | null>(null)
  const [toast, setToast] = useState('')
  const [inspect, setInspect] = useState<Inspected>(null)
  const [logOpen, setLogOpen] = useState(false)
  const [revealed, setRevealed] = useState<0 | 1>(0)
  const [floats, setFloats] = useState<Float[]>([])
  const prevVit = useRef<Record<string, number>>({})
  const logEnd = useRef<HTMLDivElement>(null)

  const who = toAct(sq)
  const viewer: 0 | 1 = cfg.mode === 'ai' ? 0 : (who ?? sq.active)
  const me = sq.sides[viewer], foe = sq.sides[viewer === 0 ? 1 : 0]
  const canAct = who === viewer && me.human && sq.phase !== 'over'
  const curtain = cfg.mode === 'hotseat' && sq.phase !== 'over' && revealed !== viewer

  // AI moves
  useEffect(() => {
    const w = toAct(sq)
    if (w === null || sq.sides[w].human) return
    const t = window.setTimeout(() => {
      const ok = squadAI(sq, aiRng.current)
      if (!ok && sq.phase === 'main') endTurn(sq)
      setSel(null); bump()
    }, sq.phase === 'respond' ? 650 : 750)
    return () => window.clearTimeout(t)
  }, [rev])

  // floating damage numbers
  useEffect(() => {
    const now: Record<string, number> = {}, add: Float[] = []
    for (const s of sq.sides) for (const u of s.units) {
      const k = `${u.side}-${u.slot}`; now[k] = u.vit
      const was = prevVit.current[k]
      if (was !== undefined && was !== u.vit) add.push({ id: floatId++, side: u.side, slot: u.slot, delta: u.vit - was })
    }
    prevVit.current = now
    if (add.length) { setFloats(f => [...f, ...add]); window.setTimeout(() => setFloats(f => f.filter(x => !add.includes(x))), 1400) }
  }, [rev])
  useEffect(() => { logEnd.current?.scrollIntoView({ block: 'end' }) }, [rev, logOpen])
  useEffect(() => { if (toast) { const t = window.setTimeout(() => setToast(''), 3500); return () => window.clearTimeout(t) } }, [toast])

  const options = useMemo(() => {
    const m = new Map<string, { actor: number; targets: (number | null)[] }[]>()
    if (!canAct || sq.phase !== 'main') return m
    for (const c of me.hand) if (!m.has(c.uid)) m.set(c.uid, cardOptions(sq, c.uid, (a, t) => playCheck(sq, c.uid, a, t)))
    return m
  }, [rev, canAct, viewer])

  const selDef = sel ? me.hand.find(c => c.uid === sel.uid)?.def : undefined
  const selNeed = selDef ? needsEnemy(selDef) : false
  const selOpts = sel ? options.get(sel.uid) ?? [] : []

  const reasonFor = (uid: string): string => {
    const rs = new Set<string>()
    for (const u of aliveUnits(me)) {
      const need = needsEnemy(me.hand.find(c => c.uid === uid)!.def)
      const t = need ? (aliveUnits(foe)[0]?.slot ?? null) : null
      const r = playCheck(sq, uid, u.slot, t); if (r) rs.add(r)
    }
    return [...rs].slice(0, 3).join(' · ')
  }

  function finishPlay(uid: string, actor: number, target: number | null) {
    const vars = playVariants(sq, uid, actor, target)
    if (vars.length > 1) { setMenu({ uid, actor, target, vars }); return }
    const r = play(sq, uid, actor, target, vars[0] ?? {})
    if (!r.ok) setToast(r.error ?? 'Illegal'); else setToast('')
    setSel(null); setMenu(null); bump()
  }

  function pickCard(uid: string) {
    if (!canAct) return
    if (sq.phase === 'discard') { discard(sq, uid); bump(); return }
    if (sq.phase !== 'main') return
    if (sel?.uid === uid) { setSel(null); return }
    const opts = options.get(uid) ?? []
    if (!opts.length) { setSel(null); setToast(`Can't play that now: ${reasonFor(uid)}`); return }
    const def = me.hand.find(c => c.uid === uid)!.def
    // exactly one way to play it and no target needed → just play it
    if (!needsEnemy(def) && opts.length === 1) { finishPlay(uid, opts[0].actor, null); return }
    setSel({ uid, actor: null, target: null })
  }

  function tapOwn(u: Unit, uidOverride?: string) {
    const uid = uidOverride ?? sel?.uid
    if (!canAct || !uid) return
    const def = me.hand.find(c => c.uid === uid)?.def; if (!def) return
    const opts = options.get(uid) ?? []
    const o = opts.find(x => x.actor === u.slot)
    if (!o) { setToast(`${u.name} can't play ${def.name}: ${playCheck(sq, uid, u.slot, needsEnemy(def) ? aliveUnits(foe)[0]?.slot ?? null : null) ?? ''}`); return }
    if (!needsEnemy(def)) { finishPlay(uid, u.slot, null); return }
    const cur = uidOverride ? { uid, actor: null, target: null } : sel!
    if (cur.target !== null && o.targets.includes(cur.target)) { finishPlay(uid, u.slot, cur.target); return }
    if (o.targets.length === 1 && false) return
    setSel({ uid, actor: u.slot, target: null })
  }

  function tapEnemy(u: Unit, uidOverride?: string) {
    const uid = uidOverride ?? sel?.uid
    if (!canAct || !uid) { setInspect({ kind: 'unit', unit: u }); return }
    const def = me.hand.find(c => c.uid === uid)?.def; if (!def || !needsEnemy(def)) return
    const opts = options.get(uid) ?? []
    const cur = uidOverride ? { uid, actor: null as number | null, target: null } : sel!
    const actors = opts.filter(o => o.targets.includes(u.slot) && (cur.actor === null || o.actor === cur.actor))
    if (!actors.length) {
      const a0 = aliveUnits(me)[0]
      setToast(`Can't target ${u.name}: ${playCheck(sq, uid, cur.actor ?? a0.slot, u.slot) ?? 'no champion can'}`); return
    }
    if (actors.length === 1) { finishPlay(uid, actors[0].actor, u.slot); return }
    setSel({ uid, actor: null, target: u.slot })
    setToast(`Choose which champion plays ${def.name} on ${u.name}`)
  }

  const myCls = (u: Unit): string => {
    if (!sel) return ''
    const o = selOpts.find(x => x.actor === u.slot)
    const ok = !!o && (sel.target === null || o.targets.includes(sel.target))
    return `${ok ? 'can-act' : 'cant'}${sel.actor === u.slot ? ' picked' : ''}`
  }
  const foeCls = (u: Unit): string => {
    if (!sel || !selNeed) return ''
    const ok = selOpts.some(o => o.targets.includes(u.slot) && (sel.actor === null || o.actor === sel.actor))
    return `${ok ? 'can-target' : 'cant'}${sel.target === u.slot ? ' picked' : ''}`
  }

  const pend = sq.cur?.view.pending
  const reactUids = sq.phase === 'respond' ? reactableUids(sq) : []
  const defenderSide = sq.phase === 'respond' ? sq.sides[sq.active === 0 ? 1 : 0] : null
  const iAmDefender = !!defenderSide && defenderSide.idx === viewer && me.human
  const reactCards = defenderSide && sq.cur ? sq.cur.view.players[1].hand.filter(c => reactUids.includes(c.uid)) : []
  const attackerUnit = sq.cur?.A, defenderUnit = sq.cur?.B
  void attackPreview

  const winner = sq.winner
  const iWon = winner === viewer

  return (
    <InspectCtx.Provider value={setInspect}>
      <div className="mat">
        {curtain && <div className="curtain" onClick={() => setRevealed(viewer)}><h2>Pass the device to {me.name}</h2><p>Tap to reveal your hand</p></div>}
        <div className="topbar">
          <button onClick={onExit}>☰ Menu</button>
          <div className="turninfo"><b>Turn {sq.turn}</b> · {sq.sides[sq.active].name}'s turn{sq.phase === 'respond' ? ' · defending…' : ''}{!canAct && sq.phase !== 'over' && !sq.sides[who ?? 0].human ? ' · AI thinking…' : ''}</div>
          <button onClick={() => setLogOpen(v => !v)}>📜 Log</button>
        </div>
        <div className="field">
          <div className="side foe">
            <div className="sidehead h-foe"><b>{foe.name}</b> <span className="pill">Movement {foe.mp}</span> <span className="pill">Deck {foe.deck.length}</span> <span className="pill">Discard {foe.discard.length}</span>
              <span className="ohand">{foe.hand.map(c => <CardBack key={c.uid} />)}</span></div>
            <Row area="a-foeback" sq={sq} units={backRow(sq, foe)} label="BACK" cls={foeCls} floats={floats} onTap={u => tapEnemy(u)} onDrop={(u, uid) => tapEnemy(u, uid)} />
            <Row area="a-foefront" sq={sq} units={frontRow(sq, foe)} label="FRONT" cls={foeCls} floats={floats} onTap={u => tapEnemy(u)} onDrop={(u, uid) => tapEnemy(u, uid)} />
          </div>
          <div className="center">
            <div className="slotbox">{foe.arena ? <CardView def={foe.arena.def} size="mini" /> : <span className="hint">no Arena</span>}{foe.boons.map(b => <CardView key={b.uid} def={b.def} size="mini" />)}</div>
            <div className="vs">⚔</div>
            <div className="slotbox">{me.arena ? <CardView def={me.arena.def} size="mini" /> : <span className="hint">no Arena</span>}{me.boons.map(b => <CardView key={b.uid} def={b.def} size="mini" />)}</div>
          </div>
          <div className="side mine">
            <div className="sidehead h-me"><b>{me.name}</b> <span className="pill">Squad {aliveUnits(me).length}/5</span></div>
            <Row area="a-mefront" sq={sq} units={frontRow(sq, me)} label="FRONT" cls={myCls} floats={floats} onTap={u => tapOwn(u)} onDrop={(u, uid) => tapOwn(u, uid)} />
            <Row area="a-meback" sq={sq} units={backRow(sq, me)} label="BACK" cls={myCls} floats={floats} onTap={u => tapOwn(u)} onDrop={(u, uid) => tapOwn(u, uid)} />
          </div>
        </div>
        <div className="handbar">
          <div className="mpbox"><div className="mp">{me.mp}</div><div>Movement</div><div className="hint">Deck {me.deck.length} · Discard {me.discard.length}</div></div>
          <div className="hand">
            {me.hand.map(c => {
              const ok = sq.phase === 'discard' ? canAct : (options.get(c.uid)?.length ?? 0) > 0
              const p = { draggable: canAct && sq.phase === 'main' }
              return (
                <HandCard key={c.uid} c={c} dim={canAct && !ok && sq.phase === 'main'} glow={canAct && ok && sq.phase === 'main' && !sel}
                  selected={sel?.uid === c.uid} draggable={p.draggable} onPick={() => pickCard(c.uid)} />
              )
            })}
          </div>
          <div className="actions">
            {sq.phase === 'discard' && canAct && <div className="hint">Over the hand limit — tap a card to discard it.</div>}
            {sel && <button onClick={() => setSel(null)}>Cancel</button>}
            <button className="primary big" disabled={!canAct || sq.phase !== 'main'} onClick={() => { endTurn(sq); setSel(null); bump() }}>End turn ▶</button>
          </div>
        </div>
        {sel && selDef && (
          <div className="prompt">
            <b>{selDef.name}</b> — {selNeed ? (sel.actor === null && sel.target === null ? 'tap a glowing champion of yours to play it, then pick an enemy target — or tap an enemy first.' : sel.actor === null ? 'now tap which of your champions plays it.' : 'now tap an enemy target.') : 'tap the champion who plays it.'}
          </div>
        )}
        {toast && <div className="toast" onClick={() => setToast('')}>{toast}</div>}

        {sq.phase === 'respond' && pend && (
          <div className="modal">
            <div className="dialog">
              <h3>{attackerUnit?.name} attacks {defenderUnit?.name} with {pend.card.name}</h3>
              <p><b>{pend.raw}</b> damage — {pend.breakdown.join(', ')}{pend.reach ? ' · Reach' : ''}</p>
              {iAmDefender ? (
                <>
                  <p>{reactCards.length ? 'Play a Preparation card to defend, or take the hit:' : 'You have no defence.'}</p>
                  <div className="reactrow">{reactCards.map(c => <CardView key={c.uid} def={c.def} onClick={() => { respond(sq, { type: 'react', uid: c.uid }); bump() }} glow />)}</div>
                  <button className="primary big" onClick={() => { respond(sq, { type: 'pass' }); bump() }}>Take the hit</button>
                </>
              ) : <p className="hint">{defenderSide?.name} is deciding…</p>}
            </div>
          </div>
        )}
        {menu && (
          <div className="modal" onClick={() => setMenu(null)}>
            <div className="dialog" onClick={e => e.stopPropagation()}>
              <h3>How do you want to play it?</h3>
              {menu.vars.map((v, i) => <button key={i} className="big" onClick={() => finishPlay2(menu, v)}>{v.x !== undefined ? `X = ${v.x}` : v.grip ? `${v.grip}-handed grip` : 'Play'}</button>)}
              <button onClick={() => setMenu(null)}>Cancel</button>
            </div>
          </div>
        )}
        {sq.phase === 'over' && (
          <div className="modal">
            <div className="dialog">
              <h2>{cfg.mode === 'ai' ? (iWon ? '🏆 Victory!' : 'Defeat') : `${sq.sides[winner ?? 0].name} wins!`}</h2>
              <p>{sq.endReason === 'ko' ? `All five ${cfg.mode === 'ai' && !iWon ? 'of your champions' : 'enemy champions'} were knocked out.` : 'Turn limit reached — decided by remaining VIT.'} ({sq.turn} turns)</p>
              <button className="primary big" onClick={onExit}>Back to menu</button>
              <button onClick={() => setLogOpen(true)}>Read the log</button>
            </div>
          </div>
        )}
        {inspect && (
          <div className="inspect" onClick={() => setInspect(null)}>
            {inspect.kind === 'card' ? <CardView def={inspect.def} size="big" /> : <ChampCard champ={inspect.unit.champ} size="big" vit={inspect.unit.vit} maxVit={unitMaxVit(sq, inspect.unit)} stats={unitStats(sq, inspect.unit)} />}
          </div>
        )}
        <aside className={`logpane${logOpen ? ' open' : ''}`}>
          <div className="loghead"><b>Combat log</b><button onClick={() => setLogOpen(false)}>✕</button></div>
          <div className="loglist">
            {sq.log.map((l, i) => <div key={i} className={`log-${l.kind} p${l.player}`}>{l.msg}</div>)}
            <div ref={logEnd} />
          </div>
        </aside>
      </div>
    </InspectCtx.Provider>
  )

  function finishPlay2(m: { uid: string; actor: number; target: number | null }, v: PlayExtra) {
    const r = play(sq, m.uid, m.actor, m.target, v)
    if (!r.ok) setToast(r.error ?? 'Illegal')
    setSel(null); setMenu(null); bump()
  }
}

function HandCard({ c, dim, glow, selected, draggable, onPick }: { c: CardInst; dim: boolean; glow: boolean; selected: boolean; draggable: boolean; onPick: () => void }) {
  const p = useInspectProps({ kind: 'card', def: c.def })
  return (
    <div className="handslot" {...p}>
      <CardView def={c.def} size="hand" dim={dim} glow={glow} selected={selected} draggable={draggable} onClick={onPick} onDragStart={e => e.dataTransfer.setData('text/plain', c.uid)} />
    </div>
  )
}
