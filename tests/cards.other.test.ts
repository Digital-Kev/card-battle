import { describe, expect, it } from 'vitest'
import { effStat, effectiveReq, RNG, CARDS } from '../src/engine'
import { Scn } from './helpers'

const lost = (s: Scn) => 100 - s.opp.vit
const myLoss = (s: Scn) => 100 - s.me.vit
const d6 = (seed: number) => new RNG(seed).d6()
/** Attacker is player 0; defender (player 1) holds the reaction card. */
const attackVs = (reaction: string, o: { atk?: string; atkStats?: any; defStats?: any; defEquipped?: string[]; atkEquipped?: string[]; defMp?: number } = {}) =>
  new Scn({ me: { stats: o.atkStats ?? { STR: 4 }, hand: [o.atk ?? 'Jab'], equipped: o.atkEquipped }, opp: { stats: o.defStats ?? { DEX: 2, STR: 2 }, hand: [reaction], equipped: o.defEquipped, mp: o.defMp ?? 3 } })
const asOpp = (s: Scn, f: () => void) => { s.s.active = 1; s.s.toAct = 1; f(); s.s.active = 0; s.s.toAct = 0 }

describe('Preparation cards', () => {
  it('Counter Punch: reverses all damage of a punch back at the attacker', () => {
    const s = attackVs('Counter Punch'); s.play('Jab'); expect(s.s.phase).toBe('respond'); s.react('Counter Punch')
    expect(myLoss(s)).toBe(5); expect(lost(s)).toBe(0); expect(s.opp.mp).toBe(1)
  })
  it('Counter Punch: against a non-punch it simply negates the damage', () => {
    const s = attackVs('Counter Punch', { atk: 'Right Low Kick' }); s.play('Right Low Kick'); s.react('Counter Punch')
    expect(myLoss(s)).toBe(0); expect(lost(s)).toBe(0)
  })
  it('Counter Punch needs DEX 2 and Bare Handed', () => {
    const s = attackVs('Counter Punch', { defStats: { DEX: 1 } }); s.play('Jab'); expect(s.legal().some(a => a.type === 'react')).toBe(false)
    const t = attackVs('Counter Punch', { defEquipped: ['Broken Sword'] }); t.play('Jab'); expect(t.legal().some(a => a.type === 'react')).toBe(false)
  })
  it('Cross Block: blocks a frontal attack but not one from the rear', () => {
    const s = attackVs('Cross Block'); s.play('Jab'); s.react('Cross Block'); expect(myLoss(s)).toBe(0); expect(lost(s)).toBe(0)
    const r = new Scn({ me: { stats: { STR: 4, DEX: 1 }, hand: ['Quick Step', 'Jab'] }, opp: { hand: ['Cross Block'], mp: 3 } })
    r.play('Quick Step'); r.play('Jab')
    expect(r.legal().some(a => a.type === 'react')).toBe(false)   // card cannot apply to a rear attack
    r.pass(); expect(r.opp.vit).toBe(100 - 5)
  })
  it('Quick Block: subtracts a D6 from the damage, never below 0', () => {
    const s = attackVs('Quick Block', { atkStats: { STR: 8 } }); s.rngSeed(7); s.play('Jab'); s.react('Quick Block')
    expect(s.opp.vit).toBe(100 - Math.max(0, 9 - d6(7)))
    const t = attackVs('Quick Block', { atkStats: { STR: 0 } }); t.play('Jab'); t.react('Quick Block'); expect(t.opp.vit).toBe(100)
  })
  it('Quick Block: with Advantage the higher of two dice is subtracted', () => {
    const s = attackVs('Quick Block', { atkStats: { STR: 8 }, defEquipped: ['Lucky Rabbits Foot'] }); s.rngSeed(9)
    const r = new RNG(9); const a = r.d6(), b = r.d6()
    s.play('Jab'); s.react('Quick Block'); expect(s.opp.vit).toBe(100 - Math.max(0, 9 - Math.max(a, b)))
  })
  it('Bear Hug: after you take damage the attacker can make no further movements', () => {
    const s = attackVs('Bear Hug'); s.play('Jab'); expect(s.me.mp).toBe(2); s.react('Bear Hug')
    expect(s.opp.vit).toBe(95); expect(s.me.mp).toBe(0)
  })
  it('Bear Hug does nothing if no damage was taken (attack missed a disengaged champion)', () => {
    const s = attackVs('Bear Hug'); s.opp.disengaged = true; s.play('Jab'); s.react('Bear Hug')
    expect(s.opp.vit).toBe(100); expect(s.me.mp).toBe(2)
  })
  it('Parry (Prep): ignores a melee weapon attack', () => {
    const s = new Scn({ me: { stats: { STR: 4 }, hand: ['Slash'], equipped: ['Broken Sword'] }, opp: { stats: { STR: 1 }, hand: ['prep/Parry'], equipped: ['Broken Sword'], mp: 3 } })
    s.play('Slash'); s.react('prep/Parry'); expect(s.opp.vit).toBe(100)
  })
  it('IT ALL ADDS UP: perpetual that reveals one opposing card each of your turns', () => {
    const s = new Scn({ me: { stats: { MND: 4 }, hand: ['IT ALL ADDS UP'] }, opp: { hand: ['Duck'] } })
    s.play('IT ALL ADDS UP'); expect(s.me.perpetuals.length).toBe(1)
    s.endTurn(); s.endTurn(); expect(s.me.revealed.length).toBe(1)
  })
  it('Fester with Boils: +5 and best of SPR/MND, and wins the round if the target is left under 5 VIT', () => {
    const s = new Scn({ me: { stats: { SPR: 4, MND: 2 }, hand: ['Fester with Boils'] } })
    s.play('Fester with Boils'); expect(lost(s)).toBe(9); expect(s.me.roundWins).toBe(0)
    const w = new Scn({ me: { stats: { SPR: 4, MND: 2 }, hand: ['Fester with Boils'] }, opp: { vit: 12 } })
    w.play('Fester with Boils'); expect(w.me.roundWins).toBe(1); expect(w.s.roundLog[0].reason).toBe('fester')
  })
  it('Fester with Boils does not win at exactly 5 VIT left', () => {
    const w = new Scn({ me: { stats: { SPR: 4, MND: 2 }, hand: ['Fester with Boils'] }, opp: { vit: 14 } })
    w.play('Fester with Boils'); expect(w.opp.vit).toBe(5); expect(w.me.roundWins).toBe(0)
  })
  it('Weave: ignores damage from one movement only', () => {
    const s = new Scn({ me: { stats: { STR: 4 }, hand: ['Jab', 'Jab'] }, opp: { stats: { DEX: 1 }, hand: ['Weave'], mp: 3 } })
    s.play('Jab'); s.react('Weave'); expect(lost(s)).toBe(0)
    s.play('Jab'); expect(s.opp.vit).toBe(95)
  })
  it('Duck: ignores High attacks only', () => {
    const s = attackVs('Duck'); s.play('Jab'); s.react('Duck'); expect(s.opp.vit).toBe(100)       // Jab is high
    const t = attackVs('Duck', { atk: 'Slash', atkEquipped: ['Broken Sword'] }); t.play('Slash'); expect(t.legal().some(a => a.type === 'react')).toBe(false)
  })
  it('Telepathic Strength: +2 STR in the cons slot for 2 turns, then it expires', () => {
    const s = new Scn({ me: { stats: { MND: 3 }, hand: ['Telepathic Strength'] } })
    s.play('Telepathic Strength'); expect(effStat(s.s, s.me, 'STR')).toBe(2); expect(s.me.cons.length).toBe(1)
    s.endTurn(); s.endTurn(); expect(effStat(s.s, s.me, 'STR')).toBe(2)
    s.endTurn(); s.endTurn(); expect(effStat(s.s, s.me, 'STR')).toBe(2)
    s.endTurn(); s.endTurn(); expect(effStat(s.s, s.me, 'STR')).toBe(0); expect(s.me.cons.length).toBe(0)
  })
  it('Static Field: at the end of your turn every Cybernetic champion loses 5 VIT', () => {
    const s = new Scn({ me: { stats: { MND: 5 }, hand: ['Static Field'] }, opp: { equipped: ['Cybernetic Arm'] } })
    s.play('Static Field'); s.endTurn(); expect(s.opp.vit).toBe(95); expect(s.me.vit).toBe(100)
  })
})

describe('Equipment', () => {
  const eq = (name: string, stats: any, extra: any = {}) => new Scn({ me: { stats, hand: [name], ...extra } })
  it('Broken Sword: a weapon with no bonus', () => {
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Broken Sword', 'Slash'] } }); s.play('Broken Sword'); s.play('Slash'); expect(lost(s)).toBe(4)
  })
  it('Bo Staff: 2H and Reach hits a disengaged champion', () => {
    const s = new Scn({ me: { stats: { DEX: 1, STR: 1 }, hand: ['Bo Staff', 'Slash'] } })
    s.play('Bo Staff'); expect(s.me.equipped[0].def.fx.equip?.hands).toBe(2)
    s.opp.disengaged = true; s.play('Slash'); expect(lost(s)).toBe(3)
  })
  it('Falchion: STR 2; cannot be 2-handed while a shield holds a hand', () => {
    expect(eq('Falchion', { STR: 1 }).play('Falchion').ok).toBe(false)
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Falchion'], equipped: ['Round Brass Shield'] } })
    expect(s.play('Falchion', { grip: 2 }).ok).toBe(false); expect(s.play('Falchion', { grip: 1 }).ok).toBe(true)
  })
  it('Bloodletting Knife: attacks add 1 Blood Loss counter', () => {
    const s = new Scn({ me: { stats: { DEX: 1 }, hand: ['Bloodletting Knife', 'Slash'] } }); s.play('Bloodletting Knife'); s.play('Slash')
    expect(s.opp.blood).toBe(1); expect(lost(s)).toBe(3)
  })
  it('Glass Wrapped Fists: Bare Handed 2H, attacks add 2 Blood Loss; blocks weapons', () => {
    const s = new Scn({ me: { stats: { DEX: 2 }, hand: ['Glass Wrapped Fists', 'Jab', 'Broken Sword'], mp: 5 } })
    s.play('Glass Wrapped Fists'); s.play('Jab'); expect(s.opp.blood).toBe(2); expect(lost(s)).toBe(3)
    expect(s.play('Broken Sword').ok).toBe(false)
  })
  it('Glass Wrapped Fists cannot be worn with a melee weapon equipped', () => {
    expect(new Scn({ me: { stats: { DEX: 2 }, hand: ['Glass Wrapped Fists'], equipped: ['Broken Sword'] } }).play('Glass Wrapped Fists').ok).toBe(false)
  })
  it.each([['Strength', 'STR'], ['Dexterity', 'DEX'], ['Mind', 'MND'], ['Spirit', 'SPR'], ['Charisma', 'CHR']] as const)('Ring of %s: +1 %s', (n, st) => {
    const s = new Scn({ me: { hand: ['Ring of ' + n] } }); s.play('Ring of ' + n); expect(effStat(s.s, s.me, st)).toBe(1)
  })
  it('Club: 1H +1, 2H +2', () => {
    const a = new Scn({ me: { stats: { STR: 1 }, hand: ['Club', 'Slash'] } }); a.play('Club', { grip: 1 }); a.play('Slash'); expect(lost(a)).toBe(2 + 1 + 1)
    const b = new Scn({ me: { stats: { STR: 1 }, hand: ['Club', 'Slash'] } }); b.play('Club', { grip: 2 }); b.play('Slash'); expect(lost(b)).toBe(2 + 1 + 2)
  })
  it("Demon Hunter's Club: needs STR 4; 1H +4 / 2H +5", () => {
    expect(eq("Demon Hunter's Club", { STR: 3 }).play("Demon Hunter's Club").ok).toBe(false)
    const b = new Scn({ me: { stats: { STR: 4 }, hand: ["Demon Hunter's Club", 'Slash'] } }); b.play("Demon Hunter's Club", { grip: 2 }); b.play('Slash'); expect(lost(b)).toBe(2 + 4 + 5)
    const c = new Scn({ me: { stats: { STR: 4 }, hand: ["Demon Hunter's Club", 'Slash'] } }); c.play("Demon Hunter's Club", { grip: 1 }); c.play('Slash'); expect(lost(c)).toBe(2 + 4 + 4)
  })
  it('Claymore: 2H +2 with Reach', () => {
    const s = new Scn({ me: { stats: { STR: 2, DEX: 1 }, hand: ['Claymore', 'Slash'] } }); s.play('Claymore'); s.opp.disengaged = true; s.play('Slash')
    expect(lost(s)).toBe(2 + 2 + 2)
  })
  it('World Splitting Axe: 2H +5 and removes the opponent Arena when equipped', () => {
    const s = new Scn({ me: { stats: { STR: 5 }, hand: ['World Splitting Axe', 'Slash'] }, opp: { hand: ['Town Square'] } })
    asOpp(s, () => s.play('Town Square'))
    s.play('World Splitting Axe'); expect(s.opp.arena).toBeNull(); s.play('Slash'); expect(lost(s)).toBe(2 + 5 + 5)
  })
  it('Sky Splitting Sword: 2H +5, DEX 5, removes the arena', () => {
    const s = new Scn({ me: { stats: { DEX: 5 }, hand: ['Sky Splitting Sword', 'Slice'] }, opp: { hand: ['Town Square'] } })
    asOpp(s, () => s.play('Town Square'))
    s.play('Sky Splitting Sword'); expect(s.opp.arena).toBeNull(); s.play('Slice'); expect(lost(s)).toBe(1 + 5 + 5 + 1)
  })
  it('Snake Fang Fists: bare handed +1 and poisons; poison costs 2 VIT each of their turns until cured', () => {
    const s = new Scn({ me: { stats: { DEX: 2 }, hand: ['Snake Fang Fists', 'Jab'] } }); s.play('Snake Fang Fists'); s.play('Jab')
    expect(lost(s)).toBe(1 + 2 + 1); expect(s.opp.poisoned).toBe(true)
    s.endTurn(); expect(s.opp.vit).toBe(100 - 4 - 2)
  })
  it('Stab Proof Vest: prevents Blood Loss counter build-up', () => {
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Ripping Slash'], equipped: ['Broken Sword'] }, opp: { equipped: ['Stab Proof Vest'] } })
    s.play('Ripping Slash'); expect(s.opp.blood).toBe(0)
  })
  it('Spiked Boxing Gloves: punches +2 and 1 Blood Loss', () => {
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Spiked Boxing Gloves', 'Jab'] } }); s.play('Spiked Boxing Gloves'); s.play('Jab')
    expect(lost(s)).toBe(1 + 2 + 2); expect(s.opp.blood).toBe(1)
  })
  it('Upper Exo-Suit: Humanoids only, STR +3, punches +1', () => {
    const s = new Scn({ me: { stats: { STR: 1, MND: 1 }, hand: ['Upper Exo-Suit', 'Jab'], mp: 4 } }); s.play('Upper Exo-Suit'); expect(effStat(s.s, s.me, 'STR')).toBe(4)
    s.play('Jab'); expect(lost(s)).toBe(1 + 4 + 1)
    const w = new Scn({ me: { stats: { STR: 1, MND: 1 }, type: 'BeastKin', fx: { tags: ['BeastKin'] }, hand: ['Upper Exo-Suit'], mp: 4 } }); expect(w.play('Upper Exo-Suit').ok).toBe(false)
  })
  it('Round Brass Shield: +5 max VIT and -1 from melee weapon attacks', () => {
    const s = new Scn({ me: { stats: { STR: 1 }, hand: ['Round Brass Shield'] }, opp: { stats: { STR: 4 }, hand: ['Slash'], equipped: ['Broken Sword'] } })
    s.play('Round Brass Shield'); expect(s.me.vit).toBe(105)
    s.endTurn(); s.play('Slash'); expect(s.me.vit).toBe(105 - (2 + 4 - 1))
  })
  it('Shield max-VIT bonus is lost when the shield is removed (VIT is capped)', () => {
    const s = new Scn({ me: { stats: { STR: 1 }, hand: ['Round Brass Shield'] } })
    s.play('Round Brass Shield'); expect(s.me.vit).toBe(105)
    s.act({ type: 'unequip', uid: s.me.equipped[0].uid }); expect(s.me.vit).toBe(100)
  })
  it('Parry Buckler: ignores one melee attack per turn', () => {
    const s = new Scn({ me: { stats: { DEX: 2 }, hand: ['Parry Buckler'] }, opp: { stats: { STR: 4 }, hand: ['Slash', 'Slash'], equipped: ['Broken Sword'] } })
    s.play('Parry Buckler'); s.endTurn(); s.play('Slash'); expect(s.me.vit).toBe(100); s.play('Slash'); expect(s.me.vit).toBe(100 - 6)
  })
  it("Knights' Heavy Shield: Knight only, +5 VIT, -3 melee", () => {
    const k = new Scn({ me: { stats: { STR: 4 }, subType: 'Knight', hand: ["Knights' Heavy Shield"], equipped: ['Broken Sword'] }, opp: { stats: { STR: 4 }, hand: ['Slash'], equipped: ['Broken Sword'] } })
    k.play("Knights' Heavy Shield"); expect(k.me.vit).toBe(105); k.endTurn(); k.play('Slash'); expect(k.me.vit).toBe(105 - (2 + 4 - 3))
    const n = new Scn({ me: { stats: { STR: 4 }, hand: ["Knights' Heavy Shield"], equipped: ['Broken Sword'] } }); expect(n.play("Knights' Heavy Shield").ok).toBe(false)
  })
  it('Tower Shield: STR5+DEX3, +10 VIT, -5 melee, and damage never goes below 0', () => {
    const s = new Scn({ me: { stats: { STR: 5, DEX: 3 }, hand: ['Tower Shield'] }, opp: { stats: { STR: 0 }, hand: ['Slash'], equipped: ['Broken Sword'] } })
    s.play('Tower Shield'); expect(s.me.vit).toBe(110); expect(s.me.mp).toBe(0); s.endTurn(); s.play('Slash'); expect(s.me.vit).toBe(110)
  })
  it('Arm Mounted Crossbow: +2 damage and Reach', () => {
    const s = new Scn({ me: { stats: { DEX: 2 }, hand: ['Arm Mounted Crossbow', 'Jab'] } }); s.play('Arm Mounted Crossbow'); s.opp.disengaged = true; s.play('Jab')
    expect(lost(s)).toBe(1 + 2 + 2)
  })
  it('Cybernetic Arm: champion becomes Cybernetic and equipment STR requirements drop by 1', () => {
    const s = new Scn({ me: { stats: { MND: 1 }, hand: ['Cybernetic Arm', 'Club'] } })
    expect(s.play('Club').ok).toBe(false)          // needs STR 1
    s.play('Cybernetic Arm'); expect(s.play('Club').ok).toBe(true)
  })
  it('Technorganic Limb: STR +1 and equipment STR requirements -2', () => {
    const s = new Scn({ me: { stats: { MND: 3 }, hand: ['Technorganic Limb', 'Falchion'] } })
    s.play('Technorganic Limb'); expect(effStat(s.s, s.me, 'STR')).toBe(1); expect(effectiveReq(s.s, s.me, CARDS['eqip/Falchion'], 'STR')).toBe(0)
    expect(s.play('Falchion').ok).toBe(true)
  })
  it('Lucky Rabbits Foot: Advantage on die rolls', () => {
    const s = new Scn({ me: { stats: { CHR: 3, STR: 3 }, hand: ['Lucky Rabbits Foot', 'Crushing Blows'], mp: 5 } })
    s.play('Lucky Rabbits Foot'); s.rngSeed(2); const r = new RNG(2); const a = r.d6(), b = r.d6()
    s.play('Crushing Blows'); expect(lost(s)).toBe(Math.max(a, b) * 3)
  })
  it('wearable slots: 2 by default, 4 for the Fist Fighter, who also cannot wield weapons', () => {
    const s = new Scn({ me: { hand: ['Ring of Strength', 'Ring of Mind', 'Ring of Spirit'], mp: 5 } })
    s.play('Ring of Strength'); s.play('Ring of Mind'); expect(s.play('Ring of Spirit').ok).toBe(false)
    const f = new Scn({ me: { hand: ['Ring of Strength', 'Ring of Mind', 'Ring of Spirit', 'Broken Sword'], mp: 5, fx: { tags: ['Humanoid', 'MartialArtist'], noWeapons: true, wearableSlots: 4 } } })
    expect(f.play('Ring of Strength').ok && f.play('Ring of Mind').ok && f.play('Ring of Spirit').ok).toBe(true); expect(f.play('Broken Sword').ok).toBe(false)
  })
})

describe('Consumables', () => {
  it('Refreshing Beverage: +1 Movement on your next turn only', () => {
    const s = new Scn({ me: { hand: ['Refreshing Beverage'], movement: 3 } }); s.play('Refreshing Beverage')
    s.endTurn(); s.endTurn(); expect(s.me.mp).toBe(4)
    s.endTurn(); s.endTurn(); expect(s.me.mp).toBe(3)
  })
  it('Healing Gourd: restores 10 VIT but never above max', () => {
    const a = new Scn({ me: { hand: ['Healing Gourd'], vit: 85 } }); a.play('Healing Gourd'); expect(a.me.vit).toBe(95)
    const b = new Scn({ me: { hand: ['Healing Gourd'], vit: 95 } }); b.play('Healing Gourd'); expect(b.me.vit).toBe(100)
  })
  it('Salt Cured Beef: +1 STR for 3 turns', () => {
    const s = new Scn({ me: { hand: ['Salt Cured Beef'] } }); s.play('Salt Cured Beef'); expect(effStat(s.s, s.me, 'STR')).toBe(1)
    for (let i = 0; i < 3; i++) { s.endTurn(); s.endTurn(); expect(effStat(s.s, s.me, 'STR')).toBe(1) }
    s.endTurn(); s.endTurn(); expect(effStat(s.s, s.me, 'STR')).toBe(0)
  })
  it('Bandages: remove all Blood Loss counters', () => {
    const s = new Scn({ me: { hand: ['Bandages'] } }); s.me.blood = 4; s.play('Bandages'); expect(s.me.blood).toBe(0)
  })
  it('Throwing Knife: exactly 1 damage, no stat bonus', () => {
    const s = new Scn({ me: { stats: { DEX: 5 }, hand: ['Throwing Knife'] } }); s.play('Throwing Knife'); expect(lost(s)).toBe(1)
  })
  it('Kunai: three coin calls, 2 damage per correct call', () => {
    const s = new Scn({ me: { stats: { DEX: 1 }, hand: ['Kunai'] } }); s.rngSeed(21); const r = new RNG(21); let hits = 0
    for (let i = 0; i < 3; i++) if (r.coin() === r.coin()) hits++
    s.play('Kunai'); expect(lost(s)).toBe(hits * 2)
  })
  it('Stick of Dynamite: 5 damage to an engaged opponent, none to a disengaged one', () => {
    const s = new Scn({ me: { hand: ['Stick of Dynamite'] } }); s.play('Stick of Dynamite'); expect(lost(s)).toBe(5)
    const d = new Scn({ me: { hand: ['Stick of Dynamite'] } }); d.opp.disengaged = true; d.play('Stick of Dynamite'); expect(lost(d)).toBe(0)
  })
  it('Pain Pills: ignore all damage for 3 turns, then the banked damage lands', () => {
    const s = new Scn({ me: { stats: { MND: 1 }, hand: ['Pain Pills'] }, opp: { stats: { STR: 4 }, hand: ['Jab', 'Jab', 'Jab', 'Jab', 'Jab', 'Jab'], movement: 1 } })
    s.play('Pain Pills'); s.endTurn()
    s.play('Jab'); expect(s.me.vit).toBe(100); expect(s.me.painBank).toBe(5)
    s.endTurn(); s.endTurn(); s.play('Jab'); s.endTurn(); s.endTurn(); s.play('Jab')
    expect(s.me.vit).toBe(100); expect(s.me.painBank).toBe(15)
    s.endTurn(); s.endTurn(); s.endTurn()          // start of my 4th turn: pills wear off
    expect(s.me.vit).toBe(85); expect(s.me.cons.length).toBe(0)
  })
  it('Liquid Courage / Holy Sacrament: +2 CHR/SPR and -1 DEX for 2 turns', () => {
    const s = new Scn({ me: { stats: { CHR: 1, SPR: 1, DEX: 2 }, hand: ['Liquid Courage', 'Holy Sacrament'] } })
    s.play('Liquid Courage'); s.play('Holy Sacrament')
    expect(effStat(s.s, s.me, 'CHR')).toBe(3); expect(effStat(s.s, s.me, 'SPR')).toBe(3); expect(effStat(s.s, s.me, 'DEX')).toBe(0)
    for (let i = 0; i < 3; i++) { s.endTurn(); s.endTurn() }
    expect(effStat(s.s, s.me, 'DEX')).toBe(2)
    expect(s.me.cons.length).toBe(0)
  })
  it('Charcoal Medicine: cures poison', () => {
    const s = new Scn({ me: { stats: { MND: 1 }, hand: ['Charcoal Medicine'] } }); s.me.poisoned = true; s.play('Charcoal Medicine'); expect(s.me.poisoned).toBe(false)
  })
  it('Caltrops: opponent has 1 less Movement on their next turn only', () => {
    const s = new Scn({ me: { stats: { DEX: 1 }, hand: ['Caltrops'] }, opp: { movement: 3 } }); s.play('Caltrops')
    s.endTurn(); expect(s.opp.mp).toBe(2); s.endTurn(); s.endTurn(); expect(s.opp.mp).toBe(3)
  })
  it('Stone Skin Elixir: half incoming damage (rounded down); Fire is negated', () => {
    const s = new Scn({ me: { hand: ['Stone Skin Elixir'] }, opp: { stats: { STR: 6 }, hand: ['Jab', 'Stick of Dynamite'], mp: 3 } })
    s.play('Stone Skin Elixir'); s.endTurn(); s.play('Jab'); expect(s.me.vit).toBe(100 - 3)
    s.play('Stick of Dynamite'); expect(s.me.vit).toBe(97)
  })
  it('Coagulated Concoction: heal 1 VIT for every VIT the opponent loses', () => {
    const s = new Scn({ me: { stats: { SPR: 1, STR: 4 }, hand: ['Coagulated Concoction', 'Jab'], vit: 80 } })
    s.play('Coagulated Concoction'); s.play('Jab'); expect(lost(s)).toBe(5); expect(s.me.vit).toBe(85)
  })
})

describe('Arena cards', () => {
  it.each([['Caveside Painting', 'STR'], ['Mountain Side', 'DEX'], ['Library Courtyard', 'MND'], ['Meditation Chamber', 'SPR'], ['Town Square', 'CHR']] as const)('%s: both champions +1 %s', (n, st) => {
    const s = new Scn({ me: { hand: [n] } }); s.play(n); expect(effStat(s.s, s.me, st)).toBe(1); expect(effStat(s.s, s.opp, st)).toBe(1); expect(s.me.arena?.def.name).toBe(n)
  })
  it('Playing a new Arena discards the old one', () => {
    const s = new Scn({ me: { hand: ['Mountain Side', 'Town Square'] } }); s.play('Mountain Side'); s.play('Town Square')
    expect(s.me.arena?.def.name).toBe('Town Square'); expect(s.me.discard.map(c => c.def.name)).toContain('Mountain Side')
  })
  it('Operating Room: 3 Blood Loss counters fall off each champion at the end of their turn', () => {
    const s = new Scn({ me: { hand: ['Operating Room'] } }); s.play('Operating Room'); s.me.blood = 7
    s.endTurn(); expect(s.me.blood).toBe(4); expect(s.me.vit).toBe(100)
  })
  it('Operating Room raises the Blood Loss threshold to 9', () => {
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Ripping Slash', 'Ripping Slash'], equipped: ['Broken Sword'] }, opp: { hand: ['Operating Room'] } })
    asOpp(s, () => s.play('Operating Room'))
    s.opp.blood = 6; s.play('Ripping Slash'); expect(s.opp.blood).toBe(7); expect(s.opp.vit).toBe(97)
    s.opp.blood = 8; s.play('Ripping Slash')      // 94 → blood 9 triggers: lose floor(94/2) = 47
    expect(s.opp.blood).toBe(0); expect(s.opp.vit).toBe(47)
  })
  it('Highwire Act: champions with DEX < 3 have -1 Movement', () => {
    const s = new Scn({ me: { stats: { DEX: 3 }, hand: ['Highwire Act'], movement: 3 }, opp: { stats: { DEX: 2 }, movement: 3 } })
    s.play('Highwire Act'); s.endTurn(); expect(s.opp.mp).toBe(2); s.endTurn(); expect(s.me.mp).toBe(3)
  })
  it('Gravity Chamber: champions with STR < 3 have -1 Movement', () => {
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Gravity Chamber'], movement: 3 }, opp: { stats: { STR: 5 }, movement: 3 } })
    s.play('Gravity Chamber'); s.endTurn(); expect(s.opp.mp).toBe(3); s.endTurn(); expect(s.me.mp).toBe(2)
  })
  it('Crosstown Traffic: all champions -1 Movement while in play, never below the minimum', () => {
    const s = new Scn({ me: { hand: ['Crosstown Traffic'], movement: 3 }, opp: { movement: 1 } })
    s.play('Crosstown Traffic'); s.endTurn(); expect(s.opp.mp).toBe(1); s.endTurn(); expect(s.me.mp).toBe(2)
  })
  it('Distortion Field: each champion loses 5 VIT at the end of its own turn', () => {
    const s = new Scn({ me: { stats: { SPR: 5 }, hand: ['Distortion Field'] } })
    s.play('Distortion Field'); expect(s.me.mp).toBe(0); s.endTurn(); expect(s.me.vit).toBe(95); expect(s.opp.vit).toBe(100)
    s.endTurn(); expect(s.opp.vit).toBe(95)
  })
})

describe('Boons', () => {
  it('Ringside Coach: draws 1 extra card each turn', () => {
    const s = new Scn({ me: { hand: ['Ringside Coach'] } }); s.play('Ringside Coach'); const n = s.me.hand.length
    s.endTurn(); s.endTurn(); expect(s.me.hand.length).toBe(n + 3)
  })
  it('Nurse of the Holy Order: clears counters and prevents new Blood Loss', () => {
    const s = new Scn({ me: { stats: { SPR: 1 }, hand: ['Nurse of the Holy Order'] }, opp: { stats: { STR: 2 }, hand: ['Ripping Slash'], equipped: ['Broken Sword'] } })
    s.me.blood = 3; s.play('Nurse of the Holy Order'); expect(s.me.blood).toBe(0); s.endTurn(); s.play('Ripping Slash'); expect(s.me.blood).toBe(0)
  })
  it.each([['STR', 'Strength', 'Heavy Slash', { STR: 2 }, ['Broken Sword']], ['DEX', 'Dexterity', 'Swift Slash', { DEX: 2 }, ['Broken Sword']], ['MND', 'Mind', 'Telepathic Strength', { MND: 2 }, []], ['SPR', 'Spirit', 'Healing Rite', { SPR: 1 }, []], ['CHR', 'Charisma', 'Tongue Tied', { CHR: 2 }, []]] as const)(
    'Blessing of %s lowers %s requirements by 1', (_st, name, card, stats, eqp) => {
      const s = new Scn({ me: { stats: stats as any, hand: ['Blessing of ' + name, card], equipped: [...eqp], mp: 6 } })
      expect(s.play(card).ok).toBe(false)
      s.play('Blessing of ' + name); expect(s.play(card).ok).toBe(true)
    })
  it('Blessing of Strength only lowers the STR half of "STR 2 + DEX 2"', () => {
    const s = new Scn({ me: { stats: { STR: 1, DEX: 1 }, hand: ['Blessing of Strength', 'Disarming Strike'] } }); s.play('Blessing of Strength'); expect(s.play('Disarming Strike').ok).toBe(false)
  })
  it('Life Coach: CHR attacks +2, other attacks unchanged', () => {
    const s = new Scn({ me: { stats: { CHR: 3 }, hand: ['Life Coach', 'Tongue Tied'] } }); s.play('Life Coach'); s.play('Tongue Tied'); expect(lost(s)).toBe(2 + 3 + 2)
    const t = new Scn({ me: { stats: { CHR: 3, STR: 3 }, hand: ['Life Coach', 'Jab'] } }); t.play('Life Coach'); t.play('Jab'); expect(lost(t)).toBe(1 + 3)
  })
  it('Overclock: Cybernetic champions get +1 Movement; others do not', () => {
    const s = new Scn({ me: { stats: { MND: 2 }, hand: ['Overclock'], equipped: ['Cybernetic Arm'], movement: 3, mp: 3 } })
    s.play('Overclock'); s.endTurn(); s.endTurn(); expect(s.me.mp).toBe(4)
    const n = new Scn({ me: { stats: { MND: 2 }, hand: ['Overclock'], movement: 3, mp: 3 } }); n.play('Overclock'); n.endTurn(); n.endTurn(); expect(n.me.mp).toBe(3)
  })
  it('Protection of the Forest: Humanoids take 1 less damage from every attack (min 0)', () => {
    const s = new Scn({ me: { stats: { SPR: 2 }, hand: ['Proctection of the Forest'] }, opp: { stats: { STR: 4 }, hand: ['Jab', 'Jab'] } })
    s.play('Proctection of the Forest'); s.endTurn(); s.play('Jab'); expect(s.me.vit).toBe(100 - 4)
    const t = new Scn({ me: { stats: { SPR: 2 }, hand: ['Proctection of the Forest'] }, opp: { stats: {}, hand: ['Jab'] } }); t.play('Proctection of the Forest'); t.endTurn(); t.play('Jab'); expect(t.me.vit).toBe(100)
  })
})
