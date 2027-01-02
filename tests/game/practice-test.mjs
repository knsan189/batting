import { test } from 'vitest'
import assert from 'node:assert/strict'
import { advance, choose, types, coordinates, defaults, isLeft } from '../../src/game/practice.ts'
const full = { balls: 3, strikes: 2 }
test('delivery slots share the target and preserve the two handed release', () => {
  for (const delivery of [0, 1, 2]) {
    const p = choose({ ...defaults, delivery }, full, false)
    for (const left of [false, true]) {
      const pitch = { ...p, left }
      const [x, y] = coordinates(pitch, -pitch.duration)
      assert.equal(x, (left ? 1 : -1) * p.slot.x)
      assert.equal(y, p.slot.y)
      const [tx, ty] = coordinates(pitch, 0)
      assert(Math.abs(tx - p.tx * 0.28) < 1e-8 && Math.abs(ty - (0.95 - p.ty * 0.28)) < 1e-8)
    }
  }
})
test('Count and foul rules', () => {
  for (const [input, end] of [
    ['볼', '볼넷'],
    ['스트라이크', '삼진'],
    ['헛스윙', '삼진'],
    ['파울팁', '삼진'],
    ['라인드라이브', '라인드라이브'],
  ]) {
    assert.deepEqual(advance(full, input), { balls: 0, strikes: 0, end })
  }
  assert.deepEqual(advance(full, '파울'), { ...full, end: '' })
})
test('5760 pitch combinations', () => {
  assert.equal(advance({ balls: 0, strikes: 1 }, '파울').strikes, 2)
  for (let id = 0; id < 8; id++)
    for (let zone = 0; zone < 9; zone++)
      for (const balls of [0, 100])
        for (let level = 0; level < 4; level++)
          for (let j = 0; j < 10; j++) {
            const p = choose(
              { ...defaults, profile: j % 3, level, balls, picks: [id], zones: [zone] },
              full,
            )
            assert.equal(p.type, types[id])
            assert(p.kmh >= p.type.min && p.kmh <= p.type.max)
            assert.equal(Math.abs(p.tx) > 1 || Math.abs(p.ty) > 1.3, balls === 100)
            if (!balls)
              assert.equal(Math.floor((p.tx + 1) * 1.5) + 3 * Math.floor(((p.ty + 1.3) * 3) / 2.6), zone)
            assert.deepEqual(coordinates(p, -p.duration), [-0.62, 1.8, -17])
            const [x, y, z] = coordinates(p, 0)
            assert(
              Math.abs(x - 0.28 * p.tx) < 1e-8 && Math.abs(y - 0.95 + 0.28 * p.ty) < 1e-8 && z === 0,
            )
          }
})
test('high targets reduce extra vertical break without moving the endpoints or lateral path', () => {
  for (const type of types) {
    const p = { type, duration: 800, tx: 0, ty: -0.83, left: false }
    const midpoint = (aimY) => coordinates({ ...p, aimY }, -400)
    const [x, y] = midpoint(0)
    const baseline = (1.8 + 0.95 - 0.28 * p.ty) / 2 + (0.42 * (1 + type.late / 2)) / 4
    const loss = ['투심', '커브', '체인지업'].includes(type.name) ? 0.3 : 0
    for (const [aimY, scale] of [
      [0.83, 0],
      [-0.83, 0.5],
      [-1.66, 1],
      [-2, 1],
    ]) {
      const [mx, my] = midpoint(aimY)
      assert.equal(mx, x)
      assert(Math.abs(my - y + (y - baseline) * loss * scale) < 1e-9, type.name)
      for (const offset of [-800, 0])
        assert.deepEqual(coordinates({ ...p, aimY }, offset), coordinates(p, offset))
    }
    assert.deepEqual(coordinates(p, -400), midpoint(p.ty))
  }
})
test('Mirrored trajectories and pitch selection', () => {
  // A left-hander is the mirror image of a right-hander, with the same speed and drop.
  for (const type of types) {
    const pitch = { type, kmh: 140, duration: 800, tx: 0.4, ty: 0.3 }
    for (let offset = -800; offset <= 0; offset += 50) {
      const [x, y, z] = coordinates({ ...pitch, left: false }, offset)
      const [mx, my, mz] = coordinates({ ...pitch, tx: -0.4, left: true }, offset)
      assert(Math.abs(x + mx) < 1e-9 && y === my && z === mz)
    }
  }
  // Sideways movement against a straight line between release and plate: sliders break away from
  // the throwing arm and changeups towards it.
  for (const [id, right] of [
    [3, 1],
    [7, 1],
    [1, -1],
    [5, -1],
  ])
    for (const left of [false, true]) {
      const pitch = { type: types[id], kmh: 140, duration: 800, tx: 0, ty: 0, left }
      const plain = { ...pitch, type: { ...types[id], run: 0 } }
      const bend = coordinates(pitch, -400)[0] - coordinates(plain, -400)[0]
      // The ball bows out first and then comes back in the direction of the break.
      assert.equal(Math.sign(-bend), left ? -right : right)
    }
  // Pitches drop about as much as real ones: gravity over the flight, less lift or more push from spin.
  for (const type of types) {
    const pitch = { type, duration: 800, tx: 0, ty: 0, left: false }
    const height = (offset) => coordinates(pitch, offset)[1]
    const drop = 4 * (height(-400) - (height(-800) + height(0)) / 2)
    const seconds = 17 / ((type.min + type.max) / 2 / 3.6)
    const ratio = drop / (4.905 * seconds ** 2)
    assert(ratio > 0.4 && ratio < 1.3, `${type.name} ${ratio}`)
  }
  assert.equal(isLeft({ ...defaults, hand: 1 }), false)
  assert.equal(isLeft({ ...defaults, hand: 2 }), true)
  const sample = Array.from({ length: 400 }, () => isLeft(defaults)).filter(Boolean).length
  assert(sample > 120 && sample < 280)
})
