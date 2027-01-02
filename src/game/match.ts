import { Session, type Aim } from './session'
import { types, defaults, highTarget, releaseWindows, type Options } from './practice'
import type { SwingType } from './judge'
import { planCpuSwing, type PlannedSwing } from './cpu'
import { newScore, scorePlay, finishHalf } from './score'
export type { MatchScore } from './score'

export type Side = 'away' | 'home'
type Control = 'player' | 'cpu'
type MatchConfig = { away?: Control; home?: Control; random?: () => number }
export type MatchInput =
  | { kind: 'pitch'; type: number; cell: number }
  | { kind: 'release' }
  | { kind: 'swing'; aim: Aim; type: SwingType }

// Each lineup keeps its own pitch count, hitter statistics and batting order.
export class Match {
  state = newScore()
  private readonly teams: Record<Side, Session>
  private readonly control: Record<Side, Control>
  private readonly random: () => number
  private resolved = false
  private swing?: PlannedSwing
  private repeated = 0
  constructor(
    readonly options: Options,
    { away = 'player', home = 'cpu', random = Math.random }: MatchConfig = {},
  ) {
    this.control = { away, home }
    this.random = random
    this.teams = { away: new Session(away, random), home: new Session(home, random) }
  }
  static pitchingPractice(options: Options) {
    const practice = new Match(options)
    practice.state.bottom = true
    practice.state.bullpen = { cell: 12, perfect: 0, strikes: 0, completed: 0 }
    practice.resumeHalf(0)
    return practice
  }
  get batter(): Side {
    return this.state.bottom ? 'home' : 'away'
  }
  get pitcher(): Side {
    return this.state.bottom ? 'away' : 'home'
  }
  get game() {
    return this.teams[this.batter]
  }

  // 'at' uses the same pause-adjusted match clock as tick().
  input(side: Side, at: number, input: MatchInput) {
    const s = this.state
    if (s.paused || this.control[side] !== 'player' || !Number.isFinite(at)) return
    switch (input.kind) {
      case 'pitch':
        if (side !== this.pitcher || s.phase !== 'pitch') return
        if (
          !Number.isInteger(input.type) ||
          !types[input.type] ||
          !Number.isInteger(input.cell) ||
          input.cell < 0 ||
          input.cell >= 25
        )
          return
        this.pitch(at, input.type, input.cell)
        break
      case 'release':
        if (side === this.pitcher && s.control && at >= s.control.start) this.releasePitch(at)
        break
      case 'swing':
        if (side !== this.batter || s.phase !== 'live' || at < this.game.release || this.game.result)
          return
        if (s.control && !s.control.grade) this.releasePitch(at)
        this.game.hit(at, input.aim, input.type)
    }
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
    if (this.control[this.pitcher] === 'player') {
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
      bats: this.control[this.batter] === 'cpu' ? (lineup % 3 === 0 ? 1 : 0) : o.bats,
      hand: o.hand || 1,
    })
    const pitch = game.current!
    const fatigue = s.bullpen ? 0 : Math.max(0, Math.min(1, (game.total - 65) / 55))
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
    if (type === undefined) this.planSwing()
    this.refresh()
  }
  private pitch(now: number, type: number, cell: number) {
    this.startPitch(now, type)
    const s = this.state,
      game = this.game,
      p = game.current!
    // The mound view reverses field x.
    if (s.bullpen) s.bullpen.cell = cell
    p.tx = (2 - (cell % 5)) * 0.64
    p.ty = (Math.floor(cell / 5) - 2) * 0.83
    p.aimY = p.ty
    s.control = {
      start: now,
      target: 600 + Math.round(this.random() * 200),
      x: p.tx,
      y: p.ty,
      grade: '',
    }
    this.repeated = s.lastType === type ? Math.min(3, this.repeated + 1) : 0
    s.lastType = type
  }
  private releasePitch(now: number) {
    const s = this.state,
      c = s.control,
      game = this.game,
      p = game.current
    if (!c || c.grade || s.paused || s.phase !== 'live' || !p) return
    const missed = now >= game.release
    if (!missed) c.stop = now - c.start
    const delta = (c.stop ?? Infinity) - c.target
    const errorMs = Math.abs(delta)
    c.grade = releaseWindows.find(({ ms }) => errorMs <= ms)?.grade ?? '나쁨'
    const miss = Math.min(1, Math.max(0, errorMs - releaseWindows[0].ms) / 285)
    const fatigue = s.bullpen ? 0 : Math.min(0.23, Math.max(0, game.total - 65) * 0.004)
    const penalty = (p.type.high?.spread ?? 0) * highTarget(c.y)
    const spread = miss * (0.65 + fatigue) * (1 + penalty)
    const jitter = () => this.random() + this.random() - 1
    p.tx = c.x + spread * jitter()
    p.ty = c.y + spread * (1.5 * Math.sign(delta) + jitter() * 0.5)
    this.refresh()
    if (!s.bullpen) this.planSwing()
  }
  private planSwing() {
    if (this.control[this.batter] !== 'cpu') return
    const s = this.state
    this.swing = planCpuSwing(
      this.game,
      this.options.level,
      s.count.strikes,
      s.order[s.bottom ? 1 : 0],
      this.repeated,
      this.random,
    )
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
    if (s.bullpen && s.control) {
      const ready = game.tickBullpen(now)
      if (game.total > s.bullpen.completed) {
        const { tx, ty } = game.current!
        const { grade, x, y } = s.control
        const distance = Math.round(28 * Math.hypot(tx - x, ty - y))
        s.bullpen.completed = game.total
        if (grade === '완벽') s.bullpen.perfect++
        if (game.result === '스트라이크') s.bullpen.strikes++
        s.last = grade + ' · ' + game.result + ' · 오차 ' + distance + 'cm'
        this.refresh()
      }
      if (ready) {
        game.stop()
        this.state.phase = 'pitch'
        this.refresh()
      }
      return
    }
    if (this.swing && now >= this.swing.at) {
      const { at, aim, type } = this.swing
      game.hit(at, aim, type)
      this.swing = undefined
    }
    if (game.stage(now) === 'analysis') this.resolve()
    game.tick(now, aim, this.options, () => {
      this.resolve()
      game.stop()
      finishHalf(this.state)
      if (this.state.phase === 'live') {
        if (this.control[this.pitcher] === 'player') this.state.phase = 'pitch'
        else return this.startPitch(now)
      }
      this.refresh()
    })
  }
}
