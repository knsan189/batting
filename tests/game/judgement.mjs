import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { Session } from '../../src/game/session'
import { gradeTiming, idealShift } from '../../src/game/judge'
import { simulateFlight } from '../../src/game/flight'
import { choose, levels } from '../../src/game/practice'
import { Vector3 } from 'three'
import { collide } from '../../src/game/bat'

test('a pitch grazing the barrel can foul off without widening the fair window', () => {
  const bat = { point: new Vector3(), axis: new Vector3(1, 0, 0), pose() {} }
  const pitch = (gap) => (ms) => new Vector3(0.69, 0.034 + 0.0366 + gap, ms * 0.04)
  const graze = collide(bat, -90, pitch(0.002))
  assert(graze)
  assert.equal(simulateFlight(pitch(0.002)(graze.ms), graze).kind, '파울')
  assert.equal(collide(bat, -90, pitch(0.005)), undefined)
  const direct = collide(bat, -90, pitch(-0.07))
  assert(direct && direct.velocity.z < 0)
  assert(Math.abs(direct.ms * 0.04 + 0.0706) < 0.0001)
})

// A ball that clears the fence is a home run and never comes back into play.
function launch(speed, angle, azimuth = 0) {
  const [a, z] = [angle, azimuth].map((v) => (v * Math.PI) / 180)
  const velocity = new Vector3(Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a))
  return simulateFlight(new Vector3(0, 1, 0), { velocity: velocity.multiplyScalar(speed), location: '' })
}
const radius = (p) => Math.hypot(p.x, p.z)
test('Home run thresholds and landing', () => {
  for (const azimuth of [-40, 0, 40]) {
    const { kind, path, carry } = launch(48, 30, azimuth)
    assert.equal(kind, '홈런')
    assert(carry > 120)
    const out = path.findIndex((p) => radius(p) > 120)
    assert(out > 0 && path.slice(out).every((p) => radius(p) > 120 && p.y > 0))
  }
  for (const [speed, angle] of [
    [50, 12],
    [35, 30],
    [45, 5],
  ]) {
    const { kind, path } = launch(speed, angle)
    assert.notEqual(kind, '홈런')
    assert(path.every((p) => radius(p) <= 120))
  }
  assert.equal(launch(48, 30, 55).kind, '파울')
  // Home runs stop on the bleachers instead of falling through them.
  const landing = launch(46, 32)
  assert.equal(landing.kind, '홈런')
  const seat = landing.path.at(-1)
  assert(radius(seat) < 144 && seat.y > 3 && landing.carry > radius(seat))
})
test('Contact, handedness, swing types and difficulty', ({ onTestFinished }) => {
  // Fixed seed, so a failure can be reproduced.
  let seed = 83
  const randomSpy = vi
    .spyOn(Math, 'random')
    .mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647)
  onTestFinished(() => randomSpy.mockRestore())
  const options = { profile: 0, level: 1, balls: 0, picks: [0, 3, 4, 7], zones: [0, 2, 4, 6, 8] }
  function swing(ms, dx, dy, type) {
    const game = new Session()
    game.start(0, options)
    const { duration, tx, ty } = game.current
    game.hit(game.release + duration - 90 + idealShift(tx) + ms, { x: tx + dx, y: ty + dy }, type)
    return game
  }
  for (let i = 0; i < 1000; i++) {
    // On-time swings make contact whenever the ball is inside the drawn PCI, but not far outside it.
    for (const [dx, dy] of [
      [0, 0.33],
      [0, -0.33],
      [0.6, 0],
      [-0.6, 0],
      // The outer ring.
      [0, 0.46],
      [0, -0.46],
      [0.92, 0],
      [-0.92, 0],
    ])
      assert(swing(0, dx, dy).flight, `missed at ${dx}, ${dy}`)
    for (const dy of [0.62, -0.62]) assert(!swing(0, 0, dy).flight)
    // Timing and placement are graded separately. Both perfect always puts the ball in play.
    const perfect = swing(0, 0, 0)
    assert(perfect.perfectPerfect && perfect.timing === 0)
    assert.notEqual(perfect.flight.kind, '파울')
    const late = swing(45, 0, 0)
    assert.equal(late.grades.timing.label, '늦음')
    assert.equal(late.grades.pci.tier, 'perfect')
    assert(!late.perfectPerfect)
    const off = swing(0, 0, 0.55)
    assert.equal(off.grades.timing.tier, 'perfect')
    assert.equal(off.grades.pci.tier, 'miss')
    // Home runs always count as squared up. Otherwise the launch angle has to be playable.
    assert(swing(0, 0, 0).best)
    const { best, flight } = swing(Math.random() * 60 - 30, 0, Math.random() * 0.7 - 0.35)
    if (best && flight.kind !== '홈런') assert(flight.angle >= 5 && flight.angle <= 40)
  }
  // Contact swings trade exit speed for a larger PCI and timing window. Power swings do the opposite.
  const totals = {}
  for (const type of ['contact', 'normal', 'power']) {
    const total = (totals[type] = { hits: 0, homers: 0, speed: 0 })
    for (let i = 0; i < 4000; i++) {
      const random = (range) => (Math.random() * 2 - 1) * range
      const { flight } = swing(random(45), random(0.5), random(0.3), type)
      if (!flight) continue
      total.hits++
      total.speed += flight.speed
      if (flight.kind === '홈런') total.homers++
    }
    total.speed /= total.hits
  }
  const { contact, normal, power } = totals
  assert(contact.hits > normal.hits && normal.hits > power.hits)
  assert(contact.speed < normal.speed && normal.speed < power.speed)
  assert(contact.homers < normal.homers && normal.homers < power.homers)
  assert.equal(swing(35, 0, 0, 'contact').grades.timing.tier, 'good')
  assert.equal(swing(28, 0, 0, 'power').grades.timing.tier, 'weak')

  // Inside pitches are met earlier, and faster pitches leave narrower windows.
  assert(idealShift(-1) < 0 && idealShift(1) > 0)
  assert.equal(gradeTiming(28, 800).tier, 'good')
  assert.equal(gradeTiming(28, 420).tier, 'weak')
  assert.equal(gradeTiming(-90, 800).label, '매우 빠름')
  // A left-handed batter against the mirrored pitch gets the mirrored result.
  let fair = 0
  for (let i = 0; i < 400; i++) {
    const [ms, dx, dy] = [80, 0.8, 0.5].map((size) => (Math.random() + Math.random() - 1) * size)
    const right = new Session()
    right.start(0, { ...options, hand: 1 + (i % 2), bats: 0 })
    const { tx, ty, duration, left } = right.current
    const other = new Session()
    other.start(0, { ...options, bats: 1 })
    other.current = { ...right.current, tx: -tx, left: !left }
    const at = right.release + duration - 90 + ms
    right.hit(at, { x: tx + dx, y: ty + dy })
    other.hit(at, { x: -tx - dx, y: ty + dy })
    assert.equal(other.timing, right.timing)
    assert.deepEqual(other.grades, right.grades)
    assert.equal(!!other.flight, !!right.flight)
    if (!right.flight) continue
    const [a, b] = [right.flight, other.flight]
    assert(Math.abs(a.azimuth + b.azimuth) < 1e-6 && Math.abs(a.speed - b.speed) < 1e-6)
    assert.equal(b.kind, a.kind)
    assert.equal(b.location, a.location)
    if (!a.kind.startsWith('파울')) fair++
  }
  assert(fair > 100)
  // Early swings pull the ball: to left for right-handers and to right for left-handers.
  for (const [bats, sign] of [
    [0, -1],
    [1, 1],
  ]) {
    const game = new Session()
    game.start(0, { ...options, picks: [0], zones: [4], bats })
    const { tx, ty, duration } = game.current
    game.hit(game.release + duration - 90 - 28, { x: tx, y: ty })
    assert.equal(Math.sign(game.flight.azimuth), sign)
  }

  // How slowly the pitch is shown must not change how hard a perfect swing is hit.
  function perfects(level, type) {
    const tally = { speed: 0, homers: 0, outs: 0 }
    const count = 500
    for (let i = 0; i < count; i++) {
      const game = new Session()
      game.start(0, { ...options, level })
      const { tx, ty, duration } = game.current
      game.hit(game.release + duration - 90 + idealShift(tx), { x: tx, y: ty }, type)
      assert(game.perfectPerfect)
      tally.speed += (game.flight.speed * 3.6) / count
      if (game.flight.kind === '홈런') tally.homers += 1 / count
      if (game.flight.play?.out) tally.outs += 1 / count
    }
    return tally
  }
  for (const type of ['normal', 'contact', 'power']) {
    const results = levels.map((_, level) => perfects(level, type))
    const spread = (key) =>
      Math.max(...results.map((r) => r[key])) - Math.min(...results.map((r) => r[key]))
    assert(spread('speed') < 5, `${type} speed ${spread('speed')}`)
    assert(spread('homers') < 0.15, `${type} homers ${spread('homers')}`)
    // Perfect swings are rewarded on every level.
    for (const { outs } of results) assert(outs < 0.45, `${type} outs ${outs}`)
  }
  // The same batter does worse on every harder level, and has less room for error.
  const averages = levels.map((_, level) => {
    const game = new Session()
    for (let i = 0; i < 4000; i++) {
      game.start(0, { ...options, level, zones: [0, 1, 2, 3, 4, 5, 6, 7, 8] })
      const { tx, ty, duration } = game.current
      const noise = (size) => (Math.random() + Math.random() + Math.random() - 1.5) * size
      game.hit(game.release + duration - 90 + idealShift(tx) + noise(55), {
        x: tx + noise(0.36),
        y: ty + noise(0.36),
      })
    }
    return game.hits / game.atBats
  })
  const falls = (list) => list.every((v, i) => !i || v < list[i - 1])
  assert(falls(averages), averages.join(' '))
  assert(falls(levels.map((v) => v.pci)) && falls(levels.map((v) => v.pace)))
  // Better pitchers leave fewer balls in the middle and chase more when ahead.
  const ahead = { balls: 0, strikes: 2 }
  const every = { ...options, zones: [0, 1, 2, 3, 4, 5, 6, 7, 8], balls: 30 }
  const habits = levels.map((_, level) => {
    const pitches = Array.from({ length: 6000 }, () => choose({ ...every, level }, ahead))
    const share = (test) => pitches.filter(test).length / pitches.length
    return {
      middle: share(({ tx, ty }) => Math.abs(tx) < 0.33 && Math.abs(ty) < 0.43),
      strikes: share(({ tx, ty }) => Math.abs(tx) <= 1 && Math.abs(ty) <= 1.3),
    }
  })
  assert(falls(habits.map((h) => h.middle)) && falls(habits.map((h) => h.strikes)))
})
