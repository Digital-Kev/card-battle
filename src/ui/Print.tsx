import { CARDS, deckableCards, listChampions } from '../engine'
import { CardView, ChampCard } from './CardView'

/** Printable sheet: every card at 63 × 88 mm, 9 per A4 page (use the browser's Print → Save as PDF). */
export function Print({ onBack }: { onBack: () => void }) {
  const cards = deckableCards()
  const champs = listChampions().sort((a, b) => a.tier - b.tier || a.id.localeCompare(b.id))
  return (
    <div className="printpage">
      <div className="noprint row"><button onClick={onBack}>← Menu</button><button className="primary" onClick={() => window.print()}>🖨 Print / Save PDF</button>
        <span className="hint">{champs.length} champions + {cards.length} play cards ({Object.keys(CARDS).length} total definitions). Set margins to "None" and scale 100%.</span></div>
      <div className="sheet">
        {champs.map(c => <div className="printcard" key={c.id}><ChampCard champ={c} size="big" /></div>)}
        {cards.flatMap(c => Array.from({ length: Math.max(1, c.copies || 1) }, (_, i) => <div className="printcard" key={c.id + i}><CardView def={c} size="big" /></div>))}
      </div>
    </div>
  )
}
