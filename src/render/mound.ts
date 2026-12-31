// Metres from the back point of home plate. The mound centre is 18 inches
// closer to home than the front of the pitching rubber.
export const mound = { z: -17.9832, radius: 2.7432, top: 0.254, rubber: -18.4404 }

export function moundHeight(x: number, z: number) {
  const distance = Math.hypot(x, z - mound.z)
  if (distance >= mound.radius) return 0
  // The first six feet toward home drop an inch per foot, starting six
  // inches in front of the rubber. Blend the sides and rear into the grass.
  const front = Math.max(0, z - mound.rubber - 0.1524)
  const slope = mound.top - front / 12
  const edge = (mound.top * (mound.radius - distance)) / (mound.radius - 1.5)
  return Math.min(slope, edge)
}
