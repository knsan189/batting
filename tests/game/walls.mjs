import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { build } from 'esbuild'
import { collideFoulWall, constrainCamera, foulWalls, seatHeight } from '../../src/game/boundary.ts'
const bundle = await build({
  entryPoints: ['src/game/flight.ts'],
  bundle: true,
  write: false,
  format: 'esm',
})
const { simulateFlight } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
)
for (const { a, b, outward } of foulWalls) {
  const mid = a.clone().lerp(b, 0.5).setY(1)
  const before = mid.clone().addScaledVector(outward, -0.25)
  const after = mid.clone().addScaledVector(outward, 0.2)
  const v = outward.clone().multiplyScalar(54)
  assert.equal(collideFoulWall(before, after, v), 'bounce')
  assert(v.dot(outward) < 0 && v.length() < 54)
  assert(after.clone().sub(mid).dot(outward) < -0.036)
  assert.equal(collideFoulWall(before.setY(5), mid.clone().setY(5), v), 'over')
  const camera = mid.clone().addScaledVector(outward, 6)
  constrainCamera(camera)
  assert(foulWalls.every((w) => camera.dot(w.outward) <= w.limit - 0.449))
}
const flight = (x, y, z) =>
  simulateFlight(new V(0, 1, 0), { velocity: new V(x, y, z), location: 'test' })
for (const side of [-1, 1]) {
  const low = flight(side * 40, 1, -10)
  assert.equal(low.kind, '파울')
  assert(low.path.every((p) => foulWalls.every((w) => w.outward.dot(p) < w.limit)))
  const high = flight(side * 40, 18, -10)
  assert.equal(high.kind, '파울')
  const last = high.path.at(-1)
  assert(last.y > 3 && Math.abs(last.y - seatHeight(last)) < 0.001)
}
assert.equal(flight(0, 2, 22).kind, '파울팁')
assert.equal(flight(0, 9, -30).kind, '라인드라이브')
console.log('Foul fences: 8 panels, rebounds, camera, stands and scoring passed')
