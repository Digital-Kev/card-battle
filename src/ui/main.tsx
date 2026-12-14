import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Game } from './Game'
import { Setup, type MatchConfig } from './Setup'
import './styles.css'

function App() {
  const [cfg, setCfg] = useState<MatchConfig | null>(null)
  return cfg ? <Game key={cfg.seed + cfg.sides[0].deck.join()} cfg={cfg} onExit={() => setCfg(null)} /> : <Setup onStart={setCfg} />
}

createRoot(document.getElementById('root')!).render(<App />)
