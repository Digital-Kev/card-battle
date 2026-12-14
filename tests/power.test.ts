import { describe, expect, it } from 'vitest'
import { CARDS, CHAMPIONS } from '../src/engine'
import { allCardPowers, championBudget, cardPower, fitCurve, reqPoints, budget } from '../src/balance/power'

const master = Object.values(CARDS).filter(c => !c.isNew)
const res = Object.fromEntries(allCardPowers(master).map(r => [r.id, r]))

describe('power calculator calibration', () => {
  it('requirement points: "/" = single stat, "+" = sum', () => {
    expect(reqPoints(CARDS['mvnt/Straight Right Punch'])).toBe(1)
    expect(reqPoints(CARDS['mvnt/Piercing Strike'])).toBe(6)
    expect(reqPoints(CARDS['mvnt/Jab'])).toBe(0)
  })
  it('curve value of Axe Kick (cost 2, DEX 3) is 0.2 + 2.25 + 1.4 = 3.85', () => {
    expect(budget(CARDS['mvnt/Axe Kick'])).toBeCloseTo(3.85, 5)
  })
  it('flags the outliers named in GAME_DESIGN.md', () => {
    for (const n of ['Left Hook', 'Heavy Slash', 'Suplex', 'Disarming Strike']) expect(res[`mvnt/${n}`].curveFlag, n).toBe(true)
    expect(res['mvnt/Swift Slash'].flagged).toBe(true)         // via the dominance check (Heavy Slash is stronger at same cost+req)
    expect(res['mvnt/Swift Slash'].dominatedBy).toBe('Heavy Slash')
  })
  it('does not flag the designer\'s well-priced attacks', () => {
    for (const n of ['Straight Right Punch', 'Slash', 'Uppercut', 'Axe Kick', 'Jab', 'Palm Strike']) expect(res[`mvnt/${n}`].flagged, n).toBe(false)
  })
  it('the least-squares refit is close to the published coefficients', () => {
    const f = fitCurve(master)
    expect(f.n).toBeGreaterThanOrEqual(10)
    expect(f.perReq).toBeGreaterThan(0.5); expect(f.perReq).toBeLessThan(1.1)
    expect(f.perCost).toBeGreaterThan(0.3); expect(f.perCost).toBeLessThan(1.0)
  })
  it('the four designed legacy champions fit the stat budget (stats ≈ 2×tier)', () => {
    for (const n of ['Fumito the Fourth Sword', 'Setsuo the Seventh Sword', 'Warren Wanton Werewolf', 'Fashionable Fist Fighter']) {
      const b = championBudget(CHAMPIONS[n]); expect(b.statDelta, n).toBe(0)
    }
    expect(championBudget(CHAMPIONS['Fumito the Fourth Sword']).vitDelta).toBe(0)
    expect(championBudget(CHAMPIONS['Setsuo the Seventh Sword']).vitDelta).toBe(0)
    expect(championBudget(CHAMPIONS['Warren Wanton Werewolf']).vitDelta).toBe(0)
  })
  it('reports the Fist Fighter VIT discrepancy instead of forcing a fit', () => {
    const b = championBudget(CHAMPIONS['Fashionable Fist Fighter'])
    expect(b.vitDelta).toBe(-10); expect(b.notes.join()).toMatch(/VIT -10/)
  })
  it('every master card gets a finite power value', () => {
    for (const c of master) expect(Number.isFinite(cardPower(c).power), c.id).toBe(true)
  })
})
