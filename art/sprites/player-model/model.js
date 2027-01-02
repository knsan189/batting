// A small 3D player that is photographed to draw the sprite sheets. poses.js describes the sheets.
// World axes match the game: x right, y up, the pitcher at -z. One unit is 100 sprite pixels.
// A yaw of 0 turns the chest towards +x. The player's right hand is then on the +z side.
import * as T from 'three'

const V = (x, y, z) => new T.Vector3(x, y, z)
const colors = {
  red: 0xdc2434,
  white: 0xf6efee,
  navy: 0x2a3358,
  skin: 0xffb98c,
  hair: 0x4a2a26,
  wood: 0xf0a23c,
  grip: 0x2b2a3a,
  sole: 0xe9e4ee,
  ink: 0x120b14,
  shine: 0xffc2c6,
  eye: 0x3a1d18,
  blue: 0x3b4cc8,
  deep: 0x232c78,
  night: 0x1c2458,
  sky: 0xb9b8ff,
  blush: 0xff9a80,
}
// The fielding team wears the same kit in other colours.
const kits = {
  batter: {},
  fielder: { red: 'blue', navy: 'deep', eye: 'night', shine: 'sky' },
}
let kit = kits.batter
const steps = (...tones) => {
  const ramp = new T.DataTexture(new Uint8Array(tones), 4, 1, T.RedFormat)
  ramp.minFilter = ramp.magFilter = T.NearestFilter
  ramp.needsUpdate = true
  return ramp
}
const cloth = steps(88, 176, 176, 255)
// Softer shadows on the face.
const soft = steps(140, 214, 214, 255)
const materials = {}
const dyed = (name) => colors[kit[name] ?? name]
const paint = (name) =>
  (materials[dyed(name)] ??= new T.MeshToonMaterial({
    color: dyed(name),
    gradientMap: name === 'skin' ? soft : cloth,
  }))
const flat = (name) =>
  (materials['flat' + dyed(name)] ??= new T.MeshBasicMaterial({ color: dyed(name) }))
// White lettering. `reversed` keeps it readable on a mirrored player.
function letter(text, reversed) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff'
  c.font = '900 124px Arial'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  if (reversed) c.setTransform(-1, 0, 0, 1, 128, 0)
  c.fillText(text, 64, 70)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return new T.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.5 })
}
// Body part and depth of every pixel. make.mjs draws a line where one part covers another.
const tag = (part) =>
  new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `varying float depth; void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      depth = (-p.z - 15.0) / 10.0;
      gl_Position = projectionMatrix * p;
    }`,
    fragmentShader: `varying float depth; void main() {
      gl_FragColor = vec4(${(part / 40).toFixed(3)}, floor(depth * 255.0) / 255.0, fract(depth * 255.0), 1.0);
    }`,
  })
// Inverted hull. Pushing it back hides the lines between overlapping parts of one limb.
const outline = (width, back) =>
  new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: `void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      p.xyz += normalize(normalMatrix * normal) * ${width.toFixed(3)};
      p.z -= ${back.toFixed(3)};
      gl_Position = projectionMatrix * p;
    }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(0.006, 0.003, 0.007, 1.0); }',
  })
const ink = outline(0.085, 0.1)
const sphere = new T.SphereGeometry(1, 40, 28)

function builder(group) {
  let part = 0
  function begin(next) {
    part = next
  }
  function add(geometry, material, parent = group, line = true) {
    const mesh = new T.Mesh(geometry, material)
    mesh.userData.part = part
    if (line) {
      const hull = new T.Mesh(geometry, ink)
      hull.userData.hull = true
      mesh.add(hull)
    }
    parent.add(mesh)
    return mesh
  }
  function ball(at, size, color, parent, line) {
    const mesh = add(sphere, paint(color), parent, line)
    mesh.position.copy(at)
    mesh.scale.set(...(Array.isArray(size) ? size : [size, size, size]))
    return mesh
  }
  // A tapered limb with round ends.
  function limb(a, b, ra, rb, color, parent, line) {
    const length = a.distanceTo(b)
    const points = []
    for (let i = 0; i <= 10; i++) {
      const t = -Math.PI / 2 + (i / 10) * (Math.PI / 2)
      points.push(new T.Vector2(Math.cos(t) * ra, Math.sin(t) * ra))
    }
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * (Math.PI / 2)
      points.push(new T.Vector2(Math.max(0, Math.cos(t) * rb), length + Math.sin(t) * rb))
    }
    points[0].x = 0
    const mesh = add(new T.LatheGeometry(points, 24), paint(color), parent, line)
    mesh.position.copy(a)
    mesh.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())
    return mesh
  }
  return { begin, add, ball, limb }
}

// Middle joint of a two-part limb that bends towards `pole`.
function joint(a, b, upper, lower, pole) {
  const line = b.clone().sub(a)
  const d = Math.min(line.length(), (upper + lower) * 0.995)
  line.normalize()
  const along = (upper ** 2 - lower ** 2 + d ** 2) / (2 * d)
  const out = pole.clone().addScaledVector(line, -pole.dot(line)).normalize()
  return a
    .clone()
    .addScaledVector(line, along)
    .addScaledVector(out, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)))
}

export function build(pose, view) {
  const fielder = view.kit === 'fielder'
  kit = kits[view.kit]
  const root = new T.Group()
  const { begin, add, ball, limb } = builder(root)
  const turned = (yaw) => (x, y, z) => V(x, y, z).applyAxisAngle(V(0, 1, 0), yaw)
  const hip = V(...pose.hip)
  const fromHip = turned(pose.hipYaw)
  const fromChest = turned(pose.yaw)

  // Legs, from the hips down to the shoes.
  for (const [side, [x, y, z, yaw, lift]] of [
    [1, pose.back],
    [-1, pose.front],
  ]) {
    begin(side > 0 ? 1 : 2)
    const ankle = V(x, y, z)
    const top = hip.clone().add(fromHip(0, -0.06, 0.24 * side))
    const toes = turned(yaw)
    const thigh = Math.max(0.62, top.distanceTo(ankle) * 0.503)
    const knee = joint(top, ankle, thigh, thigh, toes(1, 0.15, 0.35 * side))
    limb(top, knee, 0.34, 0.28, 'white')
    const calf = knee.clone().lerp(ankle, 0.22)
    limb(knee, calf, 0.27, 0.235, 'white')
    limb(calf, ankle, 0.205, 0.18, 'navy')
    const axis = ankle.clone().sub(knee).normalize()
    const stripe = add(new T.CylinderGeometry(0.212, 0.212, 0.08, 24), paint('white'), root, false)
    stripe.position.copy(calf.clone().lerp(ankle, 0.5))
    stripe.quaternion.setFromUnitVectors(V(0, 1, 0), axis)
    // Red piping down the outside of the leg.
    const outside = (a, b) => {
      const line = b.clone().sub(a).normalize()
      const out = fromHip(0, 0, side)
      return out.addScaledVector(line, -out.dot(line)).normalize()
    }
    const seam = (a, b, ra, rb) => {
      const out = outside(a, b)
      const from = a.clone().addScaledVector(out, ra)
      limb(from, b.clone().addScaledVector(out, rb), 0.045, 0.045, 'red', root, false)
    }
    seam(top, knee, 0.31, 0.255)
    seam(knee, calf, 0.255, 0.215)
    const shoe = new T.Group()
    shoe.position.copy(ankle)
    shoe.rotation.set(0, yaw, -lift, 'YXZ')
    root.add(shoe)
    ball(V(0.14, -0.13, 0), [0.4, 0.17, 0.235], 'red', shoe)
    ball(V(0.0, -0.02, 0), [0.22, 0.2, 0.19], 'red', shoe)
    const sole = add(sphere, paint('sole'), shoe)
    sole.position.set(0.14, -0.235, 0)
    sole.scale.set(0.42, 0.115, 0.25)
  }

  // Torso.
  begin(3)
  ball(hip.clone().add(V(0, 0.02, 0)), [0.37, 0.29, 0.42], 'white').rotation.y = pose.hipYaw
  // Lean forwards and sideways, towards the right hand.
  const roll = pose.roll ?? 0
  const leaning = fromChest(pose.lean, 0, roll)
  const chest = hip
    .clone()
    .add(V(0, 0.66, 0))
    .add(leaning)
  const torso = new T.Group()
  torso.position.copy(hip)
  torso.rotation.set(roll, pose.yaw, -pose.lean, 'YXZ')
  root.add(torso)
  const shape = [
    [0, 0.1],
    [0.36, 0.12],
    [0.37, 0.3],
    [0.42, 0.55],
    [0.43, 0.74],
    [0.36, 0.92],
    [0.2, 1.02],
    [0, 1.04],
  ].map(([x, y]) => new T.Vector2(x, y))
  const shirt = new T.LatheGeometry(
    new T.SplineCurve(shape).getPoints(30).map((p) => p.set(Math.max(0, p.x), p.y)),
    32,
  )
  add(shirt, paint('red'), torso).scale.set(0.9, 1, 1.12)
  const belt = add(new T.CylinderGeometry(0.385, 0.385, 0.11, 32), paint('navy'), torso, false)
  belt.position.y = 0.15
  belt.scale.set(0.95, 1, 1.12)
  const buckle = add(new T.BoxGeometry(0.05, 0.1, 0.16), paint('sole'), torso, false)
  buckle.position.set(0.37, 0.15, 0)
  // Batters have buttons but no number, because left-handers reuse the mirrored sheet.
  const number = (text, side) => {
    const patch = new T.CylinderGeometry(0.425, 0.4, 0.44, 20, 1, true, -0.5, 1)
    const mesh = new T.Mesh(patch, letter(text, view.mirrored))
    mesh.position.y = 0.56
    mesh.rotation.y = (side * Math.PI) / 2
    mesh.scale.set(1.12, 1, 0.94)
    torso.add(mesh)
  }
  if (fielder) number('8', 1)
  else for (const y of [0.34, 0.5, 0.66]) ball(V(0.4, y, 0), 0.035, 'white', torso, false)
  if (view.number) number(view.number, -1)

  // Arms. A bat is held with both hands, the right one on top.
  const grip = pose.bat && V(...pose.hands)
  const along = pose.bat && V(...pose.bat).normalize()
  const fingers = pose.glove && V(...(pose.fingers ?? [0, 1, 0])).normalize()
  for (const side of [1, -1]) {
    begin(side > 0 ? 4 : 5)
    torso.updateMatrixWorld()
    const shoulder = torso.localToWorld(V(0.02, 0.84, 0.44 * side))
    const hand = pose.bat
      ? grip.clone().addScaledVector(along, 0.13 * side)
      : side < 0 && pose.glove
        ? V(...pose.glove).addScaledVector(fingers, -0.45)
        : V(...(side > 0 ? pose.right : pose.left))
    const reach = shoulder.distanceTo(hand)
    const upper = Math.max(0.44, reach * 0.505)
    const elbow = joint(shoulder, hand, upper, upper, fromChest(0.25, -0.8, 0.55 * side))
    const sleeve = shoulder.clone().lerp(elbow, 0.72)
    limb(shoulder, sleeve, 0.235, 0.225, 'red')
    const cuff = add(new T.CylinderGeometry(0.235, 0.235, 0.06, 24), paint('white'), root, false)
    cuff.position.copy(shoulder.clone().lerp(elbow, 0.8))
    cuff.quaternion.setFromUnitVectors(V(0, 1, 0), elbow.clone().sub(shoulder).normalize())
    limb(sleeve, elbow, 0.165, 0.16, 'skin')
    limb(elbow, hand, 0.16, 0.14, 'skin')
    begin(side > 0 ? 6 : 7)
    if (!fielder) {
      ball(hand, 0.2, 'white')
      const wrist = hand.clone().lerp(elbow, 0.3)
      limb(wrist, hand, 0.17, 0.18, 'white')
    } else if (side > 0) {
      ball(hand, 0.2, 'skin')
      const reached = hand.clone().sub(elbow).normalize()
      begin(13)
      if (pose.ball)
        ball(
          hand
            .clone()
            .addScaledVector(reached, 0.2)
            .add(V(0, 0.06, 0.06)),
          0.13,
          'white',
        )
    }
  }
  if (pose.glove) addGlove(V(...pose.glove), fingers)
  // A mitt seen from either side: four fingers, a thumb and a pale wrist strap.
  function addGlove(at, up) {
    const mitt = new T.Group()
    const out = V(...(pose.palm ?? [0, 0, 1]))
    out.addScaledVector(up, -out.dot(up)).normalize()
    mitt.matrixAutoUpdate = false
    mitt.matrix.makeBasis(up.clone().cross(out), up, out).setPosition(at)
    root.add(mitt)
    begin(14)
    ball(V(0, -0.1, 0), [0.42, 0.42, 0.2], 'red', mitt)
    for (const [i, x] of [0.3, 0.1, -0.1].entries()) {
      begin(15 + i)
      const tip = V(x * 1.05, 0.28 - Math.abs(x - 0.05) * 0.22, 0.06)
      limb(V(x * 0.95, 0.02, 0.05), tip, 0.15, 0.145, 'red', mitt)
    }
    // Thumb and webbing.
    begin(18)
    limb(V(-0.3, -0.16, 0.06), V(-0.36, 0.2, 0.06), 0.15, 0.13, 'red', mitt)
    begin(19)
    ball(V(0.0, -0.1, 0.19), [0.15, 0.13, 0.05], 'navy', mitt, false)
    begin(20)
    limb(V(-0.17, -0.46, 0.03), V(0.17, -0.46, 0.03), 0.075, 0.075, 'sole', mitt)
  }

  // Bat.
  if (pose.bat) addBat()
  function addBat() {
    begin(8)
    const outlineOf = [
      [0, -0.3],
      [0.085, -0.3],
      [0.09, -0.25],
      [0.06, -0.2],
      [0.06, 0.4],
      [0.085, 0.65],
      [0.135, 0.98],
      [0.155, 1.3],
      [0.155, 1.52],
      [0.13, 1.6],
      [0.07, 1.64],
      [0, 1.65],
    ].map(([x, y]) => new T.Vector2(x, y))
    const bat = add(new T.LatheGeometry(outlineOf, 24), paint('wood'))
    const tape = add(new T.CylinderGeometry(0.078, 0.072, 0.62, 20), paint('grip'), bat, false)
    tape.position.y = 0.14
    bat.position.copy(grip)
    bat.quaternion.setFromUnitVectors(V(0, 1, 0), along)
  }

  // Head.
  begin(9)
  const head = new T.Group()
  head.position
    .copy(chest)
    .add(V(0, 1.06, 0))
    .add(leaning)
  head.rotation.set(0, pose.look, pose.nod ?? view.nod ?? 0, 'YXZ')
  root.add(head)
  limb(chest.clone().add(V(0, 0.2, 0)), head.position.clone().add(V(0, -0.5, 0)), 0.2, 0.2, 'skin')
  ball(V(0.03, -0.16, 0), [0.77, 0.66, 0.76], 'skin', head)
  ball(V(-0.16, -0.17, 0), [0.66, 0.56, 0.74], 'hair', head)
  begin(10)
  // A cap sits higher than a helmet and has a longer brim.
  const shell = new T.SphereGeometry(1, 48, 28, 0, Math.PI * 2, 0, Math.PI * (fielder ? 0.51 : 0.56))
  const helmet = add(shell, paint('red'), head)
  helmet.position.y = 0.13
  helmet.rotation.z = 0.2
  helmet.scale.set(...(fielder ? [0.87, 0.77, 0.85] : [0.93, 0.88, 0.92]))
  const inside = new T.Mesh(shell, new T.MeshBasicMaterial({ color: 0x2a0f1c, side: T.BackSide }))
  helmet.add(inside)
  if (fielder) {
    const front = new T.SphereGeometry(1.015, 20, 12, Math.PI - 0.34, 0.68, 0.7, 0.66)
    helmet.add(new T.Mesh(front, letter('P', view.mirrored)))
    ball(V(0, 1, 0), [0.08, 0.06, 0.08], 'red', helmet)
  }
  begin(11)
  const brim = add(sphere, paint('red'), head)
  brim.position.set(0.55, fielder ? 0.33 : 0.23, 0)
  brim.rotation.z = fielder ? -0.3 : -0.09
  brim.scale.set(fielder ? 0.74 : 0.62, fielder ? 0.07 : 0.085, fielder ? 0.74 : 0.78)
  for (const side of [-1, 1]) {
    begin(12)
    if (fielder) {
      ball(V(-0.02, -0.2, 0.8 * side), [0.13, 0.17, 0.1], 'skin', head)
      // Sideburns.
      ball(V(0.12, -0.02, 0.72 * side), [0.1, 0.16, 0.07], 'hair', head, false)
    } else {
      const flap = ball(V(0.1, -0.24, 0.76 * side), [0.31, 0.4, 0.15], 'red', head)
      flap.rotation.x = -0.1 * side
      ball(V(0.1, -0.26, 0.88 * side), [0.16, 0.2, 0.07], 'navy', head)
    }
    // Eyes and brows follow the curve of the face.
    const face = (y, z, size, name, depth) => {
      const px = 0.03 + 0.76 * Math.sqrt(Math.max(0, 1 - ((y + 0.16) / 0.66) ** 2 - (z / 0.76) ** 2))
      const mark = new T.Mesh(sphere, flat(name))
      mark.position.set(px + depth, y, z)
      mark.scale.set(0.03, ...size)
      mark.rotation.y = -Math.atan2(z, px)
      head.add(mark)
      return mark
    }
    face(-0.19, 0.3 * side, [0.19, 0.155], 'white', 0.0)
    face(-0.2, 0.275 * side, [0.165, 0.1], 'eye', 0.02)
    face(-0.13, 0.305 * side, [0.055, 0.04], 'white', 0.05)
    const brow = face(fielder ? -0.03 : -0.01, 0.29 * side, [0.055, 0.22], 'hair', 0.04)
    brow.rotation.x = -0.35 * side
    if (fielder) face(-0.42, 0.44 * side, [0.05, 0.09], 'blush', 0)
  }
  const mouth = new T.Mesh(sphere, flat('hair'))
  mouth.position.set(0.66, -0.5, 0)
  mouth.scale.set(0.03, 0.022, 0.09)
  head.add(mouth)
  // Highlights painted on the side of the helmet that faces the camera.
  root.updateMatrixWorld(true)
  const spots = fielder
    ? [[-0.62, 0.55, 0.1]]
    : [
        [-0.42, 0.62, 0.13],
        [0.3, 0.7, 0.09],
      ]
  for (const [right, up, size] of spots) {
    const toward = view.direction
      .clone()
      .multiplyScalar(0.62)
      .addScaledVector(view.right, view.mirrored ? -right : right)
    toward.y += up
    toward.normalize()
    const spot = new T.Mesh(sphere, flat('shine'))
    spot.position
      .copy(head.position)
      .add(V(0, 0.13, 0))
      .add(toward.clone().multiply(fielder ? V(0.87, 0.78, 0.86) : V(0.92, 0.88, 0.92)))
    spot.scale.set(size * 1.25, size, 0.03)
    spot.lookAt(spot.position.clone().add(toward))
    root.add(spot)
  }
  // Left-handers are mirrored in front of the camera, so the light stays where it was.
  if (view.mirrored) root.scale.x = -1
  return root
}

// `angle` is measured from the line behind the plate. `anchor` is the pixel of the world origin.
function aim({ angle, tilt }) {
  const direction = V(Math.sin(angle) * Math.cos(tilt), Math.sin(tilt), Math.cos(angle) * Math.cos(tilt))
  return { direction, right: V(Math.cos(angle), 0, -Math.sin(angle)) }
}

// One 3 x 2 sheet, `cell` pixels per pose.
export function photograph(sheet, cell, parts = false) {
  const v = { ...sheet, ...aim(sheet) }
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true })
  renderer.setSize(cell * 3, cell * 2)
  renderer.setScissorTest(true)
  const camera = new T.OrthographicCamera()
  const unit = 1 / 100
  camera.left = -v.anchor[0] * unit
  camera.right = (512 - v.anchor[0]) * unit
  camera.top = v.anchor[1] * unit
  camera.bottom = (v.anchor[1] - 512) * unit
  camera.near = 0.1
  camera.far = 40
  camera.updateProjectionMatrix()
  camera.position.copy(v.direction).multiplyScalar(20)
  camera.lookAt(0, 0, 0)
  for (const [i, pose] of sheet.poses.entries()) {
    const scene = new T.Scene()
    scene.add(new T.AmbientLight(0xd8c8ff, 0.75))
    const light = new T.DirectionalLight(0xfff6ee, 2.75)
    light.position.copy(v.direction).multiplyScalar(0.8).addScaledVector(v.right, -0.95)
    light.position.y += 1.1
    scene.add(light, build(pose, v))
    if (parts)
      scene.traverse((mesh) => {
        if (!mesh.isMesh) return
        if (mesh.userData.hull || mesh.userData.part === undefined) mesh.visible = false
        else mesh.material = tag(mesh.userData.part)
      })
    const x = (i % 3) * cell
    const y = i < 3 ? cell : 0
    renderer.setViewport(x, y, cell, cell)
    renderer.setScissor(x, y, cell, cell)
    renderer.render(scene, camera)
  }
  return renderer.domElement.toDataURL()
}
