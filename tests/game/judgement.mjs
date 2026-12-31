import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import assert from 'node:assert/strict'

const bundle = await build({
  stdin: {
    contents: `export { Session } from './session'
      export { simulateFlight } from './flight'
      export { Vector3 } from 'three'`,
    resolveDir: fileURLToPath(new URL('../../src/game/', import.meta.url)),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const { Session, simulateFlight, Vector3 } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
)

// A ball that clears the fence is a home run and never comes back into play.
function launch(speed, angle, azimuth = 0) {
  const [a, z] = [angle, azimuth].map((v) => (v * Math.PI) / 180)
  const velocity = new Vector3(Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a))
  return simulateFlight(new Vector3(0, 1, 0), { velocity: velocity.multiplyScalar(speed), location: '' })
}
const radius = (p) => Math.hypot(p.x, p.z)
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

// Fixed seed, so a failure can be reproduced.
let seed = 83
Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const options = { profile: 0, level: 1, balls: 0, picks: [0, 3, 4, 7], zones: [0, 2, 4, 6, 8] }
function swing(ms, dx, dy) {
  const game = new Session()
  game.start(0, options)
  const { duration, tx, ty } = game.current
  game.hit(game.release + duration - 90 + ms, { x: tx + dx, y: ty + dy })
  return game
}
for (let i = 0; i < 1000; i++) {
  // On-time swings make contact whenever the ball is inside the drawn PCI, but not far outside it.
  for (const [dx, dy] of [
    [0, 0.33],
    [0, -0.33],
    [0.6, 0],
    [-0.6, 0],
  ])
    assert(swing(0, dx, dy).flight, `missed at ${dx}, ${dy}`)
  for (const dy of [0.55, -0.55]) assert(!swing(0, 0, dy).flight)
  // Home runs always count as squared up. Otherwise the launch angle has to be playable.
  assert(swing(0, 0, 0).best)
  const { best, flight } = swing(Math.random() * 60 - 30, 0, Math.random() * 0.7 - 0.35)
  if (best && flight.kind !== '홈런') assert(flight.angle >= 5 && flight.angle <= 40)
}
console.log('Home runs, PCI contact and squared-up calls passed')
