/// <reference types="vite/client" />
import { Application } from 'pixi.js'
import { createSound } from './src/audio/sound'
import { Session } from './src/game/session'
import { Match } from './src/game/match'
import { bindControls } from './src/input/controls'
import { createView } from './src/render/view'
import { mountHud } from './src/ui/Hud'
import { publish, useGameUI } from './src/ui/store'

// Not a top-level await: in the single-file build, PixiJS's lazily imported modules sit below this code
// and are only initialized once the module has finished evaluating.
async function boot() {
  const app = new Application()
  await app.init({
    backgroundAlpha: 0,
    antialias: true,
    resolution: Math.min(devicePixelRatio, 2),
    autoDensity: true,
  })
  document.querySelector('#park')!.after(app.canvas)

  const practice = new Session()
  let match: Match | undefined
  let frozen: number | undefined,
    delay = 0
  const clock = () => (frozen ?? performance.now()) - delay
  const batting = () =>
    match ? match.state.phase === 'live' && !match.state.bottom && !match.state.paused : practice.playing
  const aim = { x: 0, y: 0 }
  const view = createView(app)
  const sound = createSound()
  publish(practice, performance.now())
  mountHud({
    start: () => {
      const now = performance.now()
      practice.start(now, useGameUI.getState().options)
      sound.start()
      publish(practice, now)
    },
    openMatch: () => {
      frozen = undefined
      delay = 0
      match = new Match(useGameUI.getState().options)
      aim.x = aim.y = 0
      publish(match.game, clock(), match.state)
    },
    exit: () => {
      sound.stop()
      releaseStick()
      frozen = undefined
      delay = 0
      match = undefined
      publish(practice, clock())
    },
    proceed: () => {
      if (!match) return
      if (frozen !== undefined) {
        delay += performance.now() - frozen
        frozen = undefined
        match.pause(false)
      } else match.resumeHalf(clock())
      sound.start()
      publish(match.game, clock(), match.state)
    },
    clock,
    releasePitch: () => match?.releasePitch(clock()),
    pitch: (type, cell) => match?.pitch(clock(), type, cell),
    pause,
  })
  const releaseStick = bindControls(
    aim,
    view.layout,
    batting,
    (type) => {
      if (batting()) (match?.game ?? practice).hit(clock(), aim, type)
    },
    (touch) => useGameUI.setState({ touch }),
    () => useGameUI.getState().options,
  )

  function pause() {
    if (match) {
      if (frozen !== undefined || !['live', 'pitch'].includes(match.state.phase)) return
      frozen = performance.now()
      match.pause(true)
      releaseStick()
      sound.stop()
      publish(match.game, clock(), match.state)
      return
    }
    if (!practice.playing) return
    releaseStick()
    practice.stop()
    sound.stop()
    publish(practice, performance.now())
  }
  addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })

  app.ticker.add(() => {
    if (frozen !== undefined) return
    const now = clock()
    if (match) match.tick(now, aim)
    else practice.tick(now, aim, useGameUI.getState().options)
    const game = match?.game ?? practice
    publish(game, now, match?.state)
    sound.update(game, now, useGameUI.getState().sound)
    const { camera, light } = useGameUI.getState().options
    view.draw(game, aim, now, camera, light, match?.state)
  })
}

void boot()
