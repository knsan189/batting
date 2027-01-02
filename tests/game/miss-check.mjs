import { test } from 'vitest'
import assert from 'node:assert/strict'
import { Session } from '../../src/game/session'

test.each([
  [0, '스트라이크'],
  [100, '볼'],
])('taken pitch marker for %s%% balls', (balls, result) => {
  const options = { profile: 0, level: 1, balls, picks: [3], zones: [4] }
  const game = new Session()
  const center = { x: 0, y: 0 }
  game.start(0, options)
  const plate = game.release + game.current.duration
  game.tick(plate + 130, center, options)
  assert.equal(game.result, result)
  assert.equal(game.timing, null)
  assert.equal(game.marker(plate + 130), false)
  assert.equal(game.marker(plate + 400), true)
  game.tick(plate + 3000, center, options)
  assert.equal(game.marker(plate + 3000), false)
})

test('Session transitions, timing and swing lock', () => {
  const options = { profile: 0, level: 1, balls: 0, picks: [3], zones: [4] }
  const game = new Session()
  const center = { x: 0, y: 0 }
  function start() {
    game.start(0, options)
    return game.release + game.current.duration
  }
  for (const delay of [-580, 70]) {
    const plate = start()
    game.hit(plate + delay, { x: 1.35, y: 1.7 })
    game.hit(plate + delay + 1, center)
    assert.equal(game.result, '헛스윙')
    assert.equal(game.marker(plate), false)
    const z = (ms) => game.ball(plate + ms).z
    const velocity = (z(100) - z(0)) / 100
    assert(velocity > 0 && Math.abs(velocity - (z(0) - z(-100)) / 100) < 1e-8)
    assert.equal(game.ball(plate + 400), undefined)
    assert(game.marker(plate + 400))
    game.tick(plate + 3000, center, options)
    assert(!game.marker(plate + 3000))
  }
  assert.equal(game.total, 2)
  assert.equal(game.displayCount.strikes, 2)
  game.tick(game.release + game.current.duration + 130, center, options)
  assert.equal(game.result, '삼진')
  assert.equal(game.history.length, 1)
  for (let i = 0; i < 4; i++) {
    game.start(0, { ...options, balls: 100 })
    game.tick(game.release + game.current.duration + 130, center, options)
  }
  assert.equal(game.result, '볼넷')
  assert.equal(game.history.length, 2)
  // Pitches are random, so swing until a ball stays in the park for a fielder.
  let plate
  for (let i = 0; i < 200 && !game.flight?.play; i++) {
    plate = start()
    game.hit(plate - 90, { x: game.current.tx, y: game.current.ty })
  }
  assert(game.flight?.play)
  assert(game.flight && game.flight.speed > 0)
  // The ball is still in play. The call comes when a fielder has it.
  assert.equal(game.stage(plate + 100), 'flight')
  assert.equal(game.stage(plate + 12000), 'analysis')
  game.stop()
  // The pitcher does not change hands during a plate appearance.
  const mixed = { ...options, hand: 0, balls: 0 }
  const starts = new Session()
  const seen = new Set()
  for (let i = 0; i < 40; i++) {
    starts.start(0, mixed)
    const { left } = starts
    for (let strike = 0; strike < 3; strike++) {
      if (strike) starts.start(0, mixed)
      assert.equal(starts.current.left, left)
      starts.tick(starts.release + starts.current.duration + 130, center, mixed)
    }
    assert.equal(starts.result, '삼진')
    seen.add(left)
  }
  assert.equal(seen.size, 2)
  assert.equal(game.stage(plate + 200), 'idle')
  assert.equal(game.ball(plate), undefined)

  // The ready pose tracks aim, but moving the stick after the swing cannot redirect contact.
  const path = game.swing
  const low = { x: -1.35, y: 1.7 },
    high = { x: 1.35, y: -1.7 }
  path.pose(Infinity, low)
  const lower = path.point.clone()
  path.pose(Infinity, high)
  assert(path.point.x > lower.x && path.point.y > lower.y)
  path.pose(path.impact, low)
  const grip = path.point.clone(),
    axis = path.axis.clone()
  path.pose(path.impact, high)
  assert(grip.equals(path.point) && axis.equals(path.axis))
  path.pose(520, low)
  assert(lower.equals(path.point))
})
