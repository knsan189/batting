/// <reference types="vite/client" />
import { Application } from 'pixi.js'
import artwork from './src/assets/title.png'
import { atlasLoads } from './src/render/animation/SpriteAnimator'
import { createSound } from './src/audio/sound'
import { Session } from './src/game/session'
import { Match } from './src/game/match'
import { bindControls } from './src/input/controls'
import { createView } from './src/render/view'
import { mountHud } from './src/ui/Hud'
import { publish, useGameUI } from './src/ui/store'

const loading = document.querySelector<HTMLElement>('#loading')!

// Not a top-level await: in the single-file build, PixiJS's lazily imported modules sit below this code
// and are only initialized once the module has finished evaluating.
async function boot() {
  const app = new Application()
  const title = new Image()
  title.src = artwork
  const graphics = app.init({
    backgroundAlpha: 0,
    antialias: true,
    resolution: Math.min(devicePixelRatio, 2),
    autoDensity: true,
  })
  const tasks = [...atlasLoads, title.decode(), graphics]
  const bar = loading.querySelector('progress')!
  const label = loading.querySelector('output')!
  let done = 0
  await Promise.all(
    tasks.map(async (task) => {
      await task
      bar.value = Math.round((++done / tasks.length) * 100)
      label.value = bar.value + '%'
    }),
  )
  document.querySelector('#park')!.after(app.canvas)

  const practice = new Session()
  let match: Match | undefined
  let frozen: number | undefined,
    delay = 0
  const clock = () => (frozen ?? performance.now()) - delay
  const batting = () =>
    match
      ? match.state.phase === 'live' && match.batter === 'away' && !match.state.paused
      : practice.playing
  const aim = { x: 0, y: 0 }
  const view = createView(app)
  const sound = createSound()
  publish(practice, performance.now())
  function openMatch(bullpen = false) {
    frozen = undefined
    delay = 0
    const { options } = useGameUI.getState()
    match = bullpen ? Match.pitchingPractice(options) : new Match(options)
    if (bullpen) sound.start()
    aim.x = aim.y = 0
    publish(match.game, clock(), match.state)
  }
  mountHud({
    start: () => {
      const now = performance.now()
      practice.start(now, useGameUI.getState().options)
      sound.start()
      publish(practice, now)
    },
    openMatch: () => openMatch(),
    openBullpen: () => openMatch(true),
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
    releasePitch: () => match?.input('away', clock(), { kind: 'release' }),
    pitch: (type, cell) => match?.input('away', clock(), { kind: 'pitch', type, cell }),
    pause,
  })
  const releaseStick = bindControls(
    aim,
    view.layout,
    batting,
    (type) => {
      if (!batting()) return
      if (match) match.input('away', clock(), { kind: 'swing', aim, type })
      else practice.hit(clock(), aim, type)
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
  .then(() => loading.remove())
  .catch((error) => {
    console.error('Night Bat startup failed', error)
    loading.querySelector('progress')!.hidden = true
    loading.querySelector('[role="status"]')!.textContent = '게임을 불러오지 못했어요.'
    const retry = loading.querySelector('button')!
    retry.hidden = false
    retry.onclick = () => location.reload()
  })
