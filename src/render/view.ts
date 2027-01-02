import { Application, Graphics } from 'pixi.js'
import { MathUtils } from 'three'
import {
  render,
  project,
  fit,
  delivery,
  dimPitcher,
  pitchScreen,
  setCamera,
  updatePark,
  setRunners,
} from './field'
import type { MatchScore } from '../game/match'
import { moveBat } from './bat'
import { spinBall } from './ball'
import { playback } from '../game/flight'
import { reach } from '../game/judge'
import { cameras, focusCamera } from './cameras'
import type { Session, Aim } from '../game/session'

export function createView(app: Application) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const g = app.stage.addChild(new Graphics())
  const hole = app.stage.addChild(new Graphics())
  const rim = app.stage.addChild(new Graphics())
  g.setMask({ mask: hole, inverse: true })
  function drawPCI(a: number, b: number, size: number) {
    const line = Math.min(3.4, Math.max(2.3, u * 0.043))
    const r = u * size * (focus ? 0.88 : 1)
    // Open the top and bottom along the incoming pitch's path.
    for (const side of [-1, 1]) {
      const X = (d: number) => a + side * r * d
      const ring = r * reach
      const R = (d: number) => a + side * ring * d
      g.moveTo(R(0.52), b - 0.36 * ring)
        .bezierCurveTo(R(0.79), b - 0.21 * ring, R(0.79), b + 0.21 * ring, R(0.52), b + 0.36 * ring)
        .stroke({ width: line * 0.55, color: 0xecffb5, alpha: focus ? 0.36 : 0.65, cap: 'round' })
      const cy = b + side * r * 0.19
      const d = line * 1.1
      g.poly([a - d, cy, a, cy - d, a + d, cy, a, cy + d])
        .fill(0xd3ff58)
        .stroke({ width: 1, color: 0x102118 })
      for (const dark of [true, false]) {
        g.moveTo(X(0.23), b - 0.3 * r)
          .bezierCurveTo(X(0.65), b - 0.23 * r, X(0.65), b + 0.23 * r, X(0.23), b + 0.3 * r)
          .moveTo(X(0.54), b)
          .lineTo(X(0.4), b)
          .stroke({
            width: line + (dark ? 2 : 0),
            cap: 'round',
            color: dark ? 0x102118 : 0xd3ff58,
            alpha: (dark ? 0.78 : 1) * (focus ? 0.74 : 1),
          })
      }
    }
  }
  function revealPitch() {
    const screen = pitchScreen()
    if (!screen) return
    const { center, radius } = screen
    const bx = ((center.x + 1) * w) / 2,
      by = ((1 - center.y) * h) / 2
    // The outline grows with the ball, so that it does not hide the change in size.
    const line = MathUtils.clamp(radius * 0.22, 1.3, 2.8)
    hole.circle(bx, by, radius + line * 0.4).fill(0xffffff)
    rim.circle(bx, by, radius + line * 0.4).stroke({ width: line, color: 0x091423, alpha: 0.95 })
  }
  let w = 0,
    h = 0,
    x = 0,
    y = 0,
    u = 0
  let focus = false,
    pitching = false
  function resize() {
    w = innerWidth
    h = innerHeight
    x = w / 2
    const tall = h > w
    u = tall ? Math.min(h * 0.11, w * 0.16) : Math.min(h * 0.15, w * 0.18)
    if (focus) u *= focusCamera.zoom
    // Reserve space below the batter's feet for the touch controls.
    y = tall ? Math.min(h * 0.51, h * 0.76 - u * 3.1) : h * 0.61
    if (pitching) {
      u = Math.min(h * 0.078, w * 0.085)
      y = h * (tall ? 0.405 : 0.46)
    }
    app.renderer.resize(w, h)
    fit(w, h, u, y)
  }
  resize()
  addEventListener('resize', resize)

  function draw(game: Session, aim: Aim, now: number, mode: number, light = 0, match?: MatchScore) {
    const moundView = !!match?.bottom
    setRunners(match, game.flight)
    const inPlay = game.flight && game.elapsedFlight(now) >= 0
    const pending = game.flight?.play && game.pending(now)
    const counted = game.flight && (!inPlay || pending)
    updatePark(
      light,
      game.hits -
        (counted && (game.flight?.kind === '홈런' || (game.flight?.play && !game.flight.play.out))
          ? 1
          : 0),
      game.atBats - (counted && (game.flight?.play || game.flight?.kind === '홈런') ? 1 : 0),
      inPlay ? Math.round(game.flight!.carry) : 0,
      reducedMotion.matches ? 0 : now,
      !!inPlay && game.flight?.kind === '홈런',
    )
    const nextFocus = !moundView && cameras[mode] === focusCamera
    if (focus !== nextFocus || pitching !== moundView) {
      pitching = moundView
      focus = nextFocus
      resize()
    }
    setCamera(mode, game.mirror, game.left, game.current?.slot)
    const elapsed = game.playing ? now - game.release : -Infinity
    const { x: px, y: py } = aim
    delivery(elapsed, game.left, game.current?.slot, game.displayCount.strikes > 0)
    if (game.current) spinBall(game.current, now)
    const arrival = game.current?.duration ?? 0
    dimPitcher(
      game.flight
        ? 1 - MathUtils.smoothstep(game.elapsedFlight(now), 0, 0.25)
        : MathUtils.smoothstep(elapsed, 0, 160) *
            (1 - MathUtils.smoothstep(elapsed, arrival + 120, arrival + 400)),
    )

    moveBat(
      game.playing ? now - game.swingAt : Infinity,
      game.swing.impact,
      (x * 0.28) / u,
      elapsed > arrival + 100 ? -Infinity : elapsed,
      game.mirror,
      h > w,
      pitching,
    )
    g.clear()
    rim.clear()
    hole.clear().rect(-10, -10, 1, 1).fill(0xffffff)
    if (game.flight && game.elapsedFlight(now) >= 0) {
      const seconds = game.elapsedFlight(now)
      const { path, azimuth, dt, play } = game.flight!
      const frame = Math.min(path.length - 1, (seconds * playback) / dt)
      const i = Math.floor(frame)
      const pos = path[i].clone().lerp(path[Math.min(i + 1, path.length - 1)], frame - i)
      const foul = game.flight.kind.startsWith('파울')
      const f = MathUtils.clamp(
        (seconds - (foul ? 0 : 0.045)) / (foul ? 0.23 : game.flight.kind === '땅볼' ? 0.27 : 0.36),
        0,
        1,
      )
      const time = seconds * playback
      // Watch the throw from the foul side, so that the runner does not cross the picture.
      const turn = play?.relay ? MathUtils.smoothstep(time, play.time, play.relay.release + 0.3) : 0
      const trail = render(
        pos,
        f * f * (3 - 2 * f),
        azimuth + (-0.45 - azimuth) * turn,
        play,
        time,
        game.flight.kind,
      )
      if (seconds < 0.16) {
        const hit = project(path[0])
        const progress = seconds / 0.16
        if (game.perfectPerfect && !reducedMotion.matches) {
          const cx = ((1 + hit.x) * w) / 2
          const cy = ((1 - hit.y) * h) / 2
          for (let i = 0; i < 12; i++) {
            const angle = (i * Math.PI) / 6
            const dx = u * Math.cos(angle)
            const dy = u * Math.sin(angle)
            const start = 0.23 + progress * 0.67
            const end = start + (i % 2 ? 0.14 : 0.29) * (1 - progress)
            g.moveTo(cx + dx * start, cy + dy * start).lineTo(cx + dx * end, cy + dy * end)
          }
          g.stroke({ width: 2, color: 0xfff5ab, alpha: 1 - progress, cap: 'round' })
        }
        g.circle(((1 + hit.x) * w) / 2, ((1 - hit.y) * h) / 2, u * (0.18 + 0.45 * progress)).stroke({
          width: 3,
          color: game.best ? 0xd3ff58 : 0xffffff,
          alpha: 1 - progress,
        })
      }
      for (let j = 1; trail > 0 && j <= 18 && j <= i; j++) {
        if (play?.relay && time >= play.relay.release && (i - j) * dt < play.relay.release) break
        const pt = project(path[i - j])
        if (pt.z < 1 && pt.z > 0)
          g.circle(((1 + pt.x) * w) / 2, ((1 - pt.y) * h) / 2, 3 * (1 - j / 20)).fill({
            color: 0xd3ff58,
            alpha: trail * 0.65 * (1 - j / 19),
          })
      }

      return
    }
    render(game.ball(now))
    // Fade the grid during delivery, keeping a quiet continuous frame in focus view.
    const zone = pitching
      ? 1
      : game.stage(now) === 'analysis'
        ? 1
        : 1 - MathUtils.smoothstep(elapsed, -720, -420)
    if (zone > 0) {
      g.rect(x - u, y - 1.3 * u, 2 * u, 2.6 * u)
        .fill({ color: 0x071321, alpha: 0.15 * zone })
        .stroke({ color: 0xffffff, width: 1.5, alpha: 0.68 * zone })
      for (const i of [-1, 1]) {
        g.moveTo(x + (i * u) / 3, y - 1.3 * u).lineTo(x + (i * u) / 3, y + 1.3 * u)
        g.moveTo(x - u, y + (i * u * 1.3) / 3).lineTo(x + u, y + (i * u * 1.3) / 3)
      }
      g.stroke({ color: 0xffffff, alpha: 0.25 * zone, width: 1 })
    }
    if (zone < 1 && focus) {
      g.rect(x - u, y - 1.3 * u, 2 * u, 2.6 * u).stroke({
        color: 0xffffff,
        width: 1.4,
        alpha: 0.45 * (1 - zone),
      })
    } else if (zone < 1) {
      const arm = 0.24 * u
      for (const dark of [true, false]) {
        for (const i of [-1, 1])
          for (const j of [-1, 1]) {
            const cx = x + i * u,
              cy = y + j * 1.3 * u
            g.moveTo(cx - i * arm, cy)
              .lineTo(cx, cy)
              .lineTo(cx, cy - j * arm)
          }
        g.stroke({
          width: dark ? 4 : 2,
          color: dark ? 0x071321 : 0xffffff,
          alpha: (dark ? 0.35 : 0.8) * (1 - zone),
        })
      }
    }
    const control = match?.control
    if (pitching && control && match.phase === 'live') {
      const cx = x - control.x * u,
        cy = y + control.y * u,
        radius = Math.max(7, u * 0.16)
      g.circle(cx, cy, radius).stroke({ color: 0x102037, width: 5 })
      g.circle(cx, cy, radius).stroke({ color: 0xd3ff58, width: 2.5 })
    }
    const showMarker = game.marker(now)
    const missed = !pitching && showMarker && game.timing !== null
    const a = x + (missed ? game.aim.x : px) * u,
      b = y + (missed ? game.aim.y : py) * u
    if (!pitching || missed) drawPCI(a, b, game.pciSize)

    revealPitch()
    if (showMarker) {
      const { tx, ty } = game.current!
      const mx = x + (pitching ? -tx : tx) * u,
        my = y + ty * u,
        r = Math.max(5, u * 0.085)
      if (missed) g.moveTo(a, b).lineTo(mx, my).stroke({ color: 0xffffff, width: 1.5, alpha: 0.75 })
      g.circle(mx, my, r + 3).fill(0x102037)
      g.circle(mx, my, r + 1.5).fill(0xffffff)
      g.circle(mx, my, r).fill(0xff493c)
    }
  }
  return { draw, layout: () => ({ x, y, u }) }
}
