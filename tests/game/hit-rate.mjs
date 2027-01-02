import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { Session } from '../../src/game/session'
import { defaults } from '../../src/game/practice'
import { idealShift } from '../../src/game/judge'

test('player placement assistance gives a modest hit gain for the same swings', () => {
  const sample = (control) => {
    let seed = 1234
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const mock = vi.spyOn(Math, 'random').mockImplementation(random)
    const noise = (width) => (random() + random() - 1) * width
    let hits = 0
    let goodContacts = 0
    let fouls = 0
    try {
      for (let i = 0; i < 3000; i++) {
        // Reset per pitch so different plays cannot change the next input.
        seed = 1234 + i * 7919
        const g = new Session(control)
        g.start(0, { ...defaults, balls: 0 })
        const { tx, ty, duration } = g.current
        g.hit(g.release + duration - 90 + idealShift(tx) + noise(65), {
          x: tx + noise(0.8),
          y: ty + noise(0.55),
        })
        hits += g.hits
        if (g.flight && g.grades.timing.tier === 'good' && g.grades.pci.tier === 'good') {
          goodContacts++
          if (g.flight.kind.startsWith('파울')) fouls++
        }
      }
    } finally {
      mock.mockRestore()
    }
    assert(goodContacts > 200)
    return { hitRate: hits / 3000, foulRate: fouls / goodContacts }
  }
  const baseline = sample('cpu'),
    player = sample('player')
  assert(
    player.hitRate > baseline.hitRate && player.hitRate < baseline.hitRate + 0.05,
    `${baseline.hitRate} -> ${player.hitRate}`,
  )
  assert(player.foulRate > 0.05 && player.foulRate < 0.2, `good/good fouls: ${player.foulRate}`)
})
