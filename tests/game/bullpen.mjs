import { test, expect } from 'vitest'
import { Match } from '../../src/game/match'
import { defaults } from '../../src/game/practice'

test('bullpen throws stay independent of counts, innings and the CPU swing', () => {
  const m = Match.pitchingPractice(defaults)
  for (let i = 0; i < 100; i++) {
    const at = i * 5000
    const cell = i % 2 ? 0 : 12
    m.input('away', at, { kind: 'pitch', type: 4, cell })
    m.input('away', at + m.state.control.target, { kind: 'release' })
    for (const ms of [2200, 2500, 4300]) m.tick(at + ms, { x: 0, y: 0 })
    expect(m.state.phase).toBe('pitch')
    expect(m.state.bullpen.cell).toBe(cell)
    expect(m.state.last).toContain('오차 0cm')
  }
  expect(m.state.bullpen).toMatchObject({ completed: 100, perfect: 100, strikes: 50 })
  expect(m.game.history).toEqual([])
  expect(m.state.outs).toBe(0)
  expect(m.state.bottom).toBe(true)
})
