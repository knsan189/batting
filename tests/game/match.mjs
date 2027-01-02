import { test, expect } from 'vitest'
import { Match } from '../../src/game/match'
import { scorePlay, newScore, finishHalf } from '../../src/game/score'
import { defaults } from '../../src/game/practice'
import { idealShift } from '../../src/game/judge'

test('release timing controls location once per pitch from the mound', () => {
  for (const [offset, grade] of [
    [-191, '나쁨'],
    [-190, '보통'],
    [-111, '보통'],
    [-110, '좋음'],
    [-46, '좋음'],
    [0, '완벽'],
    [45, '완벽'],
    [85, '좋음'],
    [180, '보통'],
    [191, '나쁨'],
    [500, '나쁨'],
  ]) {
    const m = new Match(defaults)
    m.state.bottom = true
    m.resumeHalf(0)
    m.input('away', 0, { kind: 'pitch', type: 0, cell: 6 })
    const c = m.state.control
    expect(c.x).toBe(0.64)
    m.pause(true)
    m.input('away', 0, { kind: 'release' })
    expect(c.grade).toBe('')
    m.pause(false)
    if (offset === 500) m.tick(m.game.release, { x: 0, y: 0 })
    else m.input('away', c.target + offset, { kind: 'release' })
    m.input('away', 0, { kind: 'release' })
    expect(c.grade).toBe(grade)
    const { tx, ty } = m.game.current
    if (grade === '완벽') expect([tx, ty]).toEqual([c.x, c.y])
    else expect(Math.sign(ty - c.y)).toBe(Math.sign(offset))
  }
})

test('high breaking pitches amplify release misses but keep the original aim', () => {
  function miss(type, cell, offset) {
    const m = new Match(defaults, { random: () => 0.75 })
    m.state.bottom = true
    m.resumeHalf(0)
    m.input('away', 0, { kind: 'pitch', type, cell })
    const c = m.state.control
    m.input('away', c.target + offset, { kind: 'release' })
    const p = m.game.current
    expect(p.aimY).toBe(c.y)
    return [p.tx - c.x, p.ty - c.y]
  }
  for (const type of defaults.picks) {
    expect(miss(type, 2, 0)).toEqual([0, 0])
    const center = miss(type, 12, 150)
    for (const [cell, penalty] of [
      [2, 0.4],
      [7, 0.2],
      [17, 0],
    ]) {
      const factor = type === 0 || type === 2 ? 1 : 1 + penalty
      miss(type, cell, 150).forEach((value, i) => expect(value).toBeCloseTo(center[i] * factor))
    }
  }
})

test('two lineups play through nine innings with live swings and pitch calls', () => {
  const m = new Match(defaults, { random: seededRandom() })
  let now = 0
  for (let i = 0; i < 700 && m.state.phase !== 'final'; i++) {
    if (m.state.phase === 'change' || m.state.phase === 'intro') m.resumeHalf(now)
    if (m.state.phase === 'pitch') {
      m.input('away', now, { kind: 'pitch', type: i % 8, cell: [6, 8, 16, 18, 12][i % 5] })
      m.input('away', now + m.state.control.target, { kind: 'release' })
    }
    const g = m.game,
      p = g.current
    const aim = { x: p.tx, y: p.ty }
    if (!m.state.bottom && Math.abs(p.tx) <= 1 && Math.abs(p.ty) <= 1.3) {
      const at = g.release + p.duration - 90 + idealShift(p.tx * g.mirror)
      m.input('away', at + (i % 3 === 0 ? 0 : 75), { kind: 'swing', aim, type: 'normal' })
    }
    for (const delta of [2050, 1500, 15000]) {
      now += delta
      const prev = g.release
      m.tick(now, aim)
      if (g.release !== prev || m.state.phase !== 'live') break
    }
    expect(m.state.bases).toBeLessThan(8)
    expect(m.state.outs).toBeLessThanOrEqual(3)
  }
  expect(m.state.phase).toBe('final')
  expect(m.state.lines[0].length).toBeGreaterThanOrEqual(9)
  expect(m.state.lines[1].length).toBeGreaterThanOrEqual(9)
  expect(m.state.lines.map((row) => row.reduce((a, b) => a + b, 0))).toEqual(m.state.runs)
  expect(m.state.runs[0]).not.toBe(m.state.runs[1])
})
const play = (s, result, bases = 0) => scorePlay(s, { result, bases, carry: 96, speed: 35 })

test('walks only force runners, hits clear the correct bases and order wraps', () => {
  const s = newScore()
  s.bases = 4
  play(s, '볼넷')
  expect(s.bases).toBe(5)
  play(s, '볼넷')
  expect(s.bases).toBe(7)
  play(s, '볼넷')
  expect(s.runs).toEqual([1, 0])
  play(s, '2루타', 2)
  expect(s.bases).toBe(6)
  expect(s.runs[0]).toBe(3)
  s.order[0] = 9
  play(s, '홈런', 4)
  expect(s.runs[0]).toBe(6)
  expect(s.lines[0][0]).toBe(6)
  expect(s.hits[0]).toBe(2)
  expect(s.order[0]).toBe(1)
  expect(s.bases).toBe(0)
})
test('double play ends half, sacrifice fly needs fewer than two outs', () => {
  const s = newScore()
  s.bases = 5
  expect(play(s, '중견수 뜬공 아웃')).toBe('희생플라이')
  expect(s.runs[0]).toBe(1)
  expect(play(s, '유격수 땅볼 아웃')).toBe('병살타')
  expect(s.outs).toBe(3)
  finishHalf(s)
  expect(s.phase).toBe('change')
  expect(s.bottom).toBe(true)
  expect(s.bases).toBe(0)
  s.bases = 4
  s.outs = 2
  play(s, '우익수 뜬공 아웃')
  expect(s.runs[1]).toBe(0)
})
test('skip bottom when ahead, extras when tied, walk-off grand slam counts all four', () => {
  const s = newScore()
  for (let i = 0; i < 17; i++) {
    s.outs = 3
    finishHalf(s)
  }
  expect(s.inning).toBe(9)
  const skip = { ...s, phase: 'live', bottom: false, outs: 2, runs: [3, 4] }
  finishHalf(skip)
  expect(skip.phase).toBe('live')
  skip.outs = 3
  finishHalf(skip)
  expect(skip.phase).toBe('final')
  s.outs = 3
  finishHalf(s)
  expect(s.inning).toBe(10)
  expect(s.bottom).toBe(false)
  s.outs = 3
  finishHalf(s)
  s.bases = 7
  play(s, '홈런', 4)
  finishHalf(s)
  expect(s.phase).toBe('final')
  expect(s.runs).toEqual([0, 4])
})
test('live sessions resolve a full game from first pitch to final with no skipped turns', () => {
  const m = new Match(defaults, { random: () => 0.5 }),
    aim = { x: 0, y: 0 }
  let now = 0,
    halves = 0
  for (let i = 0; i < 300 && m.state.phase !== 'final'; i++) {
    if (['intro', 'change'].includes(m.state.phase)) {
      m.resumeHalf(now)
      halves++
    }
    if (m.state.phase === 'pitch') {
      m.input('away', now, { kind: 'pitch', type: 0, cell: 12 })
      m.input('away', now + m.state.control.target, { kind: 'release' })
    }
    expect(m.state.phase).toBe('live')
    const p = m.game.current
    // Give the home team a first-inning lead, then move pitches away
    // from the CPU's planned swing so every remaining batter strikes out.
    if (m.state.bottom && m.state.runs[1] > 0) p.ty = 1.2
    now += 3100
    m.tick(now, aim)
    now += 15000
    m.tick(now, aim)
  }
  expect(m.state.phase).toBe('final')
  expect(halves).toBe(17)
  expect(m.state.outs).toBe(3)
  expect(m.game.history).toHaveLength(27)
  expect(m.state.lines[1]).toHaveLength(8)
  expect(m.state.runs[1]).toBeGreaterThan(0)
})

function seededRandom() {
  let seed = 739
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

test('two human teams exchange roles after three strikeouts', () => {
  const m = new Match(defaults, { home: 'player', random: seededRandom() })
  const pitch = { kind: 'pitch', type: 0, cell: 12 }
  const aim = { x: 0, y: 0 }
  const swing = { kind: 'swing', type: 'normal', aim }
  m.resumeHalf(0)
  for (let i = 0; i < 9; i++) {
    const now = i * 6000
    m.input('away', now, pitch)
    m.input('home', now, { ...pitch, cell: 25 })
    expect(m.state.phase).toBe('pitch')
    m.input('home', now, pitch)
    const release = now + m.state.control.target
    m.input('away', release, { kind: 'release' })
    expect(m.state.control.grade).toBe('')
    m.input('home', release, { kind: 'release' })
    m.input('home', now + 1400, swing)
    expect(m.game.result).toBe('')
    m.tick(now + 2000, aim)
    m.tick(now + 5500, aim)
  }
  expect(m.state.phase).toBe('change')
  m.resumeHalf(54000)
  expect(m.batter).toBe('home')
  m.input('away', 54000, pitch)
  m.input('away', 54000 + m.state.control.target, { kind: 'release' })
  const at = m.game.release + m.game.current.duration - 90
  m.input('home', at, swing)
  expect(m.game.timing).not.toBeNull()
  expect(m.game.total).toBe(1)
})

test('same random stream and inputs reproduce pitch control and CPU decisions', () => {
  function run() {
    const m = new Match(defaults, { random: seededRandom() })
    m.state.bottom = true
    m.resumeHalf(0)
    m.input('away', 0, { kind: 'pitch', type: 2, cell: 12 })
    m.input('away', 540, { kind: 'release' })
    m.tick(2200, { x: 0, y: 0 })
    return [m.game.current, m.state.control, m.game.timing, m.game.result, m.game.aim]
  }
  expect(run()).toEqual(run())
})
