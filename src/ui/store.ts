import { create } from 'zustand'
import {
  defaults,
  deliveries,
  lighting,
  hands,
  levels,
  profiles,
  sides,
  types,
  type Options,
} from '../game/practice'
import { cameras } from '../render/cameras'
import type { Session } from '../game/session'
import type { MatchScore } from '../game/match'

const key = 'nightbat.practice.v1'
const soundKey = 'nightbat.sound.v1'
function readSound() {
  try {
    return localStorage.getItem(soundKey) !== 'off'
  } catch {
    return true
  }
}
function readOptions(): Options {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    const indices = (list: unknown, limit: number) =>
      Array.isArray(list) &&
      list.length > 0 &&
      list.every((i) => Number.isInteger(i) && i >= 0 && i < limit)
    if (
      saved &&
      indices(saved.picks, types.length) &&
      indices(saved.zones, 9) &&
      profiles[saved.profile] &&
      levels[saved.level] &&
      Number.isFinite(saved.balls) &&
      saved.balls >= 0 &&
      saved.balls <= 100
    )
      return {
        ...defaults,
        ...saved,
        delivery: deliveries[saved.delivery] ? saved.delivery : 0,
        light: lighting[saved.light] ? saved.light : 0,
        hand: hands[saved.hand] ? saved.hand : defaults.hand,
        bats: sides[saved.bats] ? saved.bats : defaults.bats,
        camera: cameras[saved.camera] ? saved.camera : defaults.camera,
        leftSwing: saved.leftSwing === true,
        vibration: saved.vibration !== false,
        buttonSize: [85, 100, 115].includes(saved.buttonSize) ? saved.buttonSize : defaults.buttonSize,
        buttonHeight: [0, 3, 7].includes(saved.buttonHeight)
          ? saved.buttonHeight
          : defaults.buttonHeight,
        sensitivity:
          Number.isFinite(saved.sensitivity) && saved.sensitivity >= 60 && saved.sensitivity <= 160
            ? saved.sensitivity
            : defaults.sensitivity,
      }
  } catch {
    /* Private browsing can disable local storage. */
  }
  return defaults
}

function snapshot(game: Session, stage: ReturnType<Session['stage']>) {
  const {
    total,
    hits,
    atBats,
    perfect,
    atBat,
    displayCount,
    current,
    timing,
    grades,
    perfectPerfect,
    swingType,
    result,
    best,
    flight,
    paused,
    release,
  } = game
  const metrics = flight && {
    speed: flight.speed,
    angle: flight.angle,
    carry: flight.carry,
    location: flight.location,
    side: flight.side,
    force: !!flight.play?.out && !!flight.play.relay,
  }
  // Do not give the result away while the ball is still in play.
  const pending = stage === 'pitch' || stage === 'flight' ? flight?.play : undefined
  return {
    stage,
    previous: game.previous,
    timingWindow: game.difficulty.window,
    release,
    total,
    hits: hits - (pending && !pending.out ? 1 : 0),
    atBats: atBats - (pending ? 1 : 0),
    perfect,
    atBat,
    displayCount,
    current,
    timing,
    grades,
    perfectPerfect,
    swingType,
    result: pending && flight ? flight.kind : result,
    best,
    metrics,
    paused,
    history: game.history
      .slice(0, pending ? -1 : undefined)
      .slice(-10)
      .reverse(),
  }
}
export function average({ hits, atBats }: { hits: number; atBats: number }) {
  return atBats ? (hits / atBats).toFixed(3).replace(/^0/, '') : '-'
}
export type Score = ReturnType<typeof snapshot>
export const useGameUI = create<{
  match?: MatchScore
  score: Score | null
  touch: boolean
  options: Options
  save: (o: Options) => void
  sound: boolean
  toggleSound: () => void
}>((set, get) => ({
  score: null,
  touch: navigator.maxTouchPoints > 0,
  options: readOptions(),
  sound: readSound(),
  toggleSound() {
    const sound = !get().sound
    set({ sound })
    try {
      localStorage.setItem(soundKey, sound ? 'on' : 'off')
    } catch {
      /* Session only. */
    }
  },
  save(options) {
    set({ options })
    try {
      localStorage.setItem(key, JSON.stringify(options))
    } catch {
      /* Session only. */
    }
  },
}))

// Keep positions, raw inputs, and the flight sample buffer outside React.
export function publish(game: Session, now: number, match?: MatchScore) {
  const old = useGameUI.getState().score
  const stage = game.stage(now)
  if (
    old &&
    stage === old.stage &&
    game.release === old.release &&
    game.total === old.total &&
    match === useGameUI.getState().match
  )
    return
  useGameUI.setState({ score: snapshot(game, stage), match })
}
