// Loads card/champion data + structured effects into runtime definitions.
import master from '../../data/battle_tendency_cards.json'
import newContent from '../../data/new_cards.json'
import cardEffectsJson from '../../data/cards.effects.json'
import newCardEffectsJson from '../../data/new_cards.effects.json'
import champEffectsJson from '../../data/champions.effects.json'
import newChampEffectsJson from '../../data/new_champions.effects.json'
import type { CardData, CardDef, CardEffects, ChampDef, ChampionData, ChampionEffects, Section } from './types'

const cardFx = { ...(cardEffectsJson as any), ...(newCardEffectsJson as any) } as Record<string, CardEffects>
const champFx = { ...(champEffectsJson as any), ...(newChampEffectsJson as any) } as Record<string, ChampionEffects>

export const cardId = (section: string, name: string) => `${section}/${name}`
export const EFFECTS: Record<string, CardEffects> = cardFx
export const CHAMPION_EFFECTS: Record<string, ChampionEffects> = champFx

function mkCard(c: CardData, isNew: boolean): CardDef {
  const id = cardId(c.section, c.name)
  return {
    id, section: c.section, name: c.name, cost: c.cost, req: c.requirement && (c.requirement as any).stats ? c.requirement : null, text: c.text,
    secondary: c.secondaryNumber ?? null, copies: c.copies,
    fx: cardFx[id] ?? { tags: [] }, data: c, isNew,
  }
}

export const MASTER_CARDS: CardData[] = (master as any).cards
export const NEW_CARDS: CardData[] = (newContent as any).cards ?? []
export const ALL_CARD_DATA: CardData[] = [...MASTER_CARDS, ...NEW_CARDS]

export const CARDS: Record<string, CardDef> = {}
for (const c of MASTER_CARDS) CARDS[cardId(c.section, c.name)] = mkCard(c, false)
for (const c of NEW_CARDS) CARDS[cardId(c.section, c.name)] = mkCard({ ...c, new: true }, true)

export const MASTER_CHAMPIONS: ChampionData[] = (master as any).champions
export const NEW_CHAMPIONS: ChampionData[] = (newContent as any).champions ?? []

function mkChamp(c: ChampionData, isNew: boolean): ChampDef {
  const scale = c.section === 'champ' ? 'v2' : 'legacy'
  return { id: c.name, data: c, fx: champFx[c.name] ?? { tags: [] }, scale, tier: c.tier ?? 1, isNew }
}
/** Names that the designer left as template rows ("CHAMPION NAME") are not selectable. */
export const CHAMPIONS: Record<string, ChampDef> = {}
for (const c of MASTER_CHAMPIONS) if (c.name !== 'CHAMPION NAME' && !/placeholder/.test(c.status)) CHAMPIONS[c.name] = mkChamp(c, false)
// completed placeholders (new:true) override the placeholder rows
for (const c of NEW_CHAMPIONS) CHAMPIONS[c.name] = mkChamp({ ...c, new: true }, true)

export function listChampions(opts: { allowV2?: boolean } = {}): ChampDef[] {
  return Object.values(CHAMPIONS).filter(c => opts.allowV2 || c.scale === 'legacy')
}
/** Cards that can go in a deck (not templates, not 0-copy cards). */
export function deckableCards(): CardDef[] {
  return Object.values(CARDS).filter(c => !c.fx.unplayable && c.copies > 0)
}
export const SECTIONS: Section[] = ['mvnt', 'prep', 'eqip', 'cons', 'arena', 'boon']
export function getCard(id: string): CardDef {
  const c = CARDS[id]
  if (!c) throw new Error(`Unknown card ${id}`)
  return c
}

/** Synthetic card created by the Katana specialty. */
export const KATANA: CardDef = {
  id: 'token/Katana', section: 'eqip', name: 'Katana', cost: 0, req: null, text: 'Melee Weapon / 1H / +1 DMG', secondary: null, copies: 0,
  fx: { tags: ['MeleeWeapon', '1H', 'Sword', 'Katana'], residency: 'equipped', equip: { slot: 'hand', hands: 1, weapon: true, melee: true }, passive: [{ type: 'weaponBonus', oneHand: 1, twoHand: 1 }] },
  data: { section: 'eqip', name: 'Katana', cost: 0, requirementRaw: 'Basic', requirement: null, secondaryNumber: null, text: 'Melee Weapon / 1H / +1 DMG', copies: 0, image: { file: null } },
  isNew: false,
}
