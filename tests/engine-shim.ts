// Re-exports engine internals that tests need.
export * from '../src/engine'
export { equipCard as equipCardForTest } from '../src/engine/effects'
export { resolveEffects, dealDamage, loseVit, heal, addBlood } from '../src/engine/effects'
