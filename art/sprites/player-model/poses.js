// Every pose is described by its ankles, hips and hands. One unit is 100 sprite pixels.
// Yaw turns the chest from the plate (0) towards the pitcher (pi / 2). `back` and `front` are the
// ankles, with the yaw of the toes and the lift of the heel.
const swing = [
  {
    hip: [-0.05, 1.3, 0.05],
    hipYaw: 0,
    yaw: -0.12,
    lean: 0.14,
    back: [0, 0.34, 0.95, 0.05, 0],
    front: [0, 0.34, -0.9, 0.25, 0],
    hands: [0.02, 2.3, 1.12],
    bat: [-0.3, 0.9, 0.3],
  },
  {
    hip: [-0.05, 1.38, 0.3],
    hipYaw: -0.15,
    yaw: -0.3,
    lean: 0.1,
    back: [0, 0.34, 0.72, 0.05, 0],
    front: [0.42, 0.98, -0.42, 0.15, 0.3],
    hands: [-0.02, 2.4, 1.3],
    bat: [-0.16, 0.97, 0.16],
  },
  {
    hip: [-0.02, 1.2, 0.02],
    hipYaw: 0.25,
    yaw: -0.25,
    lean: 0.14,
    back: [0, 0.34, 0.86, 0.15, 0.1],
    front: [0.02, 0.34, -1.02, 0.5, 0],
    hands: [0, 2.22, 1.3],
    bat: [-0.42, 0.78, 0.45],
  },
  {
    hip: [0.04, 1.24, -0.16],
    hipYaw: 1.05,
    yaw: 0.8,
    lean: 0.06,
    back: [0.06, 0.44, 0.72, 1.05, 0.65],
    front: [0.02, 0.34, -1.02, 0.7, 0],
    hands: [1.0, 1.86, -0.2],
    bat: [0.96, -0.07, -0.16],
  },
  {
    hip: [0.04, 1.28, -0.22],
    hipYaw: 1.35,
    yaw: 1.35,
    lean: -0.04,
    back: [0.08, 0.5, 0.64, 1.35, 0.95],
    front: [0.02, 0.34, -1.02, 0.85, 0],
    hands: [0.72, 2.2, -1.05],
    bat: [0.35, 0.62, -0.62],
  },
  {
    hip: [0.02, 1.32, -0.28],
    hipYaw: 1.5,
    yaw: 1.95,
    lean: -0.1,
    back: [0.06, 0.54, 0.56, 1.5, 1.05],
    front: [0.02, 0.34, -1.02, 0.95, 0],
    hands: [-0.72, 2.3, -0.62],
    bat: [-0.62, 0.16, 0.75],
  },
]

const watching = (looks) => swing.map((pose, i) => ({ ...pose, look: looks[i] }))

// Players who face the camera. Here the yaw is 0 when facing it and positive towards screen right, and
// ankles are [x, height, towards the camera, turn of the toes, lift of the heel].
const tilt = 0.05
const facing = ({ turn = 0, hipTurn = turn, look = turn * 0.35, rightFoot, leftFoot, ...pose }) => {
  const toYaw = (angle) => angle - Math.PI / 2
  const foot = ([x, y, z, toes, lift = 0]) => [x, y, z, toYaw(toes), lift]
  return {
    lean: 0.06,
    hipYaw: toYaw(hipTurn),
    yaw: toYaw(turn),
    look: toYaw(look),
    back: foot(rightFoot),
    front: foot(leftFoot),
    ...pose,
  }
}
// A point that lands on this pixel offset from the feet, at depth z. The game places the ball there.
const at = (x, y, z) => [x / 100, (y / 100 + z * Math.sin(tilt)) / Math.cos(tilt), z]

const set = facing({
  hip: [0, 1.34, 0],
  rightFoot: [-0.48, 0.34, 0, -0.35],
  leftFoot: [0.48, 0.34, 0, 0.35],
  glove: at(1, 186, 0.72),
  right: [-0.26, 1.72, 0.5],
})
const armed = facing({
  hip: [-0.02, 1.2, 0.1],
  turn: -0.55,
  rightFoot: [-0.68, 0.36, -0.4, -1, 0.15],
  leftFoot: [0.62, 0.34, 0.75, 0.05],
  right: [-1.2, 2.5, -0.25],
  ball: true,
  glove: [0.95, 1.95, 0.75],
})
const release = facing({
  hip: [0.08, 1.2, 0.3],
  turn: 0.3,
  lean: 0.2,
  rightFoot: [-0.72, 0.5, -0.7, -0.3, 0.8],
  leftFoot: [0.45, 0.34, 0.85, 0.05],
  right: at(-101, 286, 0.7),
  glove: [0.85, 1.75, 0.55],
})
const follow = facing({
  hip: [0.1, 1.3, 0.2],
  turn: 0.75,
  hipTurn: 0.4,
  lean: 0.42,
  rightFoot: [-1.0, 1.35, -0.8, 0.1, 1.2],
  leftFoot: [0.15, 0.34, 0.6, 0.05],
  right: [0.3, 1.0, 1.1],
  glove: [1.0, 1.55, 0.2],
})
const ready = facing({
  hip: [0, 1.08, -0.05],
  lean: 0.26,
  rightFoot: [-0.72, 0.34, 0, -0.4],
  leftFoot: [0.72, 0.34, 0, 0.4],
  right: [-0.48, 0.98, 0.72],
  glove: at(3, 95, 0.85),
})
const pitching = [
  set,
  facing({
    hip: [0.05, 1.42, 0],
    turn: -1.05,
    look: -0.2,
    rightFoot: [0.15, 0.34, 0, -1.2],
    leftFoot: [-0.38, 1.12, 0.5, -0.9, 0.15],
    glove: [-0.55, 2.0, 0.62],
    right: [-0.72, 1.85, 0.3],
  }),
  armed,
  release,
  follow,
  ready,
]
const motion = [
  facing({
    hip: [0.02, 1.36, 0],
    turn: -0.4,
    look: -0.1,
    rightFoot: [-0.25, 0.34, 0, -0.9],
    leftFoot: [0.35, 0.62, 0.3, -0.2, 0.35],
    glove: [-0.05, 2.02, 0.75],
    right: [-0.32, 1.88, 0.5],
  }),
  facing({
    hip: [0.08, 1.44, 0],
    turn: -1.2,
    look: -0.25,
    rightFoot: [0.15, 0.34, 0, -1.3],
    leftFoot: [-0.5, 1.28, 0.5, -1.0, 0.1],
    glove: [-0.98, 2.5, 0.5],
    right: [-1.0, 2.25, 0.2],
  }),
  facing({
    hip: [0.05, 1.26, 0.05],
    turn: -0.75,
    look: -0.1,
    rightFoot: [-0.6, 0.34, -0.3, -1.1],
    leftFoot: [0.72, 0.46, 0.6, 0.1, -0.35],
    right: [-1.22, 1.5, -0.3],
    ball: true,
    glove: [1.45, 2.1, 0.5],
  }),
  facing({
    hip: [0.04, 1.18, 0.2],
    turn: -0.25,
    look: 0,
    rightFoot: [-0.76, 0.4, -0.55, -0.8, 0.4],
    leftFoot: [0.66, 0.34, 0.85, 0.05],
    right: [-1.24, 2.72, -0.1],
    ball: true,
    glove: [1.4, 1.95, 0.5],
  }),
  facing({
    hip: [0.1, 1.24, 0.3],
    turn: 0.6,
    hipTurn: 0.35,
    lean: 0.34,
    rightFoot: [-0.85, 0.85, -0.8, 0, 1.0],
    leftFoot: [0.3, 0.34, 0.75, 0.05],
    right: [-0.15, 1.45, 1.15],
    glove: [1.0, 1.65, 0.35],
  }),
  facing({
    hip: [0, 1.16, 0],
    lean: 0.2,
    rightFoot: [-0.72, 0.34, 0, -0.35],
    leftFoot: [0.72, 0.34, 0, 0.35],
    right: [-0.85, 1.12, 0.5],
    glove: [0.92, 1.1, 0.6],
  }),
]
// Arm slots other than overhand: cocked, released and following through.
const slots = [
  facing({
    hip: [0, 1.16, 0.1],
    turn: -0.5,
    look: 0,
    roll: 0.06,
    rightFoot: [-0.85, 0.36, -0.3, -1, 0.15],
    leftFoot: [0.8, 0.34, 0.6, 0.1],
    right: [-1.35, 1.55, -0.35],
    ball: true,
    glove: [0.95, 1.75, 0.7],
  }),
  facing({
    hip: [0.05, 1.12, 0.25],
    turn: 0.15,
    roll: 0.12,
    lean: 0.16,
    rightFoot: [-0.95, 0.46, -0.5, -0.5, 0.6],
    leftFoot: [0.75, 0.34, 0.7, 0.1],
    right: at(-193, 208, 0.35),
    glove: [0.9, 1.6, 0.6],
  }),
  facing({
    hip: [0.05, 1.3, 0.2],
    turn: 0.9,
    hipTurn: 0.45,
    look: 0.15,
    lean: 0.22,
    rightFoot: [-0.85, 1.0, -0.7, 0.1, 1.1],
    leftFoot: [0.2, 0.34, 0.5, 0.05],
    right: [1.05, 1.9, 0.95],
    glove: [0.95, 1.3, 0.1],
  }),
  facing({
    hip: [0.05, 0.98, 0.1],
    turn: -0.45,
    look: 0,
    roll: 0.14,
    lean: 0.26,
    rightFoot: [-1.05, 0.36, -0.3, -1, 0.15],
    leftFoot: [0.85, 0.34, 0.65, 0.1],
    right: [-1.25, 2.15, -0.5],
    ball: true,
    glove: [0.95, 1.4, 0.75],
  }),
  facing({
    hip: [0.1, 0.96, 0.25],
    turn: 0.15,
    roll: 0.36,
    lean: 0.24,
    rightFoot: [-0.85, 0.48, -0.6, -0.5, 0.7],
    leftFoot: [1.0, 0.34, 0.65, 0.15],
    right: at(-203, 47, 0.5),
    glove: [0.95, 1.55, 0.6],
  }),
  facing({
    hip: [0.05, 1.2, 0.2],
    turn: 0.85,
    hipTurn: 0.3,
    look: 0.15,
    lean: 0.26,
    rightFoot: [-1.15, 1.25, -0.8, 0.2, 1.3],
    leftFoot: [0.15, 0.34, 0.5, 0.05],
    right: [1.25, 2.45, 0.7],
    glove: [1.0, 1.4, 0.3],
  }),
]
const fielding = [
  // Running towards the camera: left foot down, passing, right foot down.
  facing({
    hip: [0, 1.36, 0],
    lean: 0.16,
    rightFoot: [-0.22, 0.95, -0.7, 0, 1.2],
    leftFoot: [0.2, 0.38, 0.6, 0, -0.4],
    right: [-0.66, 1.75, 0.75],
    glove: [0.95, 1.55, 0.1],
  }),
  facing({
    hip: [0, 1.42, 0],
    lean: 0.14,
    rightFoot: [-0.24, 0.34, 0, 0],
    leftFoot: [0.24, 0.8, -0.1, 0, 0.7],
    right: [-0.78, 1.55, 0.45],
    glove: [0.72, 1.7, 0.55],
  }),
  facing({
    hip: [0, 1.36, 0],
    lean: 0.16,
    rightFoot: [-0.2, 0.38, 0.6, 0, -0.4],
    leftFoot: [0.22, 0.95, -0.7, 0, 1.2],
    right: [-0.85, 1.6, 0],
    glove: [0.55, 1.9, 0.8],
  }),
  // Under a fly ball: waiting, catching it overhead and leaping for it.
  facing({
    hip: [0, 1.28, 0],
    nod: 0.3,
    rightFoot: [-0.6, 0.34, 0, -0.35],
    leftFoot: [0.6, 0.34, 0, 0.35],
    right: [-0.5, 1.75, 0.6],
    glove: [0.5, 1.85, 0.72],
  }),
  facing({
    hip: [-0.08, 1.28, 0],
    nod: 0.32,
    look: 0.3,
    rightFoot: [-0.62, 0.34, 0, -0.35],
    leftFoot: [0.54, 0.34, 0, 0.35],
    right: [-0.62, 1.65, 0.6],
    glove: at(111, 278, 0.5),
  }),
  facing({
    hip: [-0.02, 1.52, 0],
    nod: 0.36,
    look: 0.3,
    roll: -0.1,
    rightFoot: [-0.3, 0.52, -0.1, -0.2, 1.0],
    leftFoot: [0.16, 0.42, 0.05, 0.1, 1.0],
    right: [-0.95, 1.75, 0.3],
    glove: at(96, 362, 0.7),
  }),
]
// Running across the screen. `side` is 1 to the right and -1 to the left.
const across = (side) => {
  const near = side > 0 ? 'rightFoot' : 'leftFoot'
  const far = side > 0 ? 'leftFoot' : 'rightFoot'
  const turn = 1.2 * side
  const arms = (right, glove) => ({
    right: [right[0] * side, right[1], 0.45 * side],
    glove: [glove[0] * side, glove[1], -0.3 * side + 0.15],
    palm: [0.3 * side, 0, 1],
  })
  const body = { hip: [0, 1.38, 0], turn, look: 0.85 * side, lean: 0.2 }
  const forward = [0.78 * side, 0.52]
  const behind = [-0.85 * side, 0.98]
  return [
    facing({
      ...body,
      [near]: [...forward, 0.2, turn, -0.55],
      [far]: [...behind, -0.2, turn, 1.25],
      ...arms(side > 0 ? [-0.8, 1.7] : [0.8, 1.75], side > 0 ? [0.95, 1.85] : [-0.8, 1.7]),
    }),
    facing({
      ...body,
      hip: [0, 1.42, 0],
      [near]: [-0.02 * side, 0.34, 0.2, turn],
      [far]: [0.2 * side, 0.85, -0.2, turn, 0.6],
      ...arms([0.1, 1.55], [0.62, 1.7]),
    }),
    facing({
      ...body,
      [near]: [...behind, 0.2, turn, 1.25],
      [far]: [...forward, -0.2, turn, -0.55],
      ...arms(side > 0 ? [0.85, 1.8] : [-0.7, 1.7], side > 0 ? [-0.85, 1.75] : [0.95, 1.85]),
    }),
  ]
}
// A base runner seen from behind: four steps, then leading off.
const away = Math.PI
const stride = (side, passing) => {
  const [a, b] = side > 0 ? ['rightFoot', 'leftFoot'] : ['leftFoot', 'rightFoot']
  const [pump, swingBack] = side > 0 ? ['left', 'right'] : ['right', 'left']
  const x = (foot) => (foot === 'rightFoot' ? 0.24 : -0.24)
  return facing({
    hip: [0, passing ? 1.42 : 1.36, 0],
    turn: away,
    look: away,
    lean: 0.16,
    [a]: passing ? [x(a), 0.34, 0, away] : [x(a), 0.38, -0.6, away, -0.3],
    [b]: passing ? [x(b), 0.85, 0.1, away, 0.8] : [x(b), 0.92, 0.75, away, 1.25],
    [pump]: [0.78 * (pump === 'right' ? 1 : -1), passing ? 1.6 : 1.85, passing ? -0.1 : -0.5],
    [swingBack]: [0.86 * (swingBack === 'right' ? 1 : -1), 1.55, passing ? 0.1 : 0.45],
  })
}
const lead = facing({
  hip: [0, 1.12, 0],
  turn: away,
  look: away - 0.35,
  lean: 0.24,
  rightFoot: [0.72, 0.34, 0, away - 0.4],
  leftFoot: [-0.72, 0.34, 0, away + 0.4],
  right: [0.85, 1.15, -0.35],
  left: [-0.85, 1.15, -0.35],
})

const fielder = { kit: 'fielder', angle: 0, tilt, nod: 0.07, anchor: [256, 474] }
const leftHanded = (sheet) => ({ ...sheet, mirrored: true })
export const sheets = {
  // Behind the plate, a little to the batter's front.
  batter: {
    kit: 'batter',
    angle: 0.6,
    tilt: 0.13,
    anchor: [212, 462],
    poses: watching([1.3, 1.3, 1.3, 0.75, 1.1, 1.4]),
  },
  // From the mound, a little to the batter's back.
  'batter-mound': {
    kit: 'batter',
    angle: Math.PI + 0.6,
    tilt: 0.06,
    nod: 0.04,
    anchor: [290, 462],
    poses: watching([1.85, 1.85, 1.8, 1.45, 1.7, 1.9]),
  },
  runner: {
    kit: 'batter',
    angle: 0,
    tilt,
    number: '7',
    anchor: [256, 470],
    poses: [stride(1, false), stride(1, true), stride(-1, false), stride(-1, true), lead, lead],
  },
  pitcher: { ...fielder, poses: pitching },
  'pitcher-motion': { ...fielder, poses: motion },
  'pitcher-slots': { ...fielder, poses: slots },
  'pitcher-left': leftHanded({ ...fielder, poses: pitching }),
  'pitcher-motion-left': leftHanded({ ...fielder, poses: motion }),
  'pitcher-slots-left': leftHanded({ ...fielder, poses: slots }),
  fielding: { ...fielder, poses: fielding },
  'fielder-run': { ...fielder, poses: [...across(1), ...across(-1)] },
}
