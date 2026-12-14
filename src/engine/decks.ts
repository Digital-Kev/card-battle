// Deck validation and automatic deck construction (used by the simulator, the AI opponent and tests).
import { deckableCards, CARDS } from './data'
import { RNG } from './rng'
import type { CardDef, ChampDef, Section, Stat } from './types'
import type { RulesConfig } from './rules.config'
import { STATS } from './types'

export function validateDeck(ids: string[], rules: RulesConfig): string[] {
  const errs: string[] = []
  if (ids.length !== rules.deckSize) errs.push(`Deck must have exactly ${rules.deckSize} cards (has ${ids.length})`)
  const counts: Record<string, number> = {}
  for (const id of ids) {
    const c = CARDS[id]
    if (!c) { errs.push(`Unknown card ${id}`); continue }
    if (c.fx.unplayable || c.copies <= 0) errs.push(`${c.name} cannot be put in a deck`)
    counts[id] = (counts[id] ?? 0) + 1
    if (counts[id] > rules.maxCopies) errs.push(`Too many copies of ${c.name}`)
  }
  return errs
}

/** Highest stat values the champion could ever reach (base + Blessings are ignored; rings etc. count as +1). */
function reachable(champ: ChampDef, card: CardDef, slack = 1): boolean {
  const r = card.req
  if (!r) return true
  const keys = Object.keys(r.stats) as Stat[]
  if (!keys.length) return true
  const st = champ.data.stats as unknown as Record<Stat, number>
  const ok = (s: Stat) => st[s] + slack >= (r.stats[s] ?? 0)
  return r.mode === 'any' ? keys.some(ok) : keys.every(ok)
}
function tagsOf(champ: ChampDef): Set<string> {
  const t = new Set<string>(champ.fx.tags)
  const raw = `${champ.data.type} ${champ.data.subType}`.toLowerCase()
  for (const k of ['humanoid', 'knight', 'samurai', 'beastkin', 'gunslinger']) if (raw.includes(k)) t.add(k[0].toUpperCase() + k.slice(1))
  if (raw.includes('martial artist') || raw.includes('martialartist')) t.add('MartialArtist')
  return t
}
export type DeckStyle = 'bare' | 'melee'
/** A deck is built around one loadout style: Bare Handed cards and Melee Weapon cards rarely mix. */
export function defaultStyle(champ: ChampDef, rng: RNG): DeckStyle {
  if (champ.fx.noWeapons || champ.fx.noMelee) return 'bare'
  if (champ.fx.freeKatana) return 'melee'
  return rng.coin() ? 'bare' : 'melee'
}
export function suitable(champ: ChampDef, card: CardDef, style?: DeckStyle, slack = 1): boolean {
  if (card.fx.unplayable || card.copies <= 0) return false
  if (!reachable(champ, card, slack)) return false
  const tags = tagsOf(champ)
  for (const n of card.fx.needs ?? []) if (!tags.has(n)) return false
  if (card.fx.equip?.weapon && champ.fx.noWeapons) return false
  if (card.fx.equip?.melee && champ.fx.noMelee) return false
  if (card.fx.usableWith?.length === 1 && card.fx.usableWith[0] === 'MeleeWeapon' && (champ.fx.noWeapons || champ.fx.noMelee)) return false
  if (style) {
    const uw = card.fx.usableWith ?? []
    const onlyBare = uw.length === 1 && uw[0] === 'BareHanded', onlyMelee = uw.length === 1 && uw[0] === 'MeleeWeapon'
    if (style === 'bare' && (onlyMelee || card.fx.equip?.melee || card.fx.equip?.weapon)) return false
    if (style === 'melee' && onlyBare) return false
  }
  return true
}

const TARGET_MIX: Record<Section, number> = { mvnt: 14, prep: 3, eqip: 5, cons: 4, arena: 2, boon: 2 }

/** Build a legal, reasonably coherent 30-card deck for a champion. Deterministic for a given RNG. */
export function autoDeck(champ: ChampDef, rng: RNG, rules: RulesConfig, pool: CardDef[] = deckableCards(), style: DeckStyle = defaultStyle(champ, rng)): string[] {
  let ok = pool.filter(c => suitable(champ, c, style, 0))     // castable without outside help
  if (ok.length < 20) ok = pool.filter(c => suitable(champ, c, style, 1))
  const picks: string[] = []
  const count: Record<string, number> = {}
  const add = (c: CardDef) => { picks.push(c.id); count[c.id] = (count[c.id] ?? 0) + 1 }
  // bias toward damage cards: weight attack cards higher inside mvnt
  for (const sec of Object.keys(TARGET_MIX) as Section[]) {
    const cands = ok.filter(c => c.section === sec)
    const bag: CardDef[] = []
    for (const c of cands) { const w = c.fx.attack ? 4 : c.fx.reaction ? 1 : 2; for (let i = 0; i < w; i++) bag.push(c) }
    let guard = 0
    while (picks.filter(id => CARDS[id].section === sec).length < TARGET_MIX[sec] && bag.length && guard++ < 400) {
      const c = rng.pick(bag)
      if ((count[c.id] ?? 0) < rules.maxCopies) add(c)
    }
  }
  let guard = 0
  const all = ok.filter(c => c.section !== 'arena' && c.section !== 'boon')
  while (picks.length < rules.deckSize && all.length && guard++ < 2000) {
    const c = rng.pick(all)
    if ((count[c.id] ?? 0) < rules.maxCopies) add(c)
  }
  while (picks.length < rules.deckSize) add(rng.pick(ok.length ? ok : pool))
  return picks.slice(0, rules.deckSize)
}
export { STATS }
