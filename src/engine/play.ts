// Run a full AI-vs-AI match; shared by the simulator, tests and the UI's "auto-play".
import { newGame, applyAction, RNG, type GameState } from './index'
import type { MatchSetup } from './state'
import type { AI } from '../ai/random'

export function playMatch(setup: MatchSetup, ais: [AI, AI], aiSeed: number, maxActions = 20000): GameState {
  const state = newGame(setup)
  const rng = new RNG(aiSeed)
  let n = 0
  while (state.phase !== 'over' && n++ < maxActions) {
    const a = ais[state.toAct](state, rng)
    const r = applyAction(state, a)
    if (!r.ok) throw new Error(`AI chose illegal action ${JSON.stringify(a)}: ${r.error}`)
  }
  if (state.phase !== 'over') throw new Error('Match did not terminate')
  return state
}
