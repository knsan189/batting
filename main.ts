/// <reference types="vite/client" />
import { Application } from 'pixi.js'
import { createSound } from './src/audio/sound'
import { Session } from './src/game/session'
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

  const game = new Session()
  const aim = { x: 0, y: 0 }
  const view = createView(app)
  const sound = createSound()
  publish(game, performance.now())
  mountHud({
    start: () => {
      const now = performance.now()
      game.start(now, useGameUI.getState().options)
      sound.start()
      publish(game, now)
    },
    pause,
  })
  const releaseStick = bindControls(
    aim,
    view.layout,
    () => game.playing,
    (type) => game.hit(performance.now(), aim, type),
    (touch) => useGameUI.setState({ touch }),
    () => useGameUI.getState().options,
  )

  function pause() {
    if (!game.playing) return
    releaseStick()
    game.stop()
    sound.stop()
    publish(game, performance.now())
  }
  addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })

  app.ticker.add(() => {
    const now = performance.now()
    game.tick(now, aim, useGameUI.getState().options)
    publish(game, now)
    sound.update(game, now, useGameUI.getState().sound)
    const { camera, light } = useGameUI.getState().options
    view.draw(game, aim, now, camera, light)
  })
}

void boot()
