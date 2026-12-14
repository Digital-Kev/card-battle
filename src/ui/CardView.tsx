import type { CSSProperties } from 'react'
import type { CardDef, ChampDef } from '../engine'
import { artUrl } from './art'

const SECTION_LABEL: Record<string, string> = { mvnt: 'Movement', prep: 'Preparation', eqip: 'Equipment', cons: 'Consumable', arena: 'Arena', boon: 'Boon' }
export type CardSize = 'hand' | 'unit' | 'mini' | 'big'

/** A play card, 63 : 88, laid out like the reference cards: cost circle, angled art window, name bar, rules text. */
export function CardView({ def, size, small, dim, selected, draggable, glow, onClick, onDragStart, title }: {
  def: CardDef; size?: CardSize; small?: boolean; dim?: boolean; selected?: boolean; draggable?: boolean; glow?: boolean
  onClick?: () => void; onDragStart?: (e: React.DragEvent) => void; title?: string
}) {
  const sz: CardSize = size ?? (small ? 'unit' : 'hand')
  const url = artUrl(def.id)
  const req = def.data.requirementRaw && def.data.requirementRaw !== 'Basic' ? def.data.requirementRaw : ''
  return (
    <div className={`pc sz-${sz} sec-${def.section}${dim ? ' dim' : ''}${selected ? ' selected' : ''}${glow ? ' glow' : ''}${def.isNew ? ' isnew' : ''}`}
      draggable={draggable} onDragStart={onDragStart} onClick={onClick} title={title ?? `${def.name} — ${SECTION_LABEL[def.section]}`}>
      <div className="pc-cost">{def.cost}</div>
      <div className="pc-art" style={url ? { backgroundImage: `url("${url}")` } : undefined}>{!url && <span className="noart">{SECTION_LABEL[def.section]}</span>}</div>
      <div className="pc-name">{def.name}</div>
      <div className="pc-text">
        {def.text.split('\n').map((l, i) => <div key={i}>{l}</div>)}
        {req && <div className="pc-req">Requires {req}</div>}
      </div>
      {def.isNew && <div className="pc-new">NEW</div>}
    </div>
  )
}

export function CardBack({ n }: { n?: number }) { return <div className="pc-back">{n !== undefined && <span>{n}</span>}</div> }

/** Champion card: blue frame, tier (top-left), movement (top-right), name plaque, type bar, stat column + specialty box. */
export function ChampCard({ champ, size, vit, maxVit, stats, selected, glow, dim, onClick, children }: {
  champ: ChampDef; size?: CardSize; vit?: number; maxVit?: number; stats?: Record<string, number>
  selected?: boolean; glow?: boolean; dim?: boolean; onClick?: () => void; children?: React.ReactNode
}) {
  const d = champ.data, s = stats ?? d.stats
  const url = artUrl(`${d.section}/${d.name}`)
  const style: CSSProperties = url ? { backgroundImage: `url("${url}")` } : {}
  return (
    <div className={`cc sz-${size ?? 'hand'}${selected ? ' selected' : ''}${glow ? ' glow' : ''}${dim ? ' dim' : ''}${champ.isNew ? ' isnew' : ''}`} onClick={onClick} title={d.name}>
      <div className="cc-tier">{d.tier ?? '?'}</div>
      <div className="cc-mvt" title="Movement">{d.movement}</div>
      <div className="cc-art" style={style}>{!url && <span className="noart">{d.subType}</span>}</div>
      <div className="cc-plaque">{d.name}</div>
      <div className="cc-type"><span>{d.type}</span><span>{d.subType}</span></div>
      <div className="cc-body">
        <div className="cc-stats">
          {(['VIT', 'STR', 'DEX', 'MND', 'SPR', 'CHR'] as const).map(k => (
            <div key={k}><b>{k}</b>{k === 'VIT' && vit !== undefined ? `${vit}${maxVit ? '/' + maxVit : ''}` : s[k]}</div>
          ))}
        </div>
        <div className="cc-spec">{d.text}</div>
      </div>
      {children}
    </div>
  )
}

/** Old name used by the duel screens. */
export function ChampView({ champ, selected, onClick, vit }: { champ: ChampDef; selected?: boolean; onClick?: () => void; vit?: number }) {
  return <ChampCard champ={champ} size="hand" selected={selected} onClick={onClick} vit={vit} />
}
