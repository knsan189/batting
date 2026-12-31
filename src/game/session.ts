import { Vector3 } from 'three'
import { advance, choose, coordinates, type Options, type Pitch } from './practice'
import { collide, swingPath } from './bat'
import { simulateFlight, flightTime, type Flight } from './flight'

export type Aim = { x: number; y: number }
const clamp = (v: number) => Math.min(1, Math.max(-1, v))
const pitchEnd = 360

// Timing error in milliseconds that still puts a well-aimed ball in play.
export const goodTiming = 30
// Half-extents of the drawn PCI in zone units.
const pci = { x: 0.72, y: 0.36 }

// The bat is far thinner than the PCI. Pull the swing towards a ball inside the PCI so that
// its edge still makes weak contact, then fade the help out just beyond the edge.
export function assist(aim: Aim, ball: Aim): Aim {
  const dx = aim.x - ball.x,
    dy = aim.y - ball.y
  const edge = ((dx / pci.x) ** 4 + (dy / pci.y) ** 4) ** 0.25
  const help = Math.min(1, Math.max(0, (1.35 - edge) / 0.35))
  return { x: ball.x + dx * (1 - 0.4 * help), y: ball.y + dy * (1 - 0.64 * help) }
}

// All timestamps are milliseconds on the same monotonic clock supplied by the caller.
export class Session {
  current?: Pitch
  release = 0
  paused = false
  total = 0
  hits = 0
  perfect = 0
  history: string[] = []
  atBat = 1
  private count = { balls: 0, strikes: 0 }
  displayCount = this.count
  private pitches = 0

  swingAt = -Infinity
  swing = swingPath(0, 0, 0, 90, 0)
  aim: Aim = { x: 0, y: 0 }
  timing: number | null = null
  flight?: Flight
  private contactAt = Infinity
  result = ''
  best = false

  get playing() {
    return !!this.current
  }
  private get plate() {
    return this.release + (this.current?.duration ?? 0)
  }
  // The catcher sits behind the plate, past the last moment a late swing can reach the ball.
  get caughtAt() {
    return this.plate + 90
  }
  elapsedFlight(now: number) {
    return (now - this.contactAt) / 1000
  }
  marker(now: number) {
    return this.result !== '' && !this.flight && this.timing !== null && now > this.plate + pitchEnd
  }

  stage(now: number) {
    if (!this.current) return 'idle'
    if (now < this.release) return 'windup'
    if (this.flight) return now < this.contactAt ? 'pitch' : 'analysis'
    if (!this.result) return 'pitch'
    return now > this.plate + pitchEnd ? 'analysis' : 'result'
  }

  start(now: number, options: Options) {
    this.current = choose(options, this.count)
    this.release = now + 1050
    this.atBat = this.history.length + 1
    this.displayCount = this.count
    this.flight = undefined
    this.result = ''
    this.timing = null
    this.best = false
    this.swingAt = -Infinity
    this.contactAt = Infinity
  }

  stop() {
    this.paused = true
    this.current = undefined
    this.flight = undefined
    this.result = ''
  }

  private point(offset: number) {
    return new Vector3(...coordinates(this.current!, offset))
  }
  ball(now: number) {
    if (!this.current || now < this.release || now > this.plate + pitchEnd) return
    return this.point(now - this.plate)
  }

  tick(now: number, aim: Aim, options: Options) {
    if (!this.current) return
    if (this.flight) {
      if (this.elapsedFlight(now) > flightTime(this.flight)) this.start(now, options)
    } else if (this.result) {
      if (now >= this.plate + 2900) this.start(now, options)
    } else if (now > this.plate + 125) {
      this.aim = { ...aim }
      const { tx, ty } = this.current
      this.record(Math.abs(tx) <= 1 && Math.abs(ty) <= 1.3 ? '스트라이크' : '볼')
    }
  }

  hit(now: number, aim: Aim) {
    if (!this.current || this.result || now < this.release) return
    const offset = now - this.plate
    const ms = Math.round(offset + 90)
    this.aim = { ...aim }
    this.timing = ms
    this.swingAt = now
    const { x, y } = assist(aim, { x: this.current.tx, y: this.current.ty })
    this.swing = swingPath(x, y, clamp(ms / 96) * 1.12, 90 - 54 * clamp(ms / 85), 0)
    const contact = collide(this.swing, offset, (t) => this.point(t))
    if (!contact) {
      this.record('헛스윙')
      return
    }
    this.flight = simulateFlight(this.point(contact.ms), contact)
    const { kind, speed, angle } = this.flight
    this.best =
      kind === '홈런' ||
      (contact.quality > 0.77 &&
        Math.abs(ms) <= goodTiming &&
        speed > 37 &&
        angle >= 5 &&
        angle <= 40 &&
        -contact.velocity.z > speed * 0.7)
    this.contactAt = this.plate + contact.ms
    this.record(kind)
  }

  private record(kind: string) {
    this.total++
    this.pitches++
    if (this.flight) this.hits++
    if (this.best) this.perfect++
    const next = advance(this.count, kind)
    this.count = { balls: next.balls, strikes: next.strikes }
    this.result = next.end || kind
    if (next.end) {
      if (kind === '파울팁' && next.end === '삼진') this.result = '파울팁 삼진'
      this.history.push(this.atBat + '타석 · ' + this.pitches + '구 · ' + next.end)
      this.pitches = 0
    } else this.displayCount = this.count
  }
}
