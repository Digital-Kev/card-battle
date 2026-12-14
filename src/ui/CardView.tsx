import type { CardDef, ChampDef } from '../engine'
import { artUrl } from './art'

const SECTION_LABEL: Record<string, string> = { mvnt: 'Movement', prep: 'Preparation', eqip: 'Equipment', cons: 'Consumable', arena: 'Arena', boon: 'Boon' }

export function CardView({ def, small, dim, selected, draggable, onClick, onDragStart, title }: {
  def: CardDef; small?: boolean; dim?: boolean; selected?: boolean; draggable?: boolean
  onClick?: () => void; onDragStart?: (e: React.DragEvent) => void; title?: string
}) {
  const url = artUrl(def.id)
  return (
    <div className={`card sec-${def.section}${small ? ' small' : ''}${dim ? ' dim' : ''}${selected ? ' selected' : ''}${def.isNew ? ' isnew' : ''}`}
      draggable={draggable} onDragStart={onDragStart} onClick={onClick} title={title ?? `${def.name} — ${SECTION_LABEL[def.section]}`}>
      <div className="cost">{def.cost}</div>
      <div className="art" style={url ? { backgroundImage: `url("${url}")` } : undefined}>{!url && <span className="noart">{SECTION_LABEL[def.section]}</span>}</div>
      <div className="cname">{def.name}</div>
      <div className="ctext">
        {def.data.requirementRaw && def.data.requirementRaw !== 'Basic' && <div className="req">Req {def.data.requirementRaw}</div>}
        {def.text.split('\n').map((l, i) => <div key={i}>{l}</div>)}
      </div>
      {def.isNew && <div className="newtag">NEW</div>}
    </div>
  )
}

export function ChampView({ champ, selected, onClick, vit }: { champ: ChampDef; selected?: boolean; onClick?: () => void; vit?: number }) {
  const d = champ.data, s = d.stats
  const url = artUrl(`${d.section}/${d.name}`)
  return (
    <div className={`champ${selected ? ' selected' : ''}${champ.isNew ? ' isnew' : ''}`} onClick={onClick}>
      <div className="cost">{d.tier ?? '?'}</div>
      <div className="mvt" title="Movement per turn">{d.movement}</div>
      <div className="art" style={url ? { backgroundImage: `url("${url}")` } : undefined}>{!url && <span className="noart">{d.subType}</span>}</div>
      <div className="cname">{d.name}</div>
      <div className="ctype"><span>{d.type}</span><span>{d.subType}</span></div>
      <div className="cbody">
        <div className="stats">
          <div><b>VIT</b>{vit ?? s.VIT}</div><div><b>STR</b>{s.STR}</div><div><b>DEX</b>{s.DEX}</div>
          <div><b>MND</b>{s.MND}</div><div><b>SPR</b>{s.SPR}</div><div><b>CHR</b>{s.CHR}</div>
        </div>
        <div className="cspec">{d.text}</div>
      </div>
    </div>
  )
}
