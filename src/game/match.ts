import { Session, type Aim } from './session'
import { defaults, type Options } from './practice'
import { idealShift } from './judge'

type Phase = 'intro' | 'live' | 'pitch' | 'change' | 'final'
export function newScore() {
  return {
    inning: 1,
    bottom: false,
    outs: 0,
    bases: 0,
    runs: [0, 0],
    hits: [0, 0],
    order: [1, 1],
    lines: [[0] as number[], [] as number[]],
    phase: 'intro' as Phase,
    paused: false,
    notice: '',
    last: '',
    count: { balls: 0, strikes: 0 },
    pitchCount: 0,
    lastType: -1,
    control: undefined as
      { start: number; target: number; x: number; y: number; grade: string; stop?: number } | undefined,
    startingBases: 0,
    startingOuts: 0,
    scored: 0,
  }
}
export type MatchScore = ReturnType<typeof newScore>
type Outcome = { result: string; bases: number; carry: number; speed: number }

// Bits 0..2 hold first through third. A walk moves only the contiguous
// chain starting at first. A hit advances every runner by the hit distance.
export function scorePlay(score: MatchScore, play: Outcome) {
  const team = score.bottom ? 1 : 0
  const { result, bases, carry, speed } = play
  let runners = score.bases,
    outs = score.outs,
    runs = 0,
    label = result
  if (result === '볼넷') {
    if (runners === 7) runs++
    runners = (runners | (runners + 1)) & 7
  } else if (bases > 0) {
    score.hits[team]++
    const moved = ((runners << 1) | 1) << (bases - 1)
    runners = moved & 7
    for (let n = moved >> 3; n; n >>= 1) runs += n & 1
  } else {
    if (result.includes('땅볼') && runners & 1 && outs < 2 && speed >= 27) {
      outs++
      runners &= 6
      label = '병살타'
    } else if (result.includes('뜬공') && runners & 4 && outs < 2 && carry >= 78) {
      runners &= 3
      runs++
      label = '희생플라이'
    }
    outs++
  }
  if (score.bottom && score.inning >= 9 && bases !== 4)
    runs = Math.min(runs, Math.max(0, score.runs[0] - score.runs[1] + 1))
  score.runs[team] += runs
  score.scored = runs
  score.lines[team][score.inning - 1] += runs
  score.order[team] = (score.order[team] % 9) + 1
  score.bases = runners
  score.outs = outs
  score.notice = label + (runs ? '  +' + runs + '점' : '')
  score.count = { balls: 0, strikes: 0 }
  return label
}

export function finishHalf(s: MatchScore) {
  const [away, home] = s.runs
  const walkOff = s.bottom && home > away
  const complete = s.outs === 3 && (s.bottom ? home !== away : home > away)
  if (s.inning >= 9 && (walkOff || complete)) {
    s.phase = 'final'
  } else if (s.outs === 3) {
    if (s.bottom) s.inning++
    s.bottom = !s.bottom
    s.lines[s.bottom ? 1 : 0].push(0)
    s.bases = s.outs = 0
    s.phase = 'change'
    s.last = ''
    s.lastType = -1
  }
}

// Each lineup keeps its own pitch count, hitter statistics and batting order.
export class Match {
  state = newScore()
  private teams = [new Session(), new Session('cpu')]
  private resolved = false
  private swing?: { at: number; aim: Aim; power: boolean }
  private repeated = 0
  constructor(readonly options: Options) {}
  get game() {
    return this.teams[this.state.bottom ? 1 : 0]
  }
  private refresh() {
    this.state = { ...this.state }
  }
  pause(paused: boolean) {
    this.state = { ...this.state, paused }
  }
  resumeHalf(now: number) {
    const s = this.state
    if (!['intro', 'change'].includes(s.phase)) return
    s.notice = ''
    s.scored = 0
    this.game.previous = undefined
    s.pitchCount = this.game.total
    this.repeated = 0
    if (s.bottom) {
      s.phase = 'pitch'
      this.refresh()
    } else this.startPitch(now)
  }
  private startPitch(now: number, type?: number) {
    const s = this.state,
      game = this.game
    const o = this.options
    const lineup = s.order[s.bottom ? 1 : 0]
    const power = lineup >= 3 && lineup <= 5
    game.start(now, {
      ...o,
      picks: type === undefined ? defaults.picks : [type],
      zones: defaults.zones,
      balls: 30,
      bats: s.bottom ? (s.order[1] % 3 === 0 ? 1 : 0) : o.bats,
      hand: o.hand || 1,
    })
    const pitch = game.current!
    const fatigue = Math.max(0, Math.min(1, (game.total - 65) / 55))
    pitch.kmh -= Math.round(6 * fatigue)
    pitch.duration = (61200 / pitch.kmh) * pitch.pace
    game.battingPower = power ? 1.045 : lineup <= 2 ? 0.98 : 1
    game.difficulty = {
      ...game.difficulty,
      pci: game.difficulty.pci * (power ? 0.95 : lineup <= 2 ? 1.06 : 1),
    }
    s.control = undefined
    s.phase = 'live'
    s.notice = ''
    s.scored = 0
    s.startingBases = s.bases
    s.startingOuts = s.outs
    s.pitchCount = game.total + 1
    this.resolved = false
    this.swing = undefined
    this.refresh()
  }
  pitch(now: number, type: number, cell: number) {
    if (this.state.phase !== 'pitch' || this.state.paused) return
    this.startPitch(now, type)
    const s = this.state,
      game = this.game,
      p = game.current!
    // The mound view reverses field x.
    p.tx = (2 - (cell % 5)) * 0.64
    p.ty = (Math.floor(cell / 5) - 2) * 0.83
    s.control = {
      start: now,
      target: 600 + Math.round(Math.random() * 200),
      x: p.tx,
      y: p.ty,
      grade: '',
    }
    this.repeated = s.lastType === type ? Math.min(3, this.repeated + 1) : 0
    s.lastType = type
  }
  releasePitch(now: number) {
    const s = this.state,
      c = s.control,
      game = this.game,
      p = game.current
    if (!c || c.grade || s.paused || s.phase !== 'live' || !p) return
    const missed = now >= game.release
    c.stop = Math.min(now, game.release) - c.start
    const delta = c.stop - c.target
    const errorMs = Math.abs(delta)
    c.grade = missed
      ? '입력 놓침'
      : errorMs <= 45
        ? '완벽'
        : errorMs <= 110
          ? '좋음'
          : delta < 0
            ? '빠름'
            : '늦음'
    const miss = missed ? 1 : Math.min(1, Math.max(0, errorMs - 45) / 285)
    const fatigue = Math.min(0.23, Math.max(0, game.total - 65) * 0.004)
    const spread = miss * (0.65 + fatigue)
    const jitter = () => Math.random() + Math.random() - 1
    p.tx = c.x + spread * jitter()
    p.ty = c.y + spread * (1.5 * Math.sign(delta) + jitter() * 0.5)
    this.refresh()
    const edge = Math.max(Math.abs(p.tx), Math.abs(p.ty) / 1.3)
    const level = this.options.level
    const chance =
      edge <= 1
        ? 0.75 + 0.1 * s.count.strikes - 0.09 * edge
        : 0.28 + 0.07 * s.count.strikes - 0.055 * level
    if (Math.random() < chance) {
      const error = (1.23 - 0.11 * level - 0.105 * this.repeated) * (0.82 + 0.4 * edge)
      const delay = idealShift(p.tx * game.mirror) + Math.round(jitter() * 96 * error)
      this.swing = {
        at: game.release + p.duration - 90 + delay,
        aim: { x: p.tx + jitter() * 0.86 * error, y: p.ty + jitter() * 0.77 * error },
        power: s.order[1] === 4 && s.count.strikes < 2,
      }
    }
  }
  private resolve() {
    if (this.resolved) return
    this.resolved = true
    const s = this.state,
      g = this.game,
      f = g.flight
    const end = g.completedAppearance
    s.last = g.current!.type.name + ' · ' + g.current!.kmh + ' km/h · ' + g.result
    if (end) {
      const label = scorePlay(s, {
        result: g.result,
        bases: f?.kind === '홈런' ? 4 : (f?.play?.bases ?? 0),
        carry: f?.carry ?? 0,
        speed: f?.speed ?? 0,
      })
      g.result = label
      s.last = g.current!.type.name + ' · ' + g.current!.kmh + ' km/h · ' + s.notice
    } else s.count = g.displayCount
    this.refresh()
  }
  tick(now: number, aim: Aim) {
    const s = this.state
    if (s.phase !== 'live' || s.paused) return
    const game = this.game
    if (s.control && !s.control.grade && now >= game.release) this.releasePitch(now)
    if (this.swing && now >= this.swing.at) {
      const { at, aim, power } = this.swing
      game.hit(at, aim, power ? 'power' : 'normal')
      this.swing = undefined
    }
    if (game.stage(now) === 'analysis') this.resolve()
    game.tick(now, aim, this.options, () => {
      this.resolve()
      game.stop()
      finishHalf(this.state)
      if (this.state.phase === 'live') {
        if (this.state.bottom) this.state.phase = 'pitch'
        else return this.startPitch(now)
      }
      this.refresh()
    })
  }
}
