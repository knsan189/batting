import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { Session } from '../../src/game/session'
import { simulateFlight, playTime, flightTime } from '../../src/game/flight'
import { fielders, firstBase, held } from '../../src/game/fielding'
import { Vector3 } from 'three'
function launch(speed, angle, azimuth) {
  const [a, z] = [angle, azimuth].map((v) => (v * Math.PI) / 180)
  const velocity = new Vector3(Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a))
  return simulateFlight(new Vector3(0, 1, 0), { velocity: velocity.multiplyScalar(speed), location: '' })
}

// Speed in m/s, launch angle, direction, expected call.
test('Fair, foul and home run calls', () => {
  for (const [speed, angle, azimuth, label] of [
    [20, 70, 10, /뜬공 아웃$/],
    [33, 38, 0, /^중견수 뜬공 아웃$/],
    [30, -3, -15, /^유격수 땅볼 아웃$/],
    [40, 8, -14.7, /^유격수 직선타 아웃$/],
    [33, 14, 0, /^안타$/],
    [45, 17, 15, /^[23]루타$/],
  ]) {
    const { play } = launch(speed, angle, azimuth)
    assert.match(play.label, label, `${speed} m/s, ${angle}, ${azimuth}`)
    assert.equal(play.out, play.label.endsWith('아웃'))
  }
  // Home runs and fouls have no play.
  assert.equal(launch(48, 30, 0).play, undefined)
  assert.equal(launch(40, 20, 55).play, undefined)
})
test('Throws and unassisted plays at first', () => {
  // A ground out is decided when the ball reaches first base ahead of the batter.
  let throws = 0
  let steps = 0
  let close = 0
  for (let speed = 15; speed <= 50; speed += 2.5)
    for (let angle = -40; angle <= 6; angle += 2)
      for (let azimuth = -44; azimuth <= 44; azimuth += 4) {
        const flight = launch(speed, angle, azimuth)
        const { play, path } = flight
        const where = `${speed} m/s, ${angle}, ${azimuth}`
        assert.equal(play.label.endsWith('땅볼 아웃'), play.out && !!play.relay, where)
        assert.equal(play.out, play.bases === 0, where)
        if (!play.relay) {
          assert(held(play, play.time) && !held(play, play.time - 0.01), where)
          continue
        }
        const { release, arrive, unassisted } = play.relay
        assert(play.time < release && release < arrive, where)
        assert.equal(play.out, arrive <= firstBase.time, where)
        const last = path.at(-1)
        assert(Math.hypot(last.x - firstBase.x, last.z - firstBase.z) < 1e-6, where)
        assert(Math.abs((path.length - 1) * flight.dt - arrive) < 0.02, where)
        // The ball never jumps, so the camera can follow it.
        for (let i = play.index + 1; i < path.length; i++)
          assert(path[i].distanceTo(path[i - 1]) < 0.6, where)
        assert.equal(unassisted, play.fielder === 1, where)
        // It is only visible during the throw.
        assert(held(play, (play.time + release) / 2) && held(play, arrive), where)
        assert.equal(held(play, (release + arrive) / 2), unassisted, where)
        if (unassisted) steps++
        else throws++
        if (!play.out) {
          assert.equal(play.label, '내야안타', where)
          close++
        }
      }
  assert(throws > 100 && steps > 20 && close > 5, `${throws} throws, ${steps} steps, ${close} close`)
})
test('Fielder reach and timing', () => {
  // Every fair ball is fielded soon, by somebody who could have run there.
  for (let speed = 10; speed <= 52; speed += 3)
    for (let angle = -30; angle <= 80; angle += 5)
      for (let azimuth = -44; azimuth <= 44; azimuth += 4) {
        const flight = launch(speed, angle, azimuth)
        if (!flight.play) continue
        const { fielder, time, x, z } = flight.play
        const { react, speed: run, x: fx, z: fz } = fielders[fielder]
        const where = `${speed} m/s, ${angle}, ${azimuth}`
        assert(time < 11, where)
        assert(Math.hypot(x - fx, z - fz) <= 1.2 + run * Math.max(0, time - react), where)
        assert(flightTime(flight) > playTime(flight), where)
      }
})
test('Delayed calls and batting average', ({ onTestFinished }) => {
  // The stats follow the calls, and the call stays hidden until the ball is fielded.
  let seed = 83
  const randomSpy = vi
    .spyOn(Math, 'random')
    .mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647)
  onTestFinished(() => randomSpy.mockRestore())
  const options = { profile: 0, level: 1, balls: 0, picks: [0, 3, 4, 7], zones: [0, 2, 4, 6, 8] }
  const game = new Session()
  const spread = (size) => (Math.random() + Math.random() - 1) * size
  let now = 0
  let hits = 0
  let ended = 0
  let watched = 0
  for (let i = 0; i < 1500; i++) {
    game.start(now, options)
    const { duration, tx, ty } = game.current
    const before = game.history.length
    game.hit(game.release + duration - 90 + spread(80), { x: tx + spread(0.5), y: ty + spread(0.5) })
    const { flight, contactAt } = game
    if (flight?.play || flight?.kind === '홈런') {
      if (!flight.play?.out) hits++
      if (flight.play) {
        const fielded = contactAt + playTime(flight) * 1000
        assert.equal(game.stage(fielded - 5), 'flight')
        assert.equal(game.stage(fielded + 5), 'analysis')
        watched++
      }
    }
    if (game.history.length > before) ended++
    now += 20000
  }
  assert(watched > 300)
  assert.equal(game.hits, hits)
  // No pitch is taken here, so every finished plate appearance is an at-bat.
  assert.equal(game.atBats, ended)
  const average = game.hits / game.atBats
  assert(average > 0.2 && average < 0.6, `average ${average}`)
})
