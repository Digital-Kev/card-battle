export * from './types'
export * from './rules.config'
export * from './rng'
export * from './data'
export * from './derive'
export * from './state'
export * from './decks'
export { applyAction, getLegalActions, playReason, reactReason, startMatch, currentPlayer } from './game'
import { createMatch, type MatchSetup } from './state'
import { startMatch } from './game'
import type { GameState } from './types'

/** Create a match and start the first turn. */
export function newGame(setup: MatchSetup): GameState {
  const s = createMatch(setup)
  startMatch(s)
  return s
}
