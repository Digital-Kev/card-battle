import { describe, expect, it } from 'vitest'
import { ALL_CARD_DATA, CARDS, CHAMPION_EFFECTS, CHAMPIONS, MASTER_CARDS, MASTER_CHAMPIONS, NEW_CHAMPIONS, EFFECTS } from '../src/engine'
import { crossCheckDamageText, validateCardEffects } from '../src/engine/validate'
import effectsJson from '../data/cards.effects.json'

describe('effect coverage', () => {
  it('encodes all 109 master play cards, keyed by section/name', () => {
    expect(MASTER_CARDS.length).toBe(109)
    const missing = MASTER_CARDS.map(c => `${c.section}/${c.name}`).filter(k => !(k in effectsJson))
    expect(missing).toEqual([])
  })
  it('has an effects mapping for every card incl. new ones', () => {
    const missing = ALL_CARD_DATA.map(c => `${c.section}/${c.name}`).filter(k => !(k in EFFECTS))
    expect(missing).toEqual([])
  })
  it('has no orphan effect entries', () => {
    const known = new Set(ALL_CARD_DATA.map(c => `${c.section}/${c.name}`))
    expect(Object.keys(EFFECTS).filter(k => !known.has(k))).toEqual([])
  })
  it('every effect entry matches the schema', () => {
    const problems = Object.entries(EFFECTS).flatMap(([k, v]) => validateCardEffects(k, v))
    expect(problems).toEqual([])
  })
  it('damage numbers in card text appear in the encoded effect (transcription check)', () => {
    const problems = ALL_CARD_DATA.flatMap(c => crossCheckDamageText(`${c.section}/${c.name}`, c.text, EFFECTS[`${c.section}/${c.name}`]))
    expect(problems).toEqual([])
  })
  it('Parry exists twice (mvnt quick play, prep not) and both are keyed apart', () => {
    expect(CARDS['mvnt/Parry'].fx.quickPlay).toBe(true)
    expect(CARDS['prep/Parry'].fx.quickPlay).toBeFalsy()
  })
  it('every designed champion and every completed placeholder is selectable and has stats on its scale', () => {
    const designed = MASTER_CHAMPIONS.filter(c => /designed/.test(c.status)).map(c => c.name)
    for (const n of designed) expect(CHAMPIONS[n], n).toBeTruthy()
    const placeholders = MASTER_CHAMPIONS.filter(c => /placeholder/.test(c.status) && c.name !== 'CHAMPION NAME').map(c => c.name)
    for (const n of placeholders) { expect(CHAMPIONS[n], `placeholder ${n} not completed`).toBeTruthy(); expect(CHAMPIONS[n].isNew).toBe(true) }
    for (const c of NEW_CHAMPIONS) expect(CHAMPION_EFFECTS[c.name], `no champion effects for ${c.name}`).toBeTruthy()
    for (const n of designed) expect(CHAMPION_EFFECTS[n], `no champion effects for ${n}`).toBeTruthy()
  })
})
