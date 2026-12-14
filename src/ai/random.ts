import { getLegalActions, type Action, type GameState, RNG } from '../engine'
export type AI = (state: GameState, rng: RNG) => Action
/** Picks any legal action uniformly (never unequips; avoids endless self-sabotage). */
export const randomAI: AI = (state, rng) => {
  const acts = getLegalActions(state).filter(a => a.type !== 'unequip')
  return acts[rng.int(acts.length)]
}
