import { applyAction, CARDS, createMatch, equipCardForTest, getLegalActions, newInst, RNG, type Action, type CardInst, type ChampDef, type ChampionEffects, type GameState, type PlayerIndex, type RulesConfig, type Stat } from './engine-shim'

export function mkChamp(name: string, stats: Partial<Record<'VIT' | Stat, number>> = {}, o: { movement?: number; type?: string; subType?: string; fx?: ChampionEffects } = {}): ChampDef {
  const st = { VIT: 100, STR: 0, DEX: 0, MND: 0, SPR: 0, CHR: 0, ...stats }
  return {
    id: name, scale: 'legacy', tier: 3, isNew: false,
    data: { section: 'Champs', name, image: { file: null }, text: '', stats: st, tier: 3, movement: o.movement ?? 3, type: o.type ?? 'Humanoid', subType: o.subType ?? '', level: 1, status: 'designed' },
    fx: o.fx ?? { tags: ['Humanoid'] },
  }
}

export interface Side { stats?: Partial<Record<'VIT' | Stat, number>>; movement?: number; type?: string; subType?: string; fx?: ChampionEffects; hand?: string[]; equipped?: string[]; mp?: number; vit?: number }
export interface ScnOpts { me?: Side; opp?: Side; rules?: Partial<RulesConfig>; seed?: number }

export const id = (name: string): string => {
  if (CARDS[name]) return name
  const hits = Object.keys(CARDS).filter(k => k.endsWith('/' + name))
  if (hits.length !== 1) throw new Error(`ambiguous or unknown card "${name}": ${hits}`)
  return hits[0]
}

export class Scn {
  s: GameState
  constructor(o: ScnOpts = {}) {
    const a = mkChamp('Hero', o.me?.stats, { movement: o.me?.movement, type: o.me?.type, subType: o.me?.subType, fx: o.me?.fx })
    const b = mkChamp('Villain', o.opp?.stats, { movement: o.opp?.movement, type: o.opp?.type, subType: o.opp?.subType, fx: o.opp?.fx })
    const filler = Array(30).fill('mvnt/Jab')
    this.s = createMatch({ champions: [a, b], decks: [filler, filler], seed: o.seed ?? 1, rules: { firstPlayer: 'player0', ...(o.rules ?? {}) }, logging: true })
    const s = this.s
    for (const p of s.players) { p.deck.push(...p.hand.splice(0)); p.mp = 0 }
    s.active = 0; s.toAct = 0; s.phase = 'main'; s.turn = 1; s.roundTurn = 1
    for (const [i, side] of [[0, o.me], [1, o.opp]] as [PlayerIndex, Side | undefined][]) {
      const p = s.players[i]
      p.mp = side?.mp ?? 3
      for (const c of side?.hand ?? []) this.give(i, c)
      for (const c of side?.equipped ?? []) this.equip(i, c)
      if (side?.vit !== undefined) p.vit = side.vit
    }
  }
  get me() { return this.s.players[0] }
  get opp() { return this.s.players[1] }
  give(i: PlayerIndex, name: string): CardInst {
    const inst = newInst(this.s, CARDS[id(name)])
    this.s.players[i].hand.push(inst)
    return inst
  }
  equip(i: PlayerIndex, name: string, grip?: 1 | 2): CardInst {
    const inst = newInst(this.s, CARDS[id(name)])
    equipCardForTest(this.s, this.s.players[i], inst, grip)
    return inst
  }
  find(i: PlayerIndex, name: string): CardInst {
    const c = this.s.players[i].hand.find(h => h.def.id === id(name))
    if (!c) throw new Error(`${name} not in hand of player ${i}`)
    return c
  }
  act(a: Action) { return applyAction(this.s, a) }
  /** Play a card from player 0's hand (must be active). */
  play(name: string, extra: Partial<Extract<Action, { type: 'play' }>> = {}) {
    return this.act({ type: 'play', uid: this.find(this.s.active, name).uid, ...extra })
  }
  react(name: string) { return this.act({ type: 'react', uid: this.find(this.s.toAct, name).uid }) }
  pass() { return this.act({ type: 'pass' }) }
  endTurn() {
    const r = this.act({ type: 'endTurn' })
    // auto-discard to the hand limit like a player would
    while (this.s.phase === 'discard') this.act({ type: 'discard', uid: this.s.players[this.s.toAct].hand[0].uid })
    return r
  }
  legal() { return getLegalActions(this.s) }
  logText(): string { return this.s.log!.map(l => l.msg).join('\n') }
  rngSeed(seed: number) { this.s.rng = new RNG(seed) }
}
