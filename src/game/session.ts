import { Vector3 } from 'three'
import {
  advance,
  choose,
  coordinates,
  defaults,
  isLeft,
  levels,
  type Options,
  type Pitch,
} from './practice'
import { collide, swingPath } from './bat'
import {
  assist,
  exitBonus,
  gradePci,
  gradeTiming,
  idealShift,
  swings,
  swingYaw,
  timingCorrection,
  type Grade,
  type SwingType,
} from './judge'
import { simulateFlight, flightTime, playTime, type Flight } from './flight'

export type Aim = { x: number; y: number }
const clamp = (v: number) => Math.min(1, Math.max(-1, v))
const pitchEnd = 360
// Moves the launch angle towards a line drive without changing the speed or direction.
const lineDrive = (12 * Math.PI) / 180
function levelOut(velocity: Vector3, share: number) {
  const flat = Math.hypot(velocity.x, velocity.z)
  if (!share || !flat) return
  const speed = velocity.length()
  const launch = Math.atan2(velocity.y, flat)
  const angle = launch + (lineDrive - launch) * share
  const scale = (speed * Math.cos(angle)) / flat
  velocity.set(velocity.x * scale, speed * Math.sin(angle), velocity.z * scale)
}

// All timestamps are milliseconds on the same monotonic clock supplied by the caller.
export class Session {
  constructor(
    private readonly batterControl: 'player' | 'cpu' = 'player',
    private readonly random = () => Math.random(),
  ) {}

  current?: Pitch
  previous?: { name: string; speed: number; timing: number | null }
  release = 0
  paused = false
  total = 0
  hits = 0
  atBats = 0
  perfect = 0
  history: string[] = []
  atBat = 1
  left = false
  // -1 for a left-handed batter. The swing is always computed for a right-handed one, with the
  // pitch, the aim and the resulting contact mirrored.
  mirror = 1
  difficulty = levels[defaults.level]
  private count = { balls: 0, strikes: 0 }
  displayCount = this.count
  private pitches = 0

  swingAt = -Infinity
  swing = swingPath(0, 0, 0, 90, 0)
  aim: Aim = { x: 0, y: 0 }
  timing: number | null = null
  grades?: { timing: Grade; pci: Grade }
  perfectPerfect = false
  battingPower = 1
  completedAppearance = false
  swingType: SwingType = 'normal'
  flight?: Flight
  private contactAt = Infinity
  result = ''
  best = false

  get pciSize() {
    return swings[this.swingType].pci * this.difficulty.pci
  }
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
    return !this.flight && this.stage(now) === 'analysis'
  }

  // Fair balls stay undecided until they are fielded and any throw to first base arrives.
  pending(now: number) {
    return !!this.flight?.play && this.elapsedFlight(now) < playTime(this.flight)
  }

  stage(now: number) {
    if (!this.current) return 'idle'
    if (now < this.release) return 'windup'
    if (this.flight) return now < this.contactAt ? 'pitch' : this.pending(now) ? 'flight' : 'analysis'
    if (!this.result) return 'pitch'
    return now > this.plate + pitchEnd ? 'analysis' : 'result'
  }

  start(now: number, options: Options) {
    this.completedAppearance = false
    this.paused = false
    // The pitcher stays for the whole plate appearance unless the setting names the other hand.
    if (!this.pitches || options.hand) this.left = isLeft(options, this.random)
    this.difficulty = levels[options.level]
    this.mirror = options.bats === 1 ? -1 : 1
    this.current = choose(options, this.count, this.left, this.random)
    this.release = now + 1050
    this.atBat = this.history.length + 1
    this.displayCount = this.count
    this.flight = undefined
    this.result = ''
    this.timing = null
    this.grades = undefined
    this.perfectPerfect = false
    this.swingType = 'normal'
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
  private mirrored(offset: number) {
    const point = this.point(offset)
    point.x *= this.mirror
    return point
  }
  ball(now: number) {
    if (!this.current || now < this.release || now > this.plate + pitchEnd) return
    return this.point(now - this.plate)
  }

  private calledPitch() {
    const { tx, ty } = this.current!
    return Math.abs(tx) <= 1 && Math.abs(ty) <= 1.3 ? '스트라이크' : '볼'
  }

  // Independent throws never advance a batter's count or history.
  tickBullpen(now: number) {
    if (!this.result && now > this.plate + 125) {
      this.result = this.calledPitch()
      this.total++
    }
    return now >= this.plate + 1500
  }

  tick(now: number, aim: Aim, options: Options, next = () => this.start(now, options)) {
    if (!this.current) return
    if (this.flight) {
      if (this.elapsedFlight(now) > flightTime(this.flight)) next()
    } else if (this.result) {
      if (now >= this.plate + 2900) next()
    } else if (now > this.plate + 125) {
      this.aim = { ...aim }
      this.record(this.calledPitch())
    }
  }

  hit(now: number, aim: Aim, type: SwingType = 'normal') {
    if (!this.current || this.result || now < this.release) return
    const { power, level } = swings[type]
    const window = swings[type].window * this.difficulty.window
    const pressed = now - this.plate
    const { tx, ty, duration, pace } = this.current
    const shift = idealShift(tx * this.mirror)
    const ms = Math.round(pressed + 90 - shift)
    const correction = timingCorrection(ms, window)
    const offset = pressed + correction
    const error = ms + correction
    this.aim = { ...aim }
    this.timing = ms
    this.swingType = type
    const pci = this.pciSize
    this.swingAt = now + correction
    const target = { x: tx, y: ty }
    this.grades = { timing: gradeTiming(ms, duration, window), pci: gradePci(aim, target, pci) }
    const player = this.batterControl === 'player'
    const { x, y } = assist(aim, target, pci, player)
    // Meet the ball where it is at the ideal moment. The aim refers to the plate.
    const drift = this.mirrored(shift).sub(this.mirrored(0)).divideScalar(0.28)
    const yaw = swingYaw(error, this.grades.timing.tier, this.grades.pci.tier, player)
    this.swing = swingPath(
      x * this.mirror + drift.x,
      y - drift.y,
      yaw + 0.048 * clamp(tx * this.mirror),
      90 - 54 * clamp(error / 85),
      (17 * shift) / duration,
    )
    const contact = collide(this.swing, offset, (t) => this.mirrored(t), pace)
    if (!contact) {
      this.record('헛스윙')
      return
    }
    contact.velocity.multiplyScalar(
      this.battingPower * power * exitBonus(this.grades.timing, this.grades.pci),
    )
    levelOut(contact.velocity, level)
    contact.velocity.x *= this.mirror
    contact.sidespin *= this.mirror
    this.flight = simulateFlight(this.point(contact.ms), contact)
    const { kind, speed, angle } = this.flight
    this.best =
      kind === '홈런' ||
      (contact.quality > 0.77 &&
        ['perfect', 'good'].includes(this.grades.timing.tier) &&
        speed > 37 &&
        angle >= 5 &&
        angle <= 40 &&
        -contact.velocity.z > speed * 0.7)
    this.perfectPerfect = this.grades.timing.tier === 'perfect' && this.grades.pci.tier === 'perfect'
    this.contactAt = this.plate + contact.ms
    this.record(this.flight.play?.label ?? kind)
  }

  private record(kind: string) {
    const pitch = this.current!
    this.previous = { name: pitch.type.name, speed: Math.round(pitch.kmh), timing: this.timing }
    this.total++
    this.pitches++
    if (this.best) this.perfect++
    const next = advance(this.count, kind)
    this.count = { balls: next.balls, strikes: next.strikes }
    this.result = next.end || kind
    if (next.end) {
      this.completedAppearance = true
      if (next.end !== '볼넷') this.atBats++
      if (this.flight && (this.flight.play ? !this.flight.play.out : this.flight.kind === '홈런'))
        this.hits++
      if (kind === '파울팁' && next.end === '삼진') this.result = '파울팁 삼진'
      this.history.push(this.atBat + '타석 · ' + this.pitches + '구 · ' + next.end)
      this.pitches = 0
    } else this.displayCount = this.count
  }
}
