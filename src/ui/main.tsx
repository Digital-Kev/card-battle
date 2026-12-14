import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Game } from './Game'
import { HowTo } from './HowTo'
import { Print } from './Print'
import { Setup, type MatchConfig } from './Setup'
import { SquadGame } from './SquadGame'
import { SquadSetup, type SquadConfig } from './SquadSetup'
import './styles.css'

function Menu({ go }: { go: (r: string) => void }) {
  return (
    <div className="menu-screen">
      <h1>Battle Tendency</h1>
      <p className="tag">Five champions. One deck. Play the cards.</p>
      <button className="primary huge" onClick={() => go('squad')}>⚔ Squad Battle — 5 v 5</button>
      <button className="huge" onClick={() => go('rules')}>📖 How to play</button>
      <button className="huge" onClick={() => go('duel')}>🥊 Classic Duel — 1 v 1</button>
      <button className="huge" onClick={() => go('print')}>🖨 Print the cards</button>
    </div>
  )
}

function App() {
  const [route, setRoute] = useState(() => location.hash.slice(1) || 'menu')
  const [squad, setSquad] = useState<SquadConfig | null>(null)
  const [duel, setDuel] = useState<MatchConfig | null>(null)
  useEffect(() => { const f = () => { setRoute(location.hash.slice(1) || 'menu'); setSquad(null); setDuel(null) }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  const go = (r: string) => { location.hash = r === 'menu' ? '' : r; setRoute(r); setSquad(null); setDuel(null) }
  if (route === 'rules') return <HowTo onBack={() => go('menu')} />
  if (route === 'print') return <Print onBack={() => go('menu')} />
  if (route === 'duel') return duel ? <Game key={duel.seed} cfg={duel} onExit={() => setDuel(null)} /> : <div><div className="setup"><button onClick={() => go('menu')}>← Menu</button></div><Setup onStart={setDuel} /></div>
  if (route === 'squad') return squad ? <SquadGame key={squad.seed + squad.decks[0].join()} cfg={squad} onExit={() => setSquad(null)} /> : <SquadSetup onStart={setSquad} onBack={() => go('menu')} />
  return <Menu go={go} />
}

createRoot(document.getElementById('root')!).render(<App />)
