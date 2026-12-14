import { describe, expect, it } from 'vitest'
import { RNG } from '../src/engine'
import { Scn } from './helpers'

const lost = (s: Scn) => 100 - s.opp.vit
const d6 = (seed: number) => new RNG(seed).d6()
const MA = { type: 'Humanoid', subType: 'Martial Artist' }

describe('Movement cards — happy paths (damage = card bonus + best listed stat + equipment)', () => {
  it('Straight Right Punch: +2 and STR 3 → 5; blocked when STR/DEX < 1', () => {
    const s = new Scn({ me: { stats: { STR: 3 }, hand: ['Straight Right Punch'] } })
    expect(s.play('Straight Right Punch').ok).toBe(true)
    expect(lost(s)).toBe(5); expect(s.me.mp).toBe(2)
    const f = new Scn({ me: { hand: ['Straight Right Punch'] } })
    expect(f.play('Straight Right Punch').ok).toBe(false)
  })
  it('Straight Right Punch: "/" requirement is satisfied by DEX alone', () => {
    const s = new Scn({ me: { stats: { DEX: 1 }, hand: ['Straight Right Punch'] } })
    expect(s.play('Straight Right Punch').ok).toBe(true); expect(lost(s)).toBe(3)
  })
  it('Leap: costs 2, disengages; the next melee attack without reach misses', () => {
    const s = new Scn({ me: { hand: ['Leap'] }, opp: { stats: { STR: 5 } } })
    expect(s.play('Leap').ok).toBe(true)
    expect(s.me.disengaged).toBe(true); expect(s.me.mp).toBe(1)
    s.endTurn()
    expect(s.s.active).toBe(1)
    s.play('Jab'); expect(s.me.vit).toBe(100)       // filler Jab (+1, STR 5) misses
    expect(s.logText()).toMatch(/disengaged/)
  })
  it('Leap: Reach lets the attacker hit a disengaged champion', () => {
    const s = new Scn({ me: { hand: ['Leap'] }, opp: { stats: { DEX: 2 }, fx: { tags: ['Humanoid'], reach: true } } })
    s.play('Leap'); s.endTurn(); s.play('Jab')
    expect(s.me.vit).toBe(100 - 3)
  })
  it('Strike: damage is the best of all six stats', () => {
    const s = new Scn({ me: { stats: { STR: 2, DEX: 5, CHR: 3 }, hand: ['Strike'] } })
    s.play('Strike'); expect(lost(s)).toBe(5)
  })
  it('Healing Rite: perpetual, heals 5 at the start of each of your turns, never above max', () => {
    const s = new Scn({ me: { stats: { SPR: 2 }, hand: ['Healing Rite'], vit: 50 } })
    expect(s.play('Healing Rite').ok).toBe(true)
    expect(s.me.mp).toBe(0); expect(s.me.perpetuals.length).toBe(1)
    s.endTurn(); s.endTurn()
    expect(s.me.vit).toBe(55)
    s.me.vit = 98; s.endTurn(); s.endTurn(); expect(s.me.vit).toBe(100)
  })
  it('Healing Rite needs SPR 2 and 3 Movement', () => {
    expect(new Scn({ me: { stats: { SPR: 1 }, hand: ['Healing Rite'] } }).play('Healing Rite').ok).toBe(false)
    expect(new Scn({ me: { stats: { SPR: 2 }, hand: ['Healing Rite'], mp: 2 } }).play('Healing Rite').ok).toBe(false)
  })
  it('Left Hook: +1 and STR 1 → 2', () => {
    const s = new Scn({ me: { stats: { STR: 1 }, hand: ['Left Hook'] } }); s.play('Left Hook'); expect(lost(s)).toBe(2)
  })
  it('Uppercut: +3, STR 2 → 5; needs 2 in STR or DEX', () => {
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Uppercut'] } }); s.play('Uppercut'); expect(lost(s)).toBe(5)
    expect(new Scn({ me: { stats: { STR: 1 }, hand: ['Uppercut'] } }).play('Uppercut').ok).toBe(false)
  })
  it('Slash needs a melee weapon; Falchion 1H adds +1 → 2 + STR 2 + 1 = 5', () => {
    const noWeapon = new Scn({ me: { stats: { STR: 2 }, hand: ['Slash'] } })
    expect(noWeapon.play('Slash').ok).toBe(false)
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Slash'], equipped: ['Falchion'] } })
    s.play('Slash'); expect(lost(s)).toBe(5)
  })
  it('Slash with Falchion 2H gets +2', () => {
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Slash'] } })
    s.equip(0, 'Falchion', 2); s.play('Slash'); expect(lost(s)).toBe(6)
  })
  it('Quick Step: next attack comes from the rear and the flag is consumed', () => {
    const s = new Scn({ me: { stats: { DEX: 1 }, hand: ['Quick Step', 'Jab'] } })
    s.play('Quick Step'); expect(s.me.nextAttackRear).toBe(true)
    s.play('Jab'); expect(s.me.nextAttackRear).toBe(false)
    expect(s.logText()).toMatch(/from the rear/)
  })
  it('Flash Step: perpetual that dodges one attack per opponent turn', () => {
    const s = new Scn({ me: { stats: { DEX: 3 }, hand: ['Flash Step'] }, opp: { stats: { STR: 4 } } })
    expect(s.play('Flash Step').ok).toBe(true); expect(s.me.mp).toBe(1)
    s.endTurn()
    s.play('Jab'); expect(s.me.vit).toBe(100)       // dodged
    s.play('Jab'); expect(s.me.vit).toBe(95)        // second attack: Jab 1 + STR 4
  })
  it('Hack: +1, +1 more with an Axe: STR 2 → 1+2+5(axe)+1 = 9', () => {
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Hack'], equipped: ['World Splitting Axe'] } })
    s.play('Hack'); expect(lost(s)).toBe(9)
  })
  it('Hack with a non-axe weapon has no axe bonus (Broken Sword 0): 1+2 = 3', () => {
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Hack'], equipped: ['Broken Sword'] } })
    s.play('Hack'); expect(lost(s)).toBe(3)
  })
  it('Crushing Blows: D6 × STR (seeded)', () => {
    const s = new Scn({ me: { stats: { STR: 3 }, hand: ['Crushing Blows'] }, seed: 11 })
    s.rngSeed(11); s.play('Crushing Blows'); expect(lost(s)).toBe(d6(11) * 3)
    expect(s.logText()).toMatch(/rolls D6/)
  })
  it('Crushing Blows needs STR 3', () => {
    expect(new Scn({ me: { stats: { STR: 2 }, hand: ['Crushing Blows'] } }).play('Crushing Blows').ok).toBe(false)
  })
  it('Precision Punches: D6 × DEX (seeded)', () => {
    const s = new Scn({ me: { stats: { DEX: 4 }, hand: ['Precision Punches'] } })
    s.rngSeed(5); s.play('Precision Punches'); expect(lost(s)).toBe(d6(5) * 4)
  })
  it('Advantage: Lucky Rabbits Foot rolls twice and keeps the higher', () => {
    const s = new Scn({ me: { stats: { DEX: 4 }, hand: ['Precision Punches'], equipped: ['Lucky Rabbits Foot'] } })
    s.rngSeed(5); const r = new RNG(5); const a = r.d6(), b = r.d6()
    s.play('Precision Punches'); expect(lost(s)).toBe(Math.max(a, b) * 4)
  })
  it('Slice: +1 and +1 more with a Sword (Falchion 1H +1): STR 2 → 1+2+1+1 = 5', () => {
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Slice'], equipped: ['Falchion'] } })
    s.play('Slice'); expect(lost(s)).toBe(5)
  })
  it('Jab: +1, STR 1 → 2 (Basic requirement)', () => {
    const s = new Scn({ me: { stats: { STR: 1 }, hand: ['Jab'] } }); s.play('Jab'); expect(lost(s)).toBe(2)
  })
  it('Jab with 0 stats still plays (Basic) for +1', () => {
    const s = new Scn({ me: { hand: ['Jab'] } }); s.play('Jab'); expect(lost(s)).toBe(1)
  })
  it('Right Low Kick: +2, DEX 1 → 3, usable bare handed or armed', () => {
    const s = new Scn({ me: { stats: { DEX: 1 }, hand: ['Right Low Kick'], equipped: ['Broken Sword'] } })
    s.play('Right Low Kick'); expect(lost(s)).toBe(3)
  })
  it('Axe Kick: +4, DEX 3 → 7 for 2 Movement', () => {
    const s = new Scn({ me: { stats: { DEX: 3 }, hand: ['Axe Kick'] } }); s.play('Axe Kick'); expect(lost(s)).toBe(7); expect(s.me.mp).toBe(1)
  })
  it('Quick Roll: quick play, ignores all damage from the movement', () => {
    const s = new Scn({ me: { stats: { STR: 5 }, hand: ['Jab'] }, opp: { stats: { DEX: 2 }, hand: ['Quick Roll'], mp: 2 } })
    s.play('Jab')
    expect(s.s.phase).toBe('respond'); expect(s.s.toAct).toBe(1)
    expect(s.react('Quick Roll').ok).toBe(true)
    expect(lost(s)).toBe(0); expect(s.s.phase).toBe('main'); expect(s.opp.mp).toBe(1)
  })
  it('Heavy Slash: +4, STR 3, needs weapon → 7 with a Broken Sword', () => {
    const s = new Scn({ me: { stats: { STR: 3 }, hand: ['Heavy Slash'], equipped: ['Broken Sword'] } })
    s.play('Heavy Slash'); expect(lost(s)).toBe(7)
  })
  it('Ripping Slash: +1 and adds a Blood Loss counter', () => {
    const s = new Scn({ me: { stats: { STR: 2 }, hand: ['Ripping Slash'], equipped: ['Broken Sword'] } })
    s.play('Ripping Slash'); expect(lost(s)).toBe(3); expect(s.opp.blood).toBe(1)
  })
  it('Swift Slash: +3, DEX 3 → 6', () => {
    const s = new Scn({ me: { stats: { DEX: 3 }, hand: ['Swift Slash'], equipped: ['Broken Sword'] } })
    s.play('Swift Slash'); expect(lost(s)).toBe(6)
  })
  it('Parry (Movement): quick play ignores a melee weapon attack', () => {
    const s = new Scn({ me: { stats: { STR: 3 }, hand: ['Slash'], equipped: ['Broken Sword'] }, opp: { stats: { DEX: 2 }, hand: ['mvnt/Parry'], equipped: ['Broken Sword'], mp: 1 } })
    s.play('Slash'); expect(s.s.phase).toBe('respond')
    s.react('mvnt/Parry'); expect(lost(s)).toBe(0)
  })
  it('Parry (Movement) cannot answer a punch', () => {
    const s = new Scn({ me: { stats: { STR: 3 }, hand: ['Jab'] }, opp: { stats: { DEX: 2 }, hand: ['mvnt/Parry'], equipped: ['Broken Sword'], mp: 1 } })
    s.play('Jab')
    expect(s.legal().some(a => a.type === 'react')).toBe(false)
  })
  it('Perfect Parry: ignores the melee attack and ends the attacker\'s turn', () => {
    const s = new Scn({ me: { stats: { STR: 3 }, hand: ['Slash', 'Jab'], equipped: ['Broken Sword'] }, opp: { stats: { DEX: 5 }, hand: ['Perfect Parry'], equipped: ['Broken Sword'], mp: 2 } })
    s.play('Slash'); s.react('Perfect Parry')
    expect(lost(s)).toBe(0); expect(s.s.active).toBe(1)
  })
  it('Piercing Stab: +2, DEX 3 → 5 and a random card is discarded from the opponent hand', () => {
    const s = new Scn({ me: { stats: { DEX: 3 }, hand: ['Piercing Stab'], equipped: ['Broken Sword'] }, opp: { hand: ['Jab', 'Duck', 'Weave'] } })
    s.play('Piercing Stab'); expect(lost(s)).toBe(5); expect(s.opp.hand.length).toBe(2); expect(s.opp.discard.length).toBe(1)
  })
  it('Piercing Strike: Martial Artist only; +3, STR2+DEX4 → 7 and discard', () => {
    const s = new Scn({ me: { stats: { STR: 2, DEX: 4 }, ...MA, hand: ['Piercing Strike'] }, opp: { hand: ['Jab', 'Duck'] } })
    s.play('Piercing Strike'); s.pass(); expect(lost(s)).toBe(7); expect(s.opp.hand.length).toBe(1)
    const n = new Scn({ me: { stats: { STR: 2, DEX: 4 }, hand: ['Piercing Strike'] } })
    expect(n.play('Piercing Strike').ok).toBe(false)
  })
  it('Piercing Strike needs ALL of STR 2 and DEX 4 ("+")', () => {
    expect(new Scn({ me: { stats: { STR: 1, DEX: 4 }, ...MA, hand: ['Piercing Strike'] } }).play('Piercing Strike').ok).toBe(false)
    expect(new Scn({ me: { stats: { STR: 2, DEX: 3 }, ...MA, hand: ['Piercing Strike'] } }).play('Piercing Strike').ok).toBe(false)
  })
  it('Disarming Strike: costs 3, +2, STR2+DEX2 → 4 and removes the best Equipped card', () => {
    const s = new Scn({ me: { stats: { STR: 2, DEX: 2 }, hand: ['Disarming Strike'] }, opp: { equipped: ['Ring of Strength', 'Falchion'] } })
    s.play('Disarming Strike'); expect(lost(s)).toBe(4); expect(s.opp.equipped.map(c => c.def.name)).toEqual(['Ring of Strength']); expect(s.me.mp).toBe(0)
  })
  it('Disarming Strike also removes a Perpetual', () => {
    const s = new Scn({ me: { stats: { STR: 2, DEX: 2 }, hand: ['Disarming Strike'] }, opp: { stats: { SPR: 2 }, hand: ['Healing Rite'], mp: 3 } })
    s.s.active = 1; s.s.toAct = 1; s.play('Healing Rite'); s.s.active = 0; s.s.toAct = 0
    expect(s.opp.perpetuals.length).toBe(1)
    s.play('Disarming Strike'); expect(s.opp.perpetuals.length).toBe(0)
  })
  it('Disarming Fist: Martial Artist, +5, STR5+DEX2 → 10, removes equipped', () => {
    const s = new Scn({ me: { stats: { STR: 5, DEX: 2 }, ...MA, hand: ['Disarming Fist'] }, opp: { equipped: ['Ring of Mind'] } })
    s.play('Disarming Fist'); expect(lost(s)).toBe(10); expect(s.opp.equipped.length).toBe(0)
  })
  it('Disarming Kick: +4, STR3+DEX4 → 8, removes equipped', () => {
    const s = new Scn({ me: { stats: { STR: 3, DEX: 4 }, ...MA, hand: ['Disarming Kick'] }, opp: { equipped: ['Ring of Mind'] } })
    s.play('Disarming Kick'); expect(lost(s)).toBe(8); expect(s.opp.equipped.length).toBe(0)
  })
  it('World Crushing Fist: +4, STR5+SPR1 → 9, removes the opponent Arena', () => {
    const s = new Scn({ me: { stats: { STR: 5, SPR: 1 }, hand: ['World Crushing Fist'] }, opp: { hand: ['Mountain Side'] } })
    s.s.active = 1; s.s.toAct = 1; s.play('Mountain Side'); s.s.active = 0; s.s.toAct = 0
    expect(s.opp.arena).not.toBeNull()
    s.play('World Crushing Fist'); expect(s.opp.arena).toBeNull(); expect(lost(s)).toBe(9)
  })
  it('Hurricane Kick: +5, DEX4+SPR2 → 9 and removes the opponent Arena', () => {
    const s = new Scn({ me: { stats: { DEX: 4, SPR: 2 }, ...MA, hand: ['Hurricane Kick'] }, opp: { hand: ['Town Square'] } })
    s.s.active = 1; s.s.toAct = 1; s.play('Town Square'); s.s.active = 0; s.s.toAct = 0
    s.play('Hurricane Kick'); expect(s.opp.arena).toBeNull(); expect(lost(s)).toBe(9)
  })
  it('Heavy Debt: accumulates a D6 each turn end; cashing in deals the total', () => {
    const s = new Scn({ me: { stats: { CHR: 5, MND: 2 }, hand: ['Heavy Debt'] } })
    s.rngSeed(3); const r = new RNG(3); const a = r.d6()
    s.play('Heavy Debt'); s.endTurn()
    expect(s.me.perpetuals[0].counter).toBe(a)
    s.s.active = 0; s.s.toAct = 0; s.s.phase = 'main'
    expect(s.act({ type: 'cashIn', uid: s.me.perpetuals[0].uid }).ok).toBe(true)
    expect(lost(s)).toBe(a); expect(s.me.perpetuals.length).toBe(0); expect(s.me.discard.length).toBe(1)
  })
  it('Heavy Debt is also paid out when an opponent removes it', () => {
    const s = new Scn({ me: { stats: { CHR: 5, MND: 2 }, hand: ['Heavy Debt'] }, opp: { stats: { STR: 2, DEX: 2 }, hand: ['Disarming Strike'] } })
    s.play('Heavy Debt'); s.me.perpetuals[0].counter = 9
    s.s.active = 1; s.s.toAct = 1; s.opp.mp = 3
    s.play('Disarming Strike')
    expect(s.opp.vit).toBe(100 - 9)
  })
  it('Palm Strike: Martial Artist, +4, DEX3+STR1 → 7', () => {
    const s = new Scn({ me: { stats: { DEX: 3, STR: 1 }, ...MA, hand: ['Palm Strike'] } }); s.play('Palm Strike'); expect(lost(s)).toBe(7)
  })
  it('Tongue Tied: CHR 3: +2 +CHR 3 = 5, opponent -1 CHR until their next turn ends', () => {
    const s = new Scn({ me: { stats: { CHR: 3 }, hand: ['Tongue Tied'] }, opp: { stats: { CHR: 2 } } })
    s.play('Tongue Tied'); expect(lost(s)).toBe(5)
    expect(s.opp.timed.length).toBe(1)
    s.endTurn(); expect(s.opp.timed.length).toBe(1)
    s.endTurn(); expect(s.opp.timed.length).toBe(0)
  })
  it('Hand it Over: take an equipped card from the opponent', () => {
    const s = new Scn({ me: { stats: { CHR: 5 }, hand: ['Hand it Over'] }, opp: { equipped: ['Ring of Strength'] } })
    s.play('Hand it Over'); expect(s.opp.equipped.length).toBe(0); expect(s.me.equipped.map(c => c.def.name)).toEqual(['Ring of Strength']); expect(s.me.stats.STR).toBe(0)
  })
  it('Hand it Over: a card you cannot equip is discarded instead', () => {
    const s = new Scn({ me: { stats: { CHR: 5 }, hand: ['Hand it Over'], equipped: ['Falchion', 'Club'] }, opp: { equipped: ['Broken Sword'] } })
    s.play('Hand it Over'); expect(s.opp.equipped.length).toBe(0); expect(s.me.equipped.length).toBe(2); expect(s.me.discard.length).toBe(2)
  })
  it('Suplex: +5, STR4+DEX2 → 9, opponent has -1 Movement next turn', () => {
    const s = new Scn({ me: { stats: { STR: 4, DEX: 2 }, ...MA, hand: ['Suplex'] }, opp: { movement: 3 } })
    s.play('Suplex'); expect(lost(s)).toBe(9)
    s.endTurn(); expect(s.opp.mp).toBe(2)
  })
  it('Blood Control - Knife: lose 2 VIT, become a +1 knife equipment', () => {
    const s = new Scn({ me: { stats: { SPR: 1, DEX: 1 }, hand: ['Blood Control - Knife', 'Slash'] } })
    s.play('Blood Control - Knife')
    expect(s.me.vit).toBe(98); expect(s.me.equipped.map(c => c.def.name)).toEqual(['Blood Control - Knife'])
    s.play('Slash'); expect(lost(s)).toBe(2 + 1 + 1)      // slash 2 + best stat 1 + knife 1
  })
  it('Hemorrhage (X): adds X counters for X Movement; 6 counters make the champion lose the round', () => {
    const s = new Scn({ me: { stats: { SPR: 4 }, hand: ['Hemorrhage'], movement: 6, mp: 6 } })
    s.play('Hemorrhage', { x: 3 }); expect(s.opp.blood).toBe(3); expect(s.me.mp).toBe(3)
    expect(s.opp.vit).toBe(100)
  })
  it('Hemorrhage X=6 → opponent loses the round (not half VIT)', () => {
    const s = new Scn({ me: { stats: { SPR: 4 }, hand: ['Hemorrhage'], mp: 6 } })
    s.play('Hemorrhage', { x: 6 })
    expect(s.me.roundWins).toBe(1); expect(s.s.roundLog[0].reason).toBe('bloodLoss')
  })
  it('Hemorrhage cannot be played without choosing X, or for more than your Movement', () => {
    const s = new Scn({ me: { stats: { SPR: 4 }, hand: ['Hemorrhage'], mp: 2 } })
    expect(s.play('Hemorrhage').ok).toBe(false); expect(s.play('Hemorrhage', { x: 3 }).ok).toBe(false)
    expect(s.play('Hemorrhage', { x: 2 }).ok).toBe(true)
  })
  it('Hemorrhage is stopped by a Stab Proof Vest', () => {
    const s = new Scn({ me: { stats: { SPR: 4 }, hand: ['Hemorrhage'], mp: 6 }, opp: { equipped: ['Stab Proof Vest'] } })
    s.play('Hemorrhage', { x: 6 }); expect(s.opp.blood).toBe(0); expect(s.me.roundWins).toBe(0)
  })
  it('Movement (template row) cannot be played', () => {
    const s = new Scn({ me: { hand: ['Movement'] } }); expect(s.play('Movement').ok).toBe(false)
  })
})
