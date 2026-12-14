// Generates data/new_cards.json (+ .effects.json) and data/new_champions.effects.json.
// All new content carries "new": true. The master data file is never modified.
import fs from 'node:fs'

// ------------------------------------------------------------------ helpers
const parseReq = raw => {
  if (!raw || raw === 'Basic') return { mode: 'all', stats: {} }
  const mode = raw.includes('/') ? 'any' : 'all'
  const stats = {}
  for (const part of raw.split(/[+/]/)) { const [s, n] = part.trim().split(' '); stats[s] = Number(n) }
  return { mode, stats }
}
const cards = [], fxs = {}
const add = (section, name, cost, req, text, fx) => {
  cards.push({ section, name, cost, requirementRaw: req, requirement: parseReq(req), secondaryNumber: null, text, copies: 1, image: { file: null }, new: true })
  fxs[`${section}/${name}`] = { residency: 'discard', ...fx }
}
const atk = (name, cost, req, text, tags, usableWith, a, extra = {}) => add('mvnt', name, cost, req, text, { tags, usableWith, attack: a, ...extra })
const FIRE = ['Fire']

// ------------------------------------------------------------------ Movement (14)
atk('Quick Draw', 1, 'DEX 3', 'Firearm\nReach\n+3 DMG', ['Ranged'], ['Firearm'], { dmg: 3, reach: true })
atk('Fan the Hammer', 2, 'DEX 4', 'Firearm\nReach\n+5 DMG', ['Ranged'], ['Firearm'], { dmg: 5, reach: true })
atk('Called Shot', 2, 'DEX 5', 'Firearm\nReach\n+4 DMG\nRemove one Equipped or Perpetual card from opponent', ['Ranged'], ['Firearm'], { dmg: 4, reach: true, onHit: [{ type: 'removeEquipped', target: 'opp' }] })
atk('Iaijutsu Draw', 1, 'DEX 4', 'Katana\n+4 DMG', ['Sword'], ['Katana'], { dmg: 4, melee: true, height: 'mid' })
atk('Crimson Cut', 2, 'DEX 3', 'Katana\n+3 DMG\n+1 Blood Loss', ['Sword'], ['Katana'], { dmg: 3, melee: true, onHit: [{ type: 'addCounters', counter: 'blood', amount: 1, target: 'opp' }] })
atk('Ember Strike', 1, 'SPR 3', 'Fire\n+3 DMG', FIRE, [], { dmg: 3, stat: ['SPR'], noWeaponBonus: true, dmgType: 'Fire' })
atk('Flame Wave', 2, 'SPR 4', 'Fire\n+5 DMG', FIRE, [], { dmg: 5, stat: ['SPR'], noWeaponBonus: true, dmgType: 'Fire' })
atk('Inferno', 3, 'SPR 5', 'Fire\n+6 DMG', FIRE, [], { dmg: 6, stat: ['SPR'], noWeaponBonus: true, dmgType: 'Fire' })
atk('Silver Tongue', 1, 'CHR 2', '+2 DMG\nOpponent -1 CHR until next turn', ['Charisma'], [], { dmg: 2, stat: 'CHR', noWeaponBonus: true, onHit: [{ type: 'statMod', stat: 'CHR', amount: -1, target: 'opp', duration: { turns: 1 } }] })
atk('Intimidate', 2, 'CHR 4', '+2 DMG\n-1 Movement on opponent\'s next turn', ['Charisma'], [], { dmg: 2, stat: 'CHR', noWeaponBonus: true, onHit: [{ type: 'mvtMod', amount: -1, target: 'opp', duration: { turns: 1 } }] })
atk('Mind Spike', 1, 'MND 3', '+3 DMG', ['Mind'], [], { dmg: 3, stat: 'MND', noWeaponBonus: true })
atk('Psychic Crush', 2, 'MND 5', '+4 DMG\nSelect an opponent\'s card randomly and discard it', ['Mind'], [], { dmg: 4, stat: 'MND', noWeaponBonus: true, onHit: [{ type: 'discardRandom', target: 'opp', count: 1 }] })
atk('Envenomed Strike', 1, 'DEX 3', 'Bare Handed / Melee Weapon\n+1 DMG\nPoison', ['Poison'], ['BareHanded', 'MeleeWeapon'], { dmg: 1, onHit: [{ type: 'poison', target: 'opp' }] })
atk('Rot the Root', 1, 'MND 2', '+1 DMG\n+3 DMG more against a poisoned champion', ['Poison', 'Mind'], [], { dmg: 1, stat: 'MND', noWeaponBonus: true, bonusIfOppPoisoned: 3 })

// ------------------------------------------------------------------ Preparation (7)
add('prep', 'Return Fire', 2, 'DEX 3', 'Firearm\nIgnore Dmg from a Ranged attack', { tags: [], usableWith: ['Firearm'], reaction: { filter: { tag: 'Ranged' }, onlyIfMatch: true, outcomes: [{ type: 'ignoreDamage' }] } })
add('prep', 'Iron Body', 2, 'STR 2', 'Bare Handed / Melee Weapon\nReduce all Dmg taken from one attack by 3', { tags: [], usableWith: ['BareHanded', 'MeleeWeapon'], reaction: { outcomes: [{ type: 'reduceFlat', amount: 3 }] } })
add('prep', 'Riposte', 2, 'DEX 4', 'Melee Weapon\nReverse all Dmg from a Melee weapon attack back onto the attacker', { tags: [], usableWith: ['MeleeWeapon'], reaction: { filter: { melee: true }, onlyIfMatch: true, outcomes: [{ type: 'reflectDamage' }] } })
add('prep', 'Brace', 1, 'STR 4', 'Reduce all Dmg taken from one attack by 4', { tags: [], reaction: { outcomes: [{ type: 'reduceFlat', amount: 4 }] } })
add('prep', 'Second Wind', 2, 'SPR 3', 'Heal 8 VIT', { tags: [], onPlay: [{ type: 'heal', amount: 8, target: 'self' }] })
add('prep', 'Shadow Step', 2, 'DEX 2', 'Disengage until your next turn\nDraw 1 card', { tags: [], onPlay: [{ type: 'disengage', target: 'self' }, { type: 'drawCards', count: 1 }] })
add('prep', 'Battle Focus', 2, 'MND 2', '+2 DEX for 2 turns', { tags: ['Mind'], onPlay: [{ type: 'statMod', stat: 'DEX', amount: 2, target: 'self', duration: { turns: 2 } }] })

// ------------------------------------------------------------------ Equipment (7)
const hand = (hands, weapon, melee) => ({ slot: 'hand', hands, weapon, melee })
add('eqip', 'Revolver', 1, 'DEX 2', 'Firearm / 1H\nReach\nYour Ranged attacks +2 DMG', { tags: ['Firearm', 'Ranged', '1H', 'Reach'], residency: 'equipped', equip: hand(1, true, false), passive: [{ type: 'attackBonus', amount: 2, appliesTo: 'ranged' }, { type: 'reach' }] })
add('eqip', 'Lever-Action Rifle', 1, 'DEX 3', 'Firearm / 2H\nReach\nYour Ranged attacks +3 DMG', { tags: ['Firearm', 'Ranged', '2H', 'Reach'], residency: 'equipped', equip: hand(2, true, false), passive: [{ type: 'attackBonus', amount: 3, appliesTo: 'ranged' }, { type: 'reach' }] })
add('eqip', 'Double-Barrel Shotgun', 2, 'STR 3', 'Firearm / 2H\nReach\nYour Ranged attacks +4 DMG', { tags: ['Firearm', 'Ranged', '2H', 'Reach'], residency: 'equipped', equip: hand(2, true, false), passive: [{ type: 'attackBonus', amount: 4, appliesTo: 'ranged' }, { type: 'reach' }] })
add('eqip', 'Masterwork Katana', 1, 'DEX 3', 'Samurai / Melee Weapon / 1H\n+3 DMG', { tags: ['MeleeWeapon', '1H', 'Sword', 'Katana'], needs: ['Samurai'], residency: 'equipped', equip: hand(1, true, true), passive: [{ type: 'weaponBonus', oneHand: 3, twoHand: 3 }] })
add('eqip', 'Flame Gauntlets', 1, 'SPR 2', 'Bare Handed / 2H\nYour Fire attacks +3 DMG', { tags: ['BareHanded', '2H', 'Fire'], usableWith: ['BareHanded'], residency: 'equipped', equip: hand(2, false, false), passive: [{ type: 'attackBonus', amount: 3, appliesTo: 'fire' }] })
add('eqip', 'Venomous Dagger', 1, 'DEX 3', 'Melee Weapon / 1H\n+1 DMG\nAttacks Poison', { tags: ['MeleeWeapon', '1H', 'Knife', 'Poison'], residency: 'equipped', equip: hand(1, true, true), passive: [{ type: 'weaponBonus', oneHand: 1, twoHand: 1 }, { type: 'poisonOnAttack' }] })
add('eqip', 'Charm of Warding', 1, 'SPR 1', 'Immune to Poison', { tags: [], residency: 'equipped', equip: { slot: 'wearable' }, passive: [{ type: 'immune', to: 'poison' }] })

// ------------------------------------------------------------------ Consumables (4)
add('cons', 'Antivenom Draught', 1, 'MND 3', 'Cure Poison\nImmune to Poison for 2 turns', { tags: [], residency: 'cons', duration: { turns: 2 }, onPlay: [{ type: 'curePoison', target: 'self' }], passive: [{ type: 'immune', to: 'poison' }] })
add('cons', 'Field Dressing', 2, 'SPR 2', 'Heal 4 VIT\nRemove all Blood Loss counters', { tags: [], onPlay: [{ type: 'heal', amount: 4, target: 'self' }, { type: 'removeCounters', counter: 'blood', amount: 'all', target: 'self' }] })
add('cons', 'Molotov Cocktail', 1, 'DEX 3', 'Fire\nDeal 3 Fire Dmg to all opponents engaged in combat', { tags: ['Fire', 'Thrown'], onPlay: [{ type: 'damage', amount: 3, target: 'allEngagedOpp', dmgType: 'Fire' }] })
add('cons', 'Adrenaline Shot', 1, 'SPR 3', 'Adds 1 movement on your next turn\nHeal 2 VIT', { tags: [], onPlay: [{ type: 'mvtMod', amount: 1, target: 'self', duration: { turns: 1 } }, { type: 'heal', amount: 2, target: 'self' }] })

// ------------------------------------------------------------------ Arena (3)
add('arena', 'Burning Dojo', 1, 'SPR 1', 'Your Fire attacks +2 DMG', { tags: ['Fire'], residency: 'arena', passive: [{ type: 'attackBonus', amount: 2, appliesTo: 'fire' }] })
add('arena', 'Dusty Main Street', 1, 'DEX 1', 'Your Ranged attacks +1 DMG\nYour champion has Reach', { tags: [], residency: 'arena', passive: [{ type: 'attackBonus', amount: 1, appliesTo: 'ranged' }, { type: 'reach' }] })
add('arena', 'Venom Swamp', 1, 'MND 1', 'Poison costs 2 more VIT each turn for both champions', { tags: ['Poison'], residency: 'arena', passive: [{ type: 'poisonTick', amount: 2, who: 'all' }] })

// ------------------------------------------------------------------ Boons (3)
add('boon', "Gunslinger's Code", 1, 'DEX 1', 'Your Ranged attacks +2 DMG', { tags: [], residency: 'boon', passive: [{ type: 'attackBonus', amount: 2, appliesTo: 'ranged' }] })
add('boon', 'Way of the Blade', 1, 'DEX 1', 'Your Melee weapon attacks +2 DMG', { tags: [], residency: 'boon', passive: [{ type: 'attackBonus', amount: 2, appliesTo: 'melee' }] })
add('boon', 'Venom Lore', 1, 'SPR 2', 'Your attacks also Poison', { tags: ['Poison'], residency: 'boon', passive: [{ type: 'poisonOnAttack' }] })

// ------------------------------------------------------------------ Champions (61)
// [name, tier, mvt, type, subType, [STR,DEX,MND,SPR,CHR], vitAdjust, specialty text, effects]
const C = []
const ch = (name, tier, mvt, type, sub, st, adj, text, fx = {}) => C.push({ name, tier, mvt, type, sub, st, adj, text, fx })
const PUNCH = { amount: 1, appliesTo: 'punch' }
// Tier 1
ch('Training Dummy #8', 1, 1, 'Construct', 'Dummy', [1, 0, 0, 1, 0], -10, 'Specialty: Padded — takes 1 less damage from every attack', { passive: [{ type: 'reduceAll', amount: 1 }] })
ch('Johnny, Precocious Scamp', 1, 3, 'Humanoid', 'Urchin', [0, 1, 0, 0, 1], 0, 'Specialty: Light Fingers — draws 1 extra card each turn', { passive: [{ type: 'drawExtra', amount: 1 }] })
ch('Lightweight Champ', 1, 3, 'Humanoid', 'Martial Artist', [1, 1, 0, 0, 0], 0, 'Specialty: Bare Handed only. Punches +1 DMG', { noMelee: true, attackBonus: [PUNCH] })
ch('Ed, Lovable Oaf', 1, 2, 'Humanoid', 'Brute', [2, 0, 0, 0, 0], 0, 'Specialty: Thick Skull — immune to Blood Loss', { passive: [{ type: 'immune', to: 'blood' }] })
ch('Richie, Reliable Repairman', 1, 3, 'Humanoid', 'Mechanic', [1, 0, 1, 0, 0], 0, 'Specialty: Tool Belt — 3 wearable slots', { wearableSlots: 3 })
ch('Vinnie, Strong and Silent', 1, 2, 'Humanoid', 'Enforcer', [2, 0, 0, 0, 0], -5, 'Specialty: Hits like a truck — punches +1 DMG', { attackBonus: [PUNCH] })
// Tier 2
ch('Hard Puncher', 2, 3, 'Humanoid', 'Boxer', [3, 1, 0, 0, 0], 0, 'Specialty: Bare Handed only. Punches +1 DMG', { noMelee: true, attackBonus: [PUNCH] })
ch('Barefoot Martial Artist', 2, 3, 'Humanoid', 'Martial Artist', [1, 2, 0, 1, 0], 0, 'Specialty: Kicks +1 DMG', { attackBonus: [{ amount: 1, appliesTo: 'kick' }] })
ch('Edward, Degenerate Gambler', 2, 3, 'Humanoid', 'Gambler', [0, 1, 1, 0, 2], -10, 'Specialty: Lucky Streak — Advantage on die rolls', { passive: [{ type: 'advantage' }] })
ch('Arthur, Honorable Outlaw', 2, 3, 'Humanoid', 'Gunslinger', [1, 2, 0, 0, 1], -10, 'Specialty: Fair Fight — starts every round with a Revolver equipped', { startEquipped: ['eqip/Revolver'] })
ch('Garl, Lonesome Knight', 2, 2, 'Humanoid', 'Knight', [3, 0, 0, 1, 0], -10, 'Specialty: Plate Armour — takes 1 less damage from every attack', { passive: [{ type: 'reduceAll', amount: 1 }] })
ch('Deborah Sampson', 2, 3, 'Humanoid', 'Soldier', [2, 1, 0, 1, 0], 0, 'Specialty: Steel Nerves — immune to Blood Loss', { passive: [{ type: 'immune', to: 'blood' }] })
ch('Diogenes the Dog', 2, 3, 'Humanoid', 'Philosopher', [0, 0, 2, 0, 2], 0, 'Specialty: Cynic — CHR attacks +1 DMG', { attackBonus: [{ amount: 1, appliesTo: 'chr' }] })
ch('Socrates', 2, 3, 'Humanoid', 'Philosopher', [0, 0, 2, 0, 1], 0, 'Specialty: Questioning — draws 1 extra card each turn', { passive: [{ type: 'drawExtra', amount: 1 }] })
ch('Plato', 2, 3, 'Humanoid', 'Philosopher', [0, 0, 2, 2, 0], 0, 'Specialty: Ideal Forms — all MND requirements -1', { passive: [{ type: 'requirementMod', stat: 'MND', amount: -1 }] })
ch('Aristotle', 2, 4, 'Humanoid', 'Philosopher', [0, 1, 3, 0, 0], 0, 'Specialty: Peripatetic — a restless mind; 4 Movement but fragile')
ch('Billy the Kid', 2, 3, 'Humanoid', 'Gunslinger', [0, 3, 0, 0, 1], -10, 'Specialty: Quick Hands — every attack has Reach; starts every round with a Revolver', { rangedAttacks: true, startEquipped: ['eqip/Revolver'] })
ch('Sister Agnes, Plague Doctor', 2, 3, 'Humanoid', 'Healer', [0, 1, 1, 2, 0], -10, 'Specialty: Immune to Poison; attacks Poison', { passive: [{ type: 'immune', to: 'poison' }, { type: 'poisonOnAttack' }] })
// Tier 3
ch('Wielder of the 4th Flame', 3, 3, 'Humanoid', 'Pyromancer', [1, 1, 1, 3, 0], 0, 'Specialty: Flame Born — all attacks deal Fire damage; Fire attacks +1 DMG', { attackDmgType: 'Fire', attackBonus: [{ amount: 1, appliesTo: 'fire' }] })
ch('Desert Death Dealer', 3, 3, 'Humanoid', 'Assassin', [1, 4, 1, 0, 0], -10, 'Specialty: Scorpion Blade — attacks Poison', { passive: [{ type: 'poisonOnAttack' }] })
ch('Saharan Silent Slayer', 3, 3, 'Humanoid', 'Assassin', [0, 4, 1, 1, 0], -10, 'Specialty: Silent Cut — attacks add 1 Blood Loss counter', { passive: [{ type: 'bloodOnAttack', amount: 1 }] })
ch('John, Lone Gunfighter', 3, 3, 'Humanoid', 'Gunslinger', [1, 4, 0, 0, 1], -5, 'Specialty: Quick on the Draw — starts every round with a Revolver; Firearm attacks +1 DMG', { startEquipped: ['eqip/Revolver'], attackBonus: [{ amount: 1, appliesTo: 'Firearm' }] })
ch('Jack, The Last Cowboy', 3, 3, 'Humanoid', 'Gunslinger', [2, 3, 0, 1, 0], -10, 'Specialty: Last Stand — Ranged attacks +1 DMG; starts every round with a Revolver', { startEquipped: ['eqip/Revolver'], attackBonus: [{ amount: 1, appliesTo: 'ranged' }] })
ch('Theodore, Rough Rider', 3, 3, 'Humanoid', 'Soldier', [3, 0, 0, 1, 2], -5, 'Specialty: Speak Softly — CHR attacks +2 DMG', { attackBonus: [{ amount: 2, appliesTo: 'chr' }] })
ch('Miyamoto Musashi', 3, 3, 'Humanoid', 'Samurai', [1, 4, 0, 1, 0], -10, 'Specialty: Two Heavens — dual-wields: both weapons add their damage; equips a Katana for 0 Mvmt cost (4)', { dualWield: true, freeKatana: { dmg: 1 } })
ch('sasaki kojiro', 3, 3, 'Humanoid', 'Samurai', [0, 4, 1, 1, 0], -10, 'Specialty: Swallow Cutter — long blade: Reach; equips a Katana for 0 Mvmt cost (4)', { reach: true, freeKatana: { dmg: 1 } })
ch('Benkei', 3, 2, 'Humanoid', 'Warrior Monk', [4, 1, 0, 1, 0], -10, 'Specialty: Naginata — Reach', { reach: true })
ch('Götz the Iron Hand', 3, 3, 'Humanoid', 'Knight', [4, 1, 0, 1, 0], 0, 'Specialty: Iron Hand — starts every round with a Cybernetic Arm', { startEquipped: ['eqip/Cybernetic Arm'] })
ch('Charles Bronson', 3, 3, 'Humanoid', 'Prisoner', [4, 1, 0, 1, 0], -10, 'Specialty: Bare Handed only. Punches +1 DMG; immune to Blood Loss', { noMelee: true, attackBonus: [PUNCH], passive: [{ type: 'immune', to: 'blood' }] })
ch('Daniel Daly', 3, 3, 'Humanoid', 'Marine', [3, 2, 0, 1, 0], -10, 'Specialty: Come On, You Sons — takes 1 less damage from every attack', { passive: [{ type: 'reduceAll', amount: 1 }] })
ch('Joan Of Arc', 3, 3, 'Humanoid', 'Knight', [2, 0, 0, 3, 1], -10, 'Specialty: Divine Mandate — immune to Poison; melee weapon attacks +1 DMG', { passive: [{ type: 'immune', to: 'poison' }], attackBonus: [{ amount: 1, appliesTo: 'melee' }] })
ch('Agustina de Aragón', 3, 3, 'Humanoid', 'Artillerist', [1, 3, 2, 0, 0], -10, 'Specialty: Cannoneer — every attack has Reach', { rangedAttacks: true })
ch('Wild Bill Hickok', 3, 3, 'Humanoid', 'Gunslinger', [0, 4, 1, 0, 1], -10, "Specialty: Dead Man's Hand — Advantage on die rolls", { passive: [{ type: 'advantage' }] })
ch('D.D. Cyber Savant', 3, 3, 'Humanoid', 'Cybernetic', [3, 2, 1, 0, 0], -10, 'Specialty: Cyber Savant — Cybernetic; starts every round with a Cybernetic Arm', { startEquipped: ['eqip/Cybernetic Arm'] })
// Tier 4
ch('Simo Häyhä', 4, 2, 'Humanoid', 'Gunslinger', [0, 5, 2, 1, 0], -10, 'Specialty: White Death — every attack has Reach; starts every round with a Lever-Action Rifle', { rangedAttacks: true, startEquipped: ['eqip/Lever-Action Rifle'] })
ch('Bass Reaves', 4, 3, 'Humanoid', 'Gunslinger', [2, 4, 0, 1, 1], -10, 'Specialty: Lawman — starts every round with a Revolver; Firearm attacks +1 DMG', { startEquipped: ['eqip/Revolver'], attackBonus: [{ amount: 1, appliesTo: 'Firearm' }] })
ch('Hugh Glass', 4, 2, 'Humanoid', 'Frontiersman', [4, 0, 1, 3, 0], -10, 'Specialty: Survivor — immune to Poison and Blood Loss', { passive: [{ type: 'immune', to: 'poison' }, { type: 'immune', to: 'blood' }] })
ch('Geronimo', 4, 3, 'Humanoid', 'Warrior', [2, 4, 0, 2, 0], -10, 'Specialty: Ghost of the Plains — immune to Blood Loss', { passive: [{ type: 'immune', to: 'blood' }] })
ch('Spartacus', 4, 3, 'Humanoid', 'Gladiator', [4, 3, 0, 0, 1], -10, 'Specialty: Gladiator — dual-wields: both weapons add their damage', { dualWield: true })
ch('Hannibal, General of Cartha', 4, 3, 'Humanoid', 'General', [1, 0, 4, 0, 3], -10, 'Specialty: Strategist — draws 1 extra card each turn', { passive: [{ type: 'drawExtra', amount: 1 }] })
ch('Ching Shih', 4, 3, 'Humanoid', 'Pirate', [2, 3, 0, 0, 3], -10, 'Specialty: Pirate Queen — dual-wields; CHR attacks +1 DMG', { dualWield: true, attackBonus: [{ amount: 1, appliesTo: 'chr' }] })
ch('Ivar The Boneless', 4, 3, 'Humanoid', 'Viking', [4, 0, 0, 2, 2], -10, 'Specialty: Boneless — ignores the first melee weapon attack each turn', { passive: [{ type: 'ignoreMeleeOncePerTurn' }] })
ch('George S. Patton', 4, 3, 'Humanoid', 'General', [3, 0, 2, 0, 3], -10, 'Specialty: Blood and Guts — all attacks +1 DMG', { attackBonus: [{ amount: 1, appliesTo: 'all' }] })
ch('Napoleon Bonaparte', 4, 3, 'Humanoid', 'Emperor', [0, 0, 4, 0, 4], 0, 'Specialty: Grande Armée — all MND and CHR requirements -1', { passive: [{ type: 'requirementMod', stat: 'MND', amount: -1 }, { type: 'requirementMod', stat: 'CHR', amount: -1 }] })
ch('Stonewall Jackson', 4, 3, 'Humanoid', 'General', [3, 0, 1, 4, 0], -10, 'Specialty: Stonewall — takes 1 less damage from every attack; ignores the first melee attack each turn', { passive: [{ type: 'reduceAll', amount: 1 }, { type: 'ignoreMeleeOncePerTurn' }] })
ch('Al Capone', 4, 3, 'Humanoid', 'Gangster', [2, 2, 0, 0, 4], -10, 'Specialty: Protection Racket — starts every round with a Revolver; CHR attacks +1 DMG', { startEquipped: ['eqip/Revolver'], attackBonus: [{ amount: 1, appliesTo: 'chr' }] })
ch('Grigori Rasputin', 4, 3, 'Humanoid', 'Mystic', [0, 0, 1, 4, 3], -10, 'Specialty: Impossible to Kill — immune to Poison and Blood Loss', { passive: [{ type: 'immune', to: 'poison' }, { type: 'immune', to: 'blood' }] })
ch('Il Duce', 4, 3, 'Humanoid', 'Dictator', [2, 0, 2, 0, 4], -10, 'Specialty: Rally — CHR attacks +2 DMG', { attackBonus: [{ amount: 2, appliesTo: 'chr' }] })
ch('Bloody Maria', 4, 3, 'Humanoid', 'Pirate', [2, 4, 0, 2, 0], -10, 'Specialty: Blood Queen — attacks add 1 Blood Loss counter', { passive: [{ type: 'bloodOnAttack', amount: 1 }] })
ch('Okami, Nameless Ronin', 4, 3, 'Humanoid', 'Samurai', [2, 4, 0, 2, 0], -10, 'Specialty: Masterless — equips a Katana for 0 Mvmt cost (4); Sword attacks +1 DMG', { freeKatana: { dmg: 1 }, attackBonus: [{ amount: 1, appliesTo: 'Sword' }] })
ch('Boris the Bear-Wrestler', 4, 3, 'BeastKin', 'Grappler', [5, 1, 0, 2, 0], -10, 'Specialty: Bear Blood — Bare Handed only. Punches +1 DMG; immune to Blood Loss', { noMelee: true, attackBonus: [PUNCH], passive: [{ type: 'immune', to: 'blood' }] })
// Tier 5
ch('Lü Bu', 5, 3, 'Humanoid', 'Warlord', [6, 3, 0, 0, 1], -10, 'Specialty: Sky Piercer — halberd reach: every attack has Reach', { reach: true })
ch('Genghis Khan', 5, 3, 'Humanoid', 'Khan', [3, 3, 0, 0, 4], -10, 'Specialty: Horse Archer — every attack has Reach', { rangedAttacks: true })
ch('Attila the Hun', 5, 3, 'Humanoid', 'Warlord', [5, 2, 0, 0, 3], -10, 'Specialty: Scourge of God — all attacks +1 DMG', { attackBonus: [{ amount: 1, appliesTo: 'all' }] })
ch('Alexander, World Conquerer', 5, 3, 'Humanoid', 'King', [3, 3, 2, 0, 2], 0, 'Specialty: Gordian Knot — all STR and DEX requirements -1', { passive: [{ type: 'requirementMod', stat: 'STR', amount: -1 }, { type: 'requirementMod', stat: 'DEX', amount: -1 }] })
ch('Cleopatra, Jewel of the Nile', 5, 3, 'Humanoid', 'Queen', [0, 0, 3, 1, 6], -10, "Specialty: Asp's Gift — immune to Poison; attacks Poison", { passive: [{ type: 'immune', to: 'poison' }, { type: 'poisonOnAttack' }] })
ch('Gilgamesh, the First Hero', 5, 2, 'Demigod', 'Hero', [6, 2, 0, 2, 0], -10, 'Specialty: Two-Thirds God — takes 1 less damage from every attack', { passive: [{ type: 'reduceAll', amount: 1 }] })
ch('Vlad the Impaler', 5, 3, 'Humanoid', 'Voivode', [4, 0, 2, 0, 4], -10, 'Specialty: Impaler — attacks add 2 Blood Loss counters', { passive: [{ type: 'bloodOnAttack', amount: 2 }] })
ch('Achilles', 5, 3, 'Humanoid', 'Hero', [5, 4, 0, 1, 0], -10, 'Specialty: Invulnerable (but for the heel) — takes 2 less damage from every attack', { passive: [{ type: 'reduceAll', amount: 2 }] })
ch('Lesser Dragon Tarn', 5, 2, 'Dragon', 'Wyrm', [5, 0, 1, 4, 0], -10, 'Specialty: Dragonfire — all attacks deal Fire damage; Fire attacks +2 DMG', { attackDmgType: 'Fire', attackBonus: [{ amount: 2, appliesTo: 'fire' }] })
ch('madJack Churchill', 5, 3, 'Humanoid', 'Soldier', [5, 3, 0, 2, 0], -10, 'Specialty: Broadsword and Bagpipes — starts every round with a Claymore; Sword attacks +1 DMG', { startEquipped: ['eqip/Claymore'], attackBonus: [{ amount: 1, appliesTo: 'Sword' }] })

let tuning = {}; try { tuning = JSON.parse(fs.readFileSync(new URL('../data/tuning.json', import.meta.url), 'utf8')) } catch {}
const champs = C.map(c => ({
  section: 'Champs', name: c.name, image: { file: null }, text: c.text,
  stats: { VIT: tuning[c.name]?.vit ?? (20 * c.tier + 20 * (3 - c.mvt) + c.adj), STR: c.st[0], DEX: c.st[1], MND: c.st[2], SPR: c.st[3], CHR: c.st[4] },
  tier: c.tier, movement: c.mvt, type: c.type, subType: c.sub, level: 1, status: 'designed (new)', new: true,
}))
const champFx = {}
for (const c of C) {
  const tags = ['Humanoid', 'Knight', 'Samurai', 'Gunslinger', 'BeastKin', 'MartialArtist', 'Cybernetic'].filter(t => `${c.type} ${c.sub}`.replace(/ /g, '').toLowerCase().includes(t.toLowerCase()))
  champFx[c.name] = { tags, ...c.fx }
}
// sanity: stat points ≈ 2 × tier (the designer's budget)
for (const c of champs) {
  const s = c.stats, sum = s.STR + s.DEX + s.MND + s.SPR + s.CHR
  if (Math.abs(sum - 2 * c.tier) > 1) console.warn('stat budget off:', c.name, sum, 2 * c.tier)
}
const out = { deck: 'Battle Tendency (new content)', note: 'New champions complete the placeholder rows; new cards fill design gaps. All rows carry "new": true. Master data is untouched.', champions: champs, cards }
fs.writeFileSync(new URL('../data/new_cards.json', import.meta.url), JSON.stringify(out, null, 1))
fs.writeFileSync(new URL('../data/new_cards.effects.json', import.meta.url), JSON.stringify(fxs, null, 1))
fs.writeFileSync(new URL('../data/new_champions.effects.json', import.meta.url), JSON.stringify(champFx, null, 1))
console.log(champs.length, 'champions,', cards.length, 'cards', 'tiers', [1, 2, 3, 4, 5].map(t => champs.filter(c => c.tier === t).length).join('/'))
