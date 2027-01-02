import { playTime } from '../game/flight'
import type { Session } from '../game/session'
import { ambience, cheer, crack, mitt, pass, whiteNoise, whoosh } from './synth'

// Plays the session's events. Reads the game state each frame and never changes it.
export function createSound() {
  let ctx: AudioContext | undefined
  let master: GainNode
  let noise: AudioBuffer
  let out: GainNode | undefined
  let swing = -Infinity,
    pitch = 0,
    passed = false,
    done = true,
    fielded = true

  // Browsers only allow audio after a user gesture, so call this from the start button.
  function start() {
    try {
      if (!ctx) {
        ctx = new AudioContext()
        master = ctx.createGain()
        master.gain.value = 0.8
        master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination)
        noise = whiteNoise(ctx)
      }
      out?.disconnect()
      out = ctx.createGain()
      out.gain.value = 0
      out.connect(master)
      ambience({ ctx, out, noise })
      void ctx.resume().catch(() => {})
    } catch {
      /* The game stays playable without an audio device. */
    }
  }
  function stop() {
    // Dropping the bus also cuts off cheers that are still fading.
    out?.disconnect()
    out = undefined
    void ctx?.suspend().catch(() => {})
  }

  function update(game: Session, now: number, enabled: boolean) {
    if (!ctx || !out || !game.playing) return
    out.gain.setTargetAtTime(enabled ? 1 : 0, ctx.currentTime, 0.02)
    const audio = { ctx, out, noise }
    const at = ctx.currentTime
    if (game.release !== pitch) {
      pitch = game.release
      swing = -Infinity
      done = false
      passed = false
      fielded = false
    }
    if (game.swingAt !== swing) {
      swing = game.swingAt
      whoosh(audio, at)
    }
    const { flight } = game
    const speed = game.current!.kmh
    if (!passed && now >= game.caughtAt - 165 && now < game.caughtAt && !done) {
      passed = true
      if (!flight || game.elapsedFlight(now) < 0) pass(audio, at, speed)
    }
    if (!fielded && flight?.play && game.elapsedFlight(now) >= playTime(flight)) {
      fielded = true
      if (flight.play.out) mitt(audio, at)
      else cheer(audio, at, flight.play.bases === 1 ? 0.4 : 0.7)
    }
    if (done) return
    if (flight) {
      if (game.elapsedFlight(now) < 0) return
      done = true
      crack(audio, at, Math.min(1, Math.max(0, (flight.speed - 12) / 36)), game.best, flight.location)
      if (flight.kind === '홈런') cheer(audio, at + 0.25, 1)
      else if (game.best) cheer(audio, at + 0.2, 0.25)
      else if (flight.kind === '파울' && flight.carry > 70) cheer(audio, at + 0.34, 0.14)
    } else if (now >= game.caughtAt) {
      done = true
      mitt(audio, at, speed)
    }
  }
  return { start, stop, update }
}
