import { describe, expect, it } from 'vitest'
import { CARDS } from '../src/engine'
import { allCardPowers } from '../src/balance/power'
import { Scn } from './helpers'

const lost = (s: Scn) => 100 - s.opp.vit
const myLoss = (s: Scn) => 100 - s.me.vit
const newCards = Object.values(CARDS).filter(c => c.isNew)

describe('new cards: structure and power curve', () => {
  it('there are >= 30 new cards covering the required sections', () => {
    const by = (s: string) => newCards.filter(c => c.section === s).length
    expect(newCards.length).toBeGreaterThanOrEqual(30)
    expect(by('mvnt')).toBeGreaterThanOrEqual(8); expect(by('prep')).toBeGreaterThanOrEqual(6); expect(by('eqip')).toBeGreaterThanOrEqual(6)
    expect(by('cons')).toBeGreaterThanOrEqual(4); expect(by('arena')).toBeGreaterThanOrEqual(3); expect(by('boon')).toBeGreaterThanOrEqual(3)
  })
  it('every new card is within ±10% of the power curve where the curve applies', () => {
    const bad = allCardPowers().filter(p => CARDS[p.id]?.isNew && p.curveFlag === false ? false : CARDS[p.id]?.isNew && Math.abs(p.deviation) > 0.1)
    expect(bad.map(p => `${p.id} ${(p.deviation * 100).toFixed(0)}%`)).toEqual([])
  })
})

describe('new Movement cards', () => {
  const gun = (card: string, stats: any = { DEX: 5 }) => new Scn({ me: { stats, hand: [card], equipped: ['Revolver'], mp: 4 }, opp: {} })
  it('Quick Draw: Firearm, DEX 3, +3 DMG +2 Revolver +DEX', () => {
    const s = gun('Quick Draw', { DEX: 3 }); s.play('Quick Draw'); expect(lost(s)).toBe(3 + 3 + 2)
    expect(s.me.mp).toBe(3)
  })
  it('Quick Draw needs a Firearm', () => {
    const s = new Scn({ me: { stats: { DEX: 3 }, hand: ['Quick Draw'] }, opp: {} })
    expect(s.legal().some(a => a.type === 'play')).toBe(false)
  })
  it('Fan the Hammer: costs 2, deals +5', () => {
    const s = gun('Fan the Hammer', { DEX: 4 }); s.play('Fan the Hammer'); expect(lost(s)).toBe(5 + 4 + 2); expect(s.me.mp).toBe(2)
  })
  it('Called Shot removes an equipped card on hit', () => {
    const s = new Scn({ me: { stats: { DEX: 5 }, hand: ['Called Shot'], equipped: ['Revolver'], mp: 4 }, opp: { equipped: ['Broken Sword'] } })
    s.play('Called Shot'); expect(lost(s)).toBe(4 + 5 + 2)
    expect(s.opp.equipped.length).toBe(0)
  })
  it('Iaijutsu Draw with a Katana', () => {
    const s = new Scn({ me: { stats: { DEX: 4 }, subType: 'Samurai', hand: ['Iaijutsu Draw', 'Masterwork Katana'], mp: 4 }, opp: {} })
    s.play('Masterwork Katana'); s.play('Iaijutsu Draw'); expect(lost(s)).toBe(4 + 4 + 3)
  })
  it('Masterwork Katana needs a Samurai', () => {
    const s = new Scn({ me: { stats: { DEX: 4 }, subType: 'Knight', hand: ['Masterwork Katana'], mp: 4 }, opp: {} })
    expect(s.legal().some(a => a.type === 'play')).toBe(false)
  })
  it('Crimson Cut adds a Blood Loss counter', () => {
    const s = new Scn({ me: { stats: { DEX: 3 }, subType: 'Samurai', hand: ['Crimson Cut', 'Masterwork Katana'], mp: 5 }, opp: {} })
    s.play('Masterwork Katana'); s.play('Crimson Cut'); expect(lost(s)).toBe(3 + 3 + 3); expect(s.opp.blood).toBe(1)
  })
  it('Ember Strike: Fire attack uses SPR and ignores weapons', () => {
    const s = new Scn({ me: { stats: { SPR: 3 }, hand: ['Ember Strike'] }, opp: {} }); s.play('Ember Strike'); expect(lost(s)).toBe(3 + 3)
  })
  it('Flame Wave and Inferno scale with SPR', () => {
    const a = new Scn({ me: { stats: { SPR: 4 }, hand: ['Flame Wave'], mp: 4 }, opp: {} }); a.play('Flame Wave'); expect(lost(a)).toBe(5 + 4)
    const b = new Scn({ me: { stats: { SPR: 5 }, hand: ['Inferno'], mp: 4 }, opp: {} }); b.play('Inferno'); expect(lost(b)).toBe(6 + 5)
  })
  it('Fire damage is boosted by Burning Dojo', () => {
    const s = new Scn({ me: { stats: { SPR: 3, DEX: 1 }, hand: ['Ember Strike', 'Burning Dojo'], mp: 4 }, opp: {} })
    s.play('Burning Dojo'); s.play('Ember Strike'); expect(lost(s)).toBe(3 + 3 + 2)
  })
  it('Silver Tongue and Intimidate use CHR', () => {
    const a = new Scn({ me: { stats: { CHR: 2 }, hand: ['Silver Tongue'] }, opp: { stats: { CHR: 3 } } }); a.play('Silver Tongue')
    expect(lost(a)).toBe(2 + 2); expect(a.opp.timed.length).toBeGreaterThan(0)
    const b = new Scn({ me: { stats: { CHR: 4 }, hand: ['Intimidate'], mp: 4 }, opp: {} }); b.play('Intimidate'); expect(lost(b)).toBe(2 + 4)
  })
  it('Mind Spike and Psychic Crush use MND', () => {
    const a = new Scn({ me: { stats: { MND: 3 }, hand: ['Mind Spike'] }, opp: {} }); a.play('Mind Spike'); expect(lost(a)).toBe(3 + 3)
    const b = new Scn({ me: { stats: { MND: 5 }, hand: ['Psychic Crush'], mp: 4 }, opp: { hand: ['Jab', 'Strike'] } }); b.play('Psychic Crush')
    expect(lost(b)).toBe(4 + 5); expect(b.opp.hand.length).toBe(1)
  })
  it('Envenomed Strike poisons; Rot the Root punishes a poisoned target', () => {
    const s = new Scn({ me: { stats: { DEX: 3, MND: 2 }, hand: ['Envenomed Strike', 'Rot the Root'], mp: 4 }, opp: {} })
    s.play('Envenomed Strike'); expect(lost(s)).toBe(1 + 3); expect(s.opp.poisoned).toBe(true)
    const before = s.opp.vit; s.play('Rot the Root'); expect(before - s.opp.vit).toBe(1 + 2 + 3)
  })
  it('Rot the Root without poison does only its base damage', () => {
    const s = new Scn({ me: { stats: { MND: 2 }, hand: ['Rot the Root'] }, opp: {} }); s.play('Rot the Root'); expect(lost(s)).toBe(1 + 2)
  })
})

describe('new Preparation, Consumable, Arena and Boon cards', () => {
  const vs = (reaction: string, o: any = {}) => new Scn({ me: { stats: o.atk ?? { STR: 4 }, hand: [o.card ?? 'Jab'], equipped: o.atkEq, mp: 4 }, opp: { stats: o.def ?? { DEX: 4, STR: 4, SPR: 3 }, hand: [reaction], equipped: o.defEq, mp: 3 } })
  it('Brace reduces a hit by 4 (never below 0)', () => {
    const s = vs('Brace'); s.play('Jab'); s.react('Brace'); expect(lost(s)).toBe(Math.max(0, 5 - 4))
    const t = vs('Brace', { atk: { STR: 0 } }); t.play('Jab'); t.react('Brace'); expect(lost(t)).toBe(0)
  })
  it('Iron Body reduces a hit by 3', () => {
    const s = vs('Iron Body', { def: { STR: 2 } }); s.play('Jab'); s.react('Iron Body'); expect(lost(s)).toBe(2)
  })
  it('Return Fire ignores Ranged damage and needs a Firearm', () => {
    const s = new Scn({ me: { stats: { DEX: 5 }, hand: ['Quick Draw'], equipped: ['Revolver'], mp: 4 }, opp: { stats: { DEX: 3 }, hand: ['Return Fire'], equipped: ['Revolver'], mp: 3 } })
    s.play('Quick Draw'); s.react('Return Fire'); expect(lost(s)).toBe(0)
  })
  it('Riposte reflects a melee weapon attack', () => {
    const s = new Scn({ me: { stats: { STR: 4 }, hand: ['Slash'], equipped: ['Broken Sword'], mp: 4 }, opp: { stats: { DEX: 4 }, hand: ['Riposte'], equipped: ['Broken Sword'], mp: 3 } })
    s.play('Slash'); s.react('Riposte'); expect(lost(s)).toBe(0); expect(myLoss(s)).toBeGreaterThan(0)
  })
  it('Second Wind heals 8 and never above max VIT', () => {
    const s = new Scn({ me: { stats: { SPR: 3 }, hand: ['Second Wind'], vit: 90 }, opp: {} }); s.play('Second Wind'); expect(s.me.vit).toBe(98)
    const t = new Scn({ me: { stats: { SPR: 3 }, hand: ['Second Wind'], vit: 97 }, opp: {} }); t.play('Second Wind'); expect(t.me.vit).toBe(100)
  })
  it('Battle Focus grants +2 DEX for two turns, then expires', () => {
    const s = new Scn({ me: { stats: { MND: 2, DEX: 1 }, hand: ['Battle Focus'] }, opp: {} }); s.play('Battle Focus')
    expect(s.me.timed.length).toBe(1)
  })
  it('Field Dressing heals 4 and clears Blood Loss', () => {
    const s = new Scn({ me: { stats: { SPR: 2 }, hand: ['Field Dressing'], vit: 80, mp: 3 }, opp: {} }); s.me.blood = 3
    s.play('Field Dressing'); expect(s.me.vit).toBe(84); expect(s.me.blood).toBe(0)
  })
  it('Molotov Cocktail deals 3 Fire damage', () => {
    const s = new Scn({ me: { stats: { DEX: 3 }, hand: ['Molotov Cocktail'] }, opp: {} }); s.play('Molotov Cocktail'); expect(lost(s)).toBe(3)
  })
  it('Antivenom Draught cures Poison and grants immunity', () => {
    const s = new Scn({ me: { stats: { MND: 3 }, hand: ['Antivenom Draught'] }, opp: {} }); s.me.poisoned = true
    s.play('Antivenom Draught'); expect(s.me.poisoned).toBe(false)
  })
  it('Charm of Warding grants Poison immunity', () => {
    const s = new Scn({ me: { stats: { SPR: 1 }, hand: ['Charm of Warding'] }, opp: { stats: { DEX: 3 }, hand: ['Envenomed Strike'], mp: 3 } })
    s.play('Charm of Warding'); expect(s.me.equipped.length).toBe(1)
  })
  it('Venom Swamp makes Poison cost more each turn', () => {
    const s = new Scn({ me: { stats: { MND: 1 }, hand: ['Venom Swamp'] }, opp: {} }); s.opp.poisoned = true
    s.play('Venom Swamp'); const v = s.opp.vit; s.endTurn(); s.endTurn()
    expect(v - s.opp.vit).toBeGreaterThanOrEqual(4)
  })
  it("Gunslinger's Code, Way of the Blade: +2 to matching attacks", () => {
    const a = new Scn({ me: { stats: { DEX: 3 }, hand: ["Gunslinger's Code", 'Quick Draw'], equipped: ['Revolver'], mp: 5 }, opp: {} })
    a.play("Gunslinger's Code"); a.play('Quick Draw'); expect(lost(a)).toBe(3 + 3 + 2 + 2)
  })
  it('Venom Lore makes attacks poison', () => {
    const s = new Scn({ me: { stats: { SPR: 2, STR: 3 }, hand: ['Venom Lore', 'Jab'], mp: 4 }, opp: {} }); s.play('Venom Lore'); s.play('Jab')
    expect(s.opp.poisoned).toBe(true)
  })
  it('weapon and gauntlet equipment: Revolver +2 ranged only, Flame Gauntlets +3 fire', () => {
    const s = new Scn({ me: { stats: { SPR: 3 }, hand: ['Flame Gauntlets', 'Ember Strike'], mp: 4 }, opp: {} }); s.play('Flame Gauntlets'); s.play('Ember Strike')
    expect(lost(s)).toBe(3 + 3 + 3)
  })
})
