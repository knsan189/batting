import assert from 'node:assert/strict'
import { advance, choose, types, coordinates, defaults } from '../../src/game/practice.ts'
const full = { balls: 3, strikes: 2 }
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
          assert(Math.abs(x - 0.28 * p.tx) < 1e-8 && Math.abs(y - 0.95 + 0.28 * p.ty) < 1e-8 && z === 0)
        }
console.log('5760 pitches and count checks passed')
