import { idealShift, type SwingType } from './judge'
import type { Session, Aim } from './session'

export type PlannedSwing = { at: number; aim: Aim; type: SwingType }

export function planCpuSwing(
  game: Session,
  level: number,
  strikes: number,
  lineup: number,
  repeated: number,
  random: () => number,
): PlannedSwing | undefined {
  const p = game.current!
  const jitter = () => random() + random() - 1

  const edge = Math.max(Math.abs(p.tx), Math.abs(p.ty) / 1.3)

  const chance = edge <= 1 ? 0.75 + 0.1 * strikes - 0.09 * edge : 0.28 + 0.07 * strikes - 0.055 * level
  if (random() < chance) {
    const error = (1.23 - 0.11 * level - 0.105 * repeated) * (0.82 + 0.4 * edge)
    const delay = idealShift(p.tx * game.mirror) + Math.round(jitter() * 96 * error)
    return {
      at: game.release + p.duration - 90 + delay,
      aim: { x: p.tx + jitter() * 0.86 * error, y: p.ty + jitter() * 0.77 * error },
      type: lineup === 4 && strikes < 2 ? 'power' : 'normal',
    }
  }
}
