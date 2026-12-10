// Four maps: Dead City (overcast urban), Dustfall Compound (desert military),
// Westfield University (autumn campus), Hollowcreek Graveyard (foggy night).
// All geometry is procedural primitives dressed with canvas textures.
// Every map is built at 1.0× then scaled by MAP_SCALE in buildMap() so the
// playable worlds are ~35% larger while layouts/colliders stay consistent.
import * as THREE from 'three'
import * as TX from './textures.js'

export const MAPS = {
  city: {
    id: 'city', name: 'Dead City', sub: 'DOWNTOWN RUINS',
    desc: 'Overcast streets, blown-out towers and wrecks. Tight corners — watch the alleys.',
    difficulty: 2, time: 'Overcast · 15:40', accent: 'linear-gradient(135deg,#3d4650,#6b7680 55%,#20262c)',
    size: '120 × 120 m',
  },
  military: {
    id: 'military', name: 'Dustfall Compound', sub: 'MILITARY OUTPOST',
    desc: 'A desert base at golden hour. Open sight-lines, watchtowers and long-range lanes.',
    difficulty: 1, time: 'Golden hour · 18:05', accent: 'linear-gradient(135deg,#8a5f30,#c9974f 55%,#4a3319)',
    size: '130 × 130 m',
  },
  campus: {
    id: 'campus', name: 'Westfield University', sub: 'UNIVERSITY CAMPUS',
    desc: 'Autumn quad, clock tower and lecture halls. Open lawns funnel the horde — hold the fountain plaza.',
    difficulty: 2, time: 'Autumn afternoon · 16:20', accent: 'linear-gradient(135deg,#5d2f26,#b4662f 55%,#24301e)',
    size: '120 × 120 m',
  },
  graveyard: {
    id: 'graveyard', name: 'Hollowcreek', sub: 'GRAVEYARD',
    desc: 'Fog, dead trees and the old mausoleum. Visibility is poor — bring your flashlight (F).',
    difficulty: 3, time: 'Night · 23:47', accent: 'linear-gradient(135deg,#141a26,#2b3a4a 55%,#05070c)',
    size: '110 × 110 m',
  },
}

function mulberry(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6D2B79F5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function skyDome(top, bottom) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, bottom: { value: new THREE.Color(bottom) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y * 0.5 + 0.5, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.75)), 1.0); }',
  })
  const m = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 14), mat)
  m.userData.noShoot = true
  m.renderOrder = -10
  return m
}

class Builder {
  constructor(scene, def) {
    this.scene = scene
    this.def = def
    this.group = new THREE.Group()
    this.colliders = []
    this.spawnPoints = []
    this.extras = []
    this.rnd = mulberry(def.seed || 1)
    scene.add(this.group)
  }
  add(obj, x, y, z, ry = 0) {
    obj.position.set(x, y, z)
    if (ry) obj.rotation.y = ry
    this.group.add(obj)
    return obj
  }
  collider(cx, cz, w, d, top = 3, ry = 0) {
    const swap = Math.abs(Math.sin(ry)) > 0.7
    this.colliders.push({
      minX: cx - (swap ? d : w) / 2, maxX: cx + (swap ? d : w) / 2,
      minZ: cz - (swap ? w : d) / 2, maxZ: cz + (swap ? w : d) / 2,
      top,
    })
  }
  box(w, h, d, mat, x, y, z, ry = 0, { collide = false, top } = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.castShadow = true; m.receiveShadow = true
    this.add(m, x, y, z, ry)
    if (collide) this.collider(x, z, w, d, top ?? h, ry)
    return m
  }
  cyl(rt, rb, h, mat, x, y, z, ry = 0, seg = 12) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat)
    m.castShadow = true; m.receiveShadow = true
    this.add(m, x, y, z, ry)
    return m
  }
  groundPlane(w, d, mat, x = 0, y = 0, z = 0, ry = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat)
    m.rotation.x = -Math.PI / 2
    m.rotation.z = ry
    m.position.set(x, y, z)
    m.receiveShadow = true
    this.group.add(m)
    return m
  }
  finish() {
    const shootables = []
    this.group.traverse((o) => { if (o.isMesh && !o.userData.noShoot) shootables.push(o) })
    return {
      group: this.group,
      colliders: this.colliders,
      spawnPoints: this.spawnPoints.map((p) => new THREE.Vector3(p[0], 0, p[1])),
      shootables,
      update: (dt, t, playerPos) => { for (const f of this.extras) f(dt, t, playerPos) },
    }
  }
}

function clouds(b, y, count, color, opacity, w = 160) {
  const tex = TX.glowTexture(color, 'rgba(0,0,0,0)')
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, depthWrite: false, fog: false })
  const sprites = []
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(mat)
    const sc = 50 + b.rnd() * 70
    s.scale.set(sc, sc * 0.32, 1)
    s.position.set((b.rnd() - 0.5) * 560, y + b.rnd() * 24, (b.rnd() - 0.5) * 560)
    s.userData.noShoot = true
    b.group.add(s); sprites.push(s)
  }
  b.extras.push((dt) => { for (const s of sprites) { s.position.x += dt * 0.7; if (s.position.x > 300) s.position.x = -300 } })
}

// Triangular prism (gabled roof) centred at origin, base at y=0, ridge along X.
function prismRoof(w, d, h, mat) {
  const hw = w / 2, hd = d / 2
  const A = [-hw, 0, -hd], B = [hw, 0, -hd], C = [hw, 0, hd], D = [-hw, 0, hd]
  const E = [-hw, h, 0], F = [hw, h, 0]
  const tris = [
    A, E, B, B, E, F, // back slope
    D, C, F, D, F, E, // front slope
    A, D, E, // left gable
    B, F, C, // right gable
  ]
  const pos = []
  const uv = []
  for (const v of tris) { pos.push(...v); uv.push((v[0] + hw) / w, (v[2] + hd) / d) }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const m = new THREE.Mesh(geo, mat)
  m.castShadow = true; m.receiveShadow = true
  return m
}

// ---------------------------------------------------------------- CITY
function buildCity(scene) {
  const b = new Builder(scene, { seed: 1401 })
  const S = 88, BOUND = 43
  scene.fog = new THREE.Fog(0xa9b2b6, 34, 205)
  scene.background = new THREE.Color(0xa9b2b6)
  scene.add(skyDome(0x8797a8, 0xc2c7c4))

  const sun = new THREE.DirectionalLight(0xdfe4e8, 2.5)
  sun.position.set(-60, 85, 30)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -62; sun.shadow.camera.right = 62
  sun.shadow.camera.top = 62; sun.shadow.camera.bottom = -62
  sun.shadow.camera.far = 260
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03
  scene.add(sun)
  scene.add(new THREE.HemisphereLight(0xc3ced6, 0x555850, 1.2))
  clouds(b, 78, 9, 'rgba(210,216,222,1)', 0.20)

  const asphalt = new THREE.MeshStandardMaterial({ map: TX.asphaltTexture(16, 16), roughness: 0.96 })
  const outer = new THREE.MeshStandardMaterial({ map: TX.asphaltTexture(40, 40), roughness: 1, color: 0x8a8d90 })
  const outerG = b.groundPlane(600, 600, outer, 0, -0.05, 0); outerG.userData.noShoot = true
  b.groundPlane(S, S, asphalt)

  // roads (cross)
  const roadMatV = new THREE.MeshStandardMaterial({ map: TX.roadTexture(), roughness: 0.95 })
  const roadTexH = TX.roadTexture(); roadTexH.center.set(0.5, 0.5); roadTexH.rotation = Math.PI / 2
  const roadMatH = new THREE.MeshStandardMaterial({ map: roadTexH, roughness: 0.95 })
  b.groundPlane(11, S, roadMatV, 0, 0.02, 0)
  b.groundPlane(S, 11, roadMatH, 0, 0.03, 0)
  // sidewalks + curbs
  const conc = new THREE.MeshStandardMaterial({ map: TX.concreteTexture(6, 1, '#8d8d89', 21), roughness: 0.95 })
  for (const sx of [-7.2, 7.2]) b.box(2.6, 0.16, S, conc, sx, 0.08, 0)
  for (const sz of [-7.2, 7.2]) b.box(S, 0.16, 2.6, conc, 0, 0.08, sz)
  // crosswalks
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xbfc0bb, roughness: 0.9 })
  for (const cz of [-8.8, 8.8]) { // crosswalks over the N-S road
    for (let i = -4; i <= 4; i++) {
      const wbar = b.box(0.55, 0.03, 2.4, stripeMat, i * 1.15, 0.055, cz)
      wbar.castShadow = false
    }
  }
  for (const cx of [-8.8, 8.8]) { // crosswalks over the E-W road
    for (let i = -4; i <= 4; i++) {
      const wbar = b.box(2.4, 0.03, 0.55, stripeMat, cx, 0.055, i * 1.15)
      wbar.castShadow = false
    }
  }

  // Buildings
  const roofMat = new THREE.MeshStandardMaterial({ map: TX.concreteTexture(2, 2, '#55534f', 77), roughness: 1 })
  const facades = [
    new THREE.MeshStandardMaterial({ map: TX.facadeTexture(1, '#7a6a58'), roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ map: TX.facadeTexture(2, '#6a6258'), roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ map: TX.facadeTexture(3, '#83705c'), roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ map: TX.facadeTexture(4, '#5e5a54'), roughness: 0.92 }),
  ]
  const signData = [['HOTEL', 'ROOMS · VACANCY'], ['PHARMACY', ''],
    ['NOODLES', 'OPEN LATE'], ['LIQUOR', ''], ['PAWN', 'CASH FOR GOLD'],
    ['MOTEL', 'COLOR TV'], ['DELI', 'EST. 1962'], ['BAR', 'THE CINDER']]
  let signIdx = 0
  function building(x, z, w, d, h, ry = 0) {
    const f = facades[(b.rnd() * facades.length) | 0]
    const mats = [f, f, roofMat, roofMat, f, f]
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats)
    m.castShadow = true; m.receiveShadow = true
    b.add(m, x, h / 2, z, ry)
    b.collider(x, z, w, d, h, ry)
    // rooftop clutter
    if (b.rnd() > 0.45) {
      const tank = b.cyl(0.9, 0.9, 1.6, new THREE.MeshStandardMaterial({ color: 0x6a5a44, roughness: 0.9 }), x + (b.rnd() - 0.5) * w * 0.4, h + 0.8, z + (b.rnd() - 0.5) * d * 0.4)
      tank.rotation.y = ry
    }
    if (b.rnd() > 0.6) b.box(w * 0.22, 1.1, d * 0.22, roofMat, x + w * 0.2, h + 0.55, z - d * 0.18, ry)
    // ground-floor signs on the street-facing side (+Z local)
    if (b.rnd() > 0.35) {
      const [txt, sub] = signData[signIdx++ % signData.length]
      const sm = new THREE.MeshStandardMaterial({ map: TX.signTexture(txt, sub), roughness: 0.8 })
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.72, 7), Math.min(w * 0.72, 7) * 0.31), sm)
      sign.position.set(0, -h / 2 + 3.1, d / 2 + 0.06)
      m.add(sign)
    }
    // dark doorway
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.9 }))
    door.position.set(w * 0.22, -h / 2 + 1.3, d / 2 + 0.04)
    m.add(door)
    return m
  }
  // quadrant blocks (leaving roads + alleys clear)
  const blocks = [
    [-24, -24], [24, -24], [-24, 24], [24, 24],
  ]
  for (const [bx, bz] of blocks) {
    const n = 3 + ((b.rnd() * 2) | 0)
    for (let i = 0; i < n; i++) {
      const w = 10 + b.rnd() * 7, d = 10 + b.rnd() * 7, h = 9 + b.rnd() * 17
      const x = bx + (b.rnd() - 0.5) * 17, z = bz + (b.rnd() - 0.5) * 17
      building(x, z, w, d, h, (b.rnd() * 4 | 0) * Math.PI / 2)
    }
  }
  // perimeter silhouettes just outside the playable edge
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2
    const dist = 58 + b.rnd() * 26
    const w = 12 + b.rnd() * 14, h = 16 + b.rnd() * 30
    const f = facades[(b.rnd() * facades.length) | 0]
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), [f, f, roofMat, roofMat, f, f])
    m.position.set(Math.cos(a) * dist, h / 2, Math.sin(a) * dist)
    m.rotation.y = b.rnd() * Math.PI
    m.castShadow = false
    b.group.add(m)
  }

  // Props ---------------------------------------------------------------
  const woodMat = new THREE.MeshStandardMaterial({ map: TX.woodTexture(1, 1, 12), roughness: 0.9 })
  const crateGreen = new THREE.MeshStandardMaterial({ color: 0x4c5540, roughness: 0.85, metalness: 0.25 })
  const barrelMats = [0x5d6a72, 0x74583a, 0x5f4a3a, 0x4b5a48].map((c) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0.5 }))
  const concreteMat = new THREE.MeshStandardMaterial({ map: TX.concreteTexture(1, 1, '#8d8d88', 33), roughness: 0.95 })

  function crateStack(x, z, n = 2, ry = 0) {
    for (let i = 0; i < n; i++) {
      const s = 1.1
      b.box(s, s, s, i % 2 ? woodMat : crateGreen, x + (b.rnd() - 0.5) * 0.06, s / 2 + i * s, z, ry + (b.rnd() - 0.5) * 0.16, { collide: i === 0 })
      if (i > 0) { /* upper crates rest on collided base footprint */ }
    }
    if (n > 1) b.collider(x, z, 1.3, 1.3, n * 1.1, ry)
  }
  function barrels(x, z) {
    const n = 2 + (b.rnd() * 3 | 0)
    for (let i = 0; i < n; i++) {
      const bx2 = x + (b.rnd() - 0.5) * 1.4, bz2 = z + (b.rnd() - 0.5) * 1.4
      b.cyl(0.32, 0.32, 0.92, barrelMats[(b.rnd() * barrelMats.length) | 0], bx2, 0.46, bz2)
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 18), barrelMats[0])
      rim.rotation.x = Math.PI / 2; rim.position.set(bx2, 0.62, bz2); b.group.add(rim)
    }
    b.collider(x, z, 1.7, 1.7, 1.0)
  }
  function jersey(x, z, ry) {
    const g = new THREE.Group()
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.62, 0.62), concreteMat)
    base.position.y = 0.31; base.castShadow = true; base.receiveShadow = true
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.42, 0.3), concreteMat)
    top.position.y = 0.82; top.castShadow = true
    g.add(base, top)
    b.add(g, x, 0, z, ry)
    b.collider(x, z, 3.4, 0.7, 1.05, ry)
  }
  function car(x, z, ry, color) {
    const g = new THREE.Group()
    const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.65 })
    const glass = new THREE.MeshStandardMaterial({ color: 0x11161c, roughness: 0.15, metalness: 0.6 })
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.62, 1.82), paint)
    body.position.y = 0.58; body.castShadow = true; body.receiveShadow = true
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 1.66), glass)
    cabin.position.set(-0.25, 1.12, 0); cabin.castShadow = true
    g.add(body, cabin)
    const hoodSlope = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 1.7), paint)
    hoodSlope.position.set(1.75, 0.92, 0); hoodSlope.rotation.z = -0.18
    g.add(hoodSlope)
    const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16)
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95 })
    for (const [wx, wz] of [[1.45, 0.92], [1.45, -0.92], [-1.45, 0.92], [-1.45, -0.92]]) {
      const w = new THREE.Mesh(tireGeo, tireMat)
      w.rotation.x = Math.PI / 2
      w.position.set(wx, 0.34, wz)
      w.castShadow = true
      g.add(w)
    }
    // smashed windshield hint + open door on some
    if (b.rnd() > 0.5) {
      const doorM = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.52, 0.05), paint)
      doorM.position.set(0.55, 0.72, 1.15); doorM.rotation.y = -0.7; doorM.rotation.x = 0.12
      g.add(doorM)
    }
    b.add(g, x, 0, z, ry)
    b.collider(x, z, 4.5, 1.9, 1.5, ry)
  }
  function dumpster(x, z, ry) {
    const g = new THREE.Group()
    const mat = new THREE.MeshStandardMaterial({ color: 0x3e4f42, roughness: 0.75, metalness: 0.45 })
    const bin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.25, 1.2), mat)
    bin.position.y = 0.68; bin.castShadow = true; bin.receiveShadow = true
    const lid = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 1.15), mat)
    lid.position.set(0, 1.42, -0.1); lid.rotation.x = -0.35 > -0.2 ? -0.28 : -0.28
    lid.castShadow = true
    g.add(bin, lid)
    b.add(g, x, 0, z, ry)
    b.collider(x, z, 2.3, 1.25, 1.35, ry)
  }
  function lampPost(x, z, ry) {
    const g = new THREE.Group()
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a3f42, roughness: 0.6, metalness: 0.6 })
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 5.2, 8), poleMat)
    pole.position.y = 2.6; pole.castShadow = true
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.5), poleMat)
    arm.position.set(0, 5.15, 0.7)
    const headMat = new THREE.MeshStandardMaterial({ color: 0x23262a, emissive: 0xffc26e, emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.4 })
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.55), headMat)
    head.position.set(0, 5.1, 1.35)
    g.add(pole, arm, head)
    b.add(g, x, 0, z, ry)
    b.collider(x, z, 0.3, 0.3, 5)
    return headMat
  }
  const lampMats = []
  // plaza / street furniture placement, avoiding roads & centre junction somewhat
  const streetSpots = [[-6.4, -18], [6.4, -18], [-6.4, 18], [6.4, 18], [-18, -6.4], [18, -6.4], [-18, 6.4], [18, 6.4], [-8.8, -8.8], [8.8, 8.8]]
  for (const [x, z] of streetSpots) lampMats.push(lampPost(x, z, Math.atan2(-x, -z) + Math.PI / 2))
  b.extras.push((dt, t) => {
    // one faulty lamp flickers
    if (lampMats[0]) lampMats[0].emissiveIntensity = (Math.sin(t * 23) > 0.6 && Math.sin(t * 3.7) > 0) ? 0.05 : 0.5
  })

  car(-2.8, -16, 0.12, 0x6e2a24); car(3.2, 14, Math.PI / 2 + 0.08, 0x39506b)
  car(-16, 2.6, Math.PI / 2 - 0.15, 0x8a8578); car(17, -2.8, -0.05, 0x4c5a44)
  car(0.5, -30, 0.4, 0x74522c); car(-30, -1.5, Math.PI / 2 + 0.3, 0x59384e)
  dumpster(11, -12, 0.4); dumpster(-12.5, 11, -0.2); dumpster(20, 20, 1.2)
  crateStack(-9, -24, 3, 0.3); crateStack(24, 9.5, 2, 0.8); crateStack(-24, -9.8, 2)
  crateStack(9.5, 26, 3, -0.4); crateStack(-26, 14, 2, 0.5)
  barrels(10.5, -22); barrels(-21, 8.5); barrels(27, -10)
  jersey(-2, -8.5, 0); jersey(3.4, 8.5, 0.15); jersey(-8.5, -3.2, Math.PI / 2); jersey(8.5, 3.4, Math.PI / 2)
  jersey(-14, 14, 0.7); jersey(14, -14, -0.5)
  // rubble piles
  const rubbleMat = new THREE.MeshStandardMaterial({ color: 0x5a564e, roughness: 1, flatShading: true })
  for (const [x, z] of [[-16, -16], [18, 18], [-13, 23], [25, -24]]) {
    const pile = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.1, 9), rubbleMat)
    pile.position.set(x, 0.55, z); pile.castShadow = true; pile.receiveShadow = true
    b.group.add(pile)
    b.collider(x, z, 3.6, 3.6, 1.1)
    for (let i = 0; i < 5; i++) {
      b.box(0.7, 0.4, 0.5, rubbleMat, x + (b.rnd() - 0.5) * 3.4, 0.25, z + (b.rnd() - 0.5) * 3.4, b.rnd() * 3)
    }
  }

  b.spawnPoints = [
    [0, -40], [0, 40], [-40, 0], [40, 0],
    [-40, -40], [40, -40], [-40, 40], [40, 40],
    [-9, -40], [9, 40], [-40, 9], [40, -9],
  ]
  const res = b.finish()
  res.bounds = { minX: -BOUND, maxX: BOUND, minZ: -BOUND, maxZ: BOUND }
  res.playerSpawn = { x: 0, z: 26, yaw: 0 }
  res.flashlightDefault = false
  res.exposure = 1.05
  return res
}

// ---------------------------------------------------------------- MILITARY
function buildMilitary(scene) {
  const b = new Builder(scene, { seed: 2502 })
  const S = 100, BOUND = 48
  scene.fog = new THREE.Fog(0xd9b384, 45, 260)
  scene.background = new THREE.Color(0xe8c493)
  scene.add(skyDome(0x7d9ec4, 0xf2cf9e))

  const sun = new THREE.DirectionalLight(0xffd9a3, 2.6)
  sun.position.set(-70, 38, -40)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -68; sun.shadow.camera.right = 68
  sun.shadow.camera.top = 68; sun.shadow.camera.bottom = -68
  sun.shadow.camera.far = 280
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03
  scene.add(sun)
  scene.add(new THREE.HemisphereLight(0xf2d3a0, 0x8a6a42, 0.75))
  // warm dust clouds
  {
    const tex = TX.glowTexture('rgba(255,225,180,1)', 'rgba(255,200,140,0)')
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.13, depthWrite: false, fog: false })
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Sprite(mat)
      s.scale.set(90 + b.rnd() * 60, 22, 1)
      s.position.set((b.rnd() - 0.5) * 480, 62 + b.rnd() * 20, (b.rnd() - 0.5) * 480)
      s.userData.noShoot = true
      b.group.add(s)
    }
  }

  const sand = new THREE.MeshStandardMaterial({ map: TX.sandTexture(18, 18), roughness: 1 })
  const outerSand = new THREE.MeshStandardMaterial({ map: TX.sandTexture(60, 60), roughness: 1 })
  const og = b.groundPlane(700, 700, outerSand, 0, -0.06, 0); og.userData.noShoot = true
  b.groundPlane(S, S, sand)

  // dirt roads
  const dirtTex = TX.dirtTexture(3, 22)
  const dirtMat = new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 1 })
  const dirtTexH = TX.dirtTexture(22, 3)
  const dirtMatH = new THREE.MeshStandardMaterial({ map: dirtTexH, roughness: 1 })
  b.groundPlane(8, S, dirtMat, 0, 0.02, 0)
  b.groundPlane(S, 8, dirtMatH, 0, 0.025, 0)

  // distant mesas / dunes ring
  const mesaMat = new THREE.MeshStandardMaterial({ color: 0x8a6547, roughness: 1, flatShading: true })
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + b.rnd() * 0.3
    const dist = 175 + b.rnd() * 95
    const h = 16 + b.rnd() * 30
    const mesa = new THREE.Mesh(new THREE.CylinderGeometry(14 + b.rnd() * 22, 30 + b.rnd() * 35, h, 7), mesaMat)
    mesa.position.set(Math.cos(a) * dist, h / 2 - 2, Math.sin(a) * dist)
    mesa.rotation.y = b.rnd() * Math.PI
    mesa.userData.noShoot = true
    b.group.add(mesa)
  }

  const concMat = new THREE.MeshStandardMaterial({ map: TX.concreteTexture(3, 2, '#a39a8a', 44), roughness: 0.95 })
  const concDark = new THREE.MeshStandardMaterial({ map: TX.concreteTexture(2, 2, '#7c766a', 45), roughness: 0.95 })
  const roofMat = new THREE.MeshStandardMaterial({ map: TX.concreteTexture(3, 3, '#6e675c', 46), roughness: 1 })
  const corrMat = new THREE.MeshStandardMaterial({ map: TX.corrugatedTexture(4, 1, '#8a8f7d', 61), roughness: 0.75, metalness: 0.45 })
  const corrRust = new THREE.MeshStandardMaterial({ map: TX.corrugatedTexture(4, 1, '#96785a', 62), roughness: 0.85, metalness: 0.3 })
  const brickMat = new THREE.MeshStandardMaterial({ map: TX.brickTexture(71), roughness: 0.95 })
  const glassDark = new THREE.MeshStandardMaterial({ color: 0x1c242c, roughness: 0.2, metalness: 0.5 })

  function windowRow(parent, w, y, n, zOff) {
    for (let i = 0; i < n; i++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.3), glassDark)
      win.position.set(-w / 2 + (i + 0.7) * (w / n), y, zOff)
      parent.add(win)
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.46, 0.06), concDark)
      frame.position.set(win.position.x, y, zOff - 0.035)
      parent.add(frame)
    }
  }

  function hq(x, z, ry) {
    const g = new THREE.Group()
    const wallMat = [concMat, concMat, roofMat, roofMat, concMat, concMat]
    const main = new THREE.Mesh(new THREE.BoxGeometry(26, 8, 11), wallMat)
    main.position.y = 4; main.castShadow = true; main.receiveShadow = true
    g.add(main)
    const upper = new THREE.Mesh(new THREE.BoxGeometry(15, 3.2, 8), wallMat)
    upper.position.set(-3, 9.6, 0); upper.castShadow = true
    g.add(upper)
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(27, 0.4, 12), roofMat)
    roofSlab.position.y = 8.2; roofSlab.castShadow = true
    g.add(roofSlab)
    windowRow(g, 26, 5.4, 6, 5.53)
    windowRow(g, 26, 2.4, 6, 5.53)
    // entrance + steps + sign
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 0.25), concDark)
    door.position.set(4, 1.6, 5.6); g.add(door)
    for (let i = 0; i < 3; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(4.4 - i * 0.7, 0.22, 0.8), concMat)
      step.position.set(4, 0.11 + i * 0.22, 7.3 - i * 0.5)
      step.receiveShadow = true
      g.add(step)
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.5),
      new THREE.MeshStandardMaterial({ map: TX.signTexture('HQ · SECTOR 7', 'DUSTFALL COMMAND', '#3a4136', '#e3d3a0'), roughness: 0.8 }))
    sign.position.set(-4, 6.9, 5.56); g.add(sign)
    // antenna mast on roof
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 7, 6), concDark)
    mast.position.set(-8, 14.5, -2); g.add(mast)
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8, 0, Math.PI * 2, 0, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xb9b2a2, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide }))
    dish.position.set(5, 9.2, -2); dish.rotation.x = Math.PI * 0.8; g.add(dish)
    b.add(g, x, 0, z, ry)
    b.collider(x, z, 26, 11, 8, ry)
    if (Math.abs(Math.sin(ry)) > 0.7) { /* collider() already swaps */ }
    // steps collider approx
    b.collider(x + Math.sin(ry) * 8, z + Math.cos(ry) * 8, 4.6, 3, 0.7, ry)
  }

  function warehouse(x, z, ry, mat) {
    const g = new THREE.Group()
    const walls = new THREE.Mesh(new THREE.BoxGeometry(20, 6.5, 12), [mat, mat, mat, mat, mat, mat])
    walls.position.y = 3.25; walls.castShadow = true; walls.receiveShadow = true
    g.add(walls)
    // gabled roof: two slabs
    for (const s of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(20.8, 0.18, 7.2), corrRust)
      slab.position.set(0, 7.6, s * 2.9); slab.rotation.x = s * 0.52
      slab.castShadow = true
      g.add(slab)
    }
    const bigDoor = new THREE.Mesh(new THREE.BoxGeometry(6, 4.6, 0.18),
      new THREE.MeshStandardMaterial({ map: TX.corrugatedTexture(2, 1, '#5f6a66', 63), roughness: 0.8, metalness: 0.4 }))
    bigDoor.position.set(-4, 2.3, 6.05); g.add(bigDoor)
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.3),
      new THREE.MeshStandardMaterial({ map: TX.signTexture('DEPOT 07', 'AMMUNITION', '#4a4238', '#e8d9a8', 9), roughness: 0.85 }))
    sign.position.set(3.5, 5.4, 6.06); g.add(sign)
    b.add(g, x, 0, z, ry)
    b.collider(x, z, 20, 12, 6.5, ry)
  }

  function barracks(x, z, ry) {
    const g = new THREE.Group()
    const walls = new THREE.Mesh(new THREE.BoxGeometry(15, 4.2, 7), [brickMat, brickMat, roofMat, roofMat, brickMat, brickMat])
    walls.position.y = 2.1; walls.castShadow = true; walls.receiveShadow = true
    g.add(walls)
    for (const s of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.16, 4.6), corrRust)
      slab.position.set(0, 4.95, s * 1.85); slab.rotation.x = s * 0.46
      slab.castShadow = true
      g.add(slab)
    }
    windowRow(g, 15, 2.6, 5, 3.53)
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.5, 0.15), concDark)
    door.position.set(-5, 1.25, 3.55); g.add(door)
    b.add(g, x, 0, z, ry)
    b.collider(x, z, 15, 7, 4.2, ry)
  }

  function watchtower(x, z) {
    const g = new THREE.Group()
    const legMat = new THREE.MeshStandardMaterial({ color: 0x5a4a34, roughness: 0.9 })
    for (const [lx, lz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 9.5, 7), legMat)
      leg.position.set(lx * 0.82, 4.4, lz * 0.82)
      leg.rotation.z = -lx * 0.09; leg.rotation.x = lz * 0.09
      leg.castShadow = true
      g.add(leg)
    }
    for (let i = 0; i < 4; i++) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.12), legMat)
      brace.position.set(0, 2 + i * 2.1, 1.55 - i * 0.08)
      brace.rotation.y = i % 2 ? Math.PI / 2 : 0
      if (i % 2) brace.position.set(1.55 - i * 0.08, 2 + i * 2.1, 0)
      g.add(brace)
    }
    const platform = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 4.4), legMat)
    platform.position.y = 9.1; platform.castShadow = true
    g.add(platform)
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.2, 3.6),
      new THREE.MeshStandardMaterial({ map: TX.woodTexture(2, 1, 88), roughness: 0.9 }))
    cabin.position.y = 10.3; cabin.castShadow = true
    g.add(cabin)
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.3, 4), corrRust)
    roof.position.y = 12; roof.rotation.y = Math.PI / 4; roof.castShadow = true
    g.add(roof)
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x332e22, emissive: 0xffd9a0, emissiveIntensity: 1.4 })
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.2, 0.35), lampMat)
    lamp.position.set(0, 9.35, 2.1); g.add(lamp)
    b.add(g, x, 0, z)
    b.collider(x, z, 3.4, 3.4, 9)
  }

  hq(0, -28, 0)
  warehouse(-30, -14, Math.PI / 2, corrMat)
  warehouse(30, -18, -Math.PI / 2, corrRust)
  barracks(-26, 24, 0.15)
  barracks(26, 26, Math.PI - 0.1)
  watchtower(38, -36)
  watchtower(-40, 34)

  // helipad
  {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(6.5, 28),
      new THREE.MeshStandardMaterial({ color: 0x4c4a44, roughness: 0.95 }))
    pad.rotation.x = -Math.PI / 2; pad.position.set(-16, 0.04, -30)
    pad.receiveShadow = true
    b.group.add(pad)
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.2, 5.9, 28),
      new THREE.MeshStandardMaterial({ color: 0xd8b94a, roughness: 0.8 }))
    ring.rotation.x = -Math.PI / 2; ring.position.set(-16, 0.06, -30)
    b.group.add(ring)
    const hMat = new THREE.MeshStandardMaterial({ color: 0xd8b94a, roughness: 0.8 })
    for (const [w2, h2, hx, hz] of [[0.7, 3.4, -0.85, 0], [0.7, 3.4, 0.85, 0], [2.4, 0.7, 0, 0]]) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(w2, h2), hMat)
      bar.rotation.x = -Math.PI / 2
      bar.position.set(-16 + hx, 0.06, -30 + hz)
      b.group.add(bar)
    }
  }

  // Humvee-ish vehicles
  function humvee(x, z, ry, color = 0x5a6148) {
    const g = new THREE.Group()
    const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.35 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x22241f, roughness: 0.9 })
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.95, 2.1), paint)
    body.position.y = 0.85; body.castShadow = true; body.receiveShadow = true
    g.add(body)
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.85, 1.95), paint)
    cabin.position.set(-0.2, 1.72, 0); cabin.castShadow = true
    g.add(cabin)
    const glassBand = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.4, 1.99), glassDark)
    glassBand.position.set(-0.2, 1.85, 0)
    g.add(glassBand)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 2.0), paint)
    hood.position.set(1.7, 1.4, 0); hood.rotation.z = -0.1
    g.add(hood)
    const tireGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.34, 18)
    for (const [wx, wz] of [[1.55, 1.08], [1.55, -1.08], [-1.55, 1.08], [-1.55, -1.08]]) {
      const w = new THREE.Mesh(tireGeo, dark)
      w.rotation.x = Math.PI / 2
      w.position.set(wx, 0.48, wz); w.castShadow = true
      g.add(w)
    }
    // roof gear + spare
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 0.9), dark)
    crate.position.set(-0.9, 2.32, 0); g.add(crate)
    const spare = new THREE.Mesh(tireGeo, dark)
    spare.position.set(-2.45, 1.05, 0); spare.rotation.z = Math.PI / 2
    g.add(spare)
    b.add(g, x, 0, z, ry)
    b.collider(x, z, 4.7, 2.2, 2.2, ry)
  }
  humvee(9, -12, 0.2); humvee(-12, 10, Math.PI / 2 - 0.3); humvee(20, 16, Math.PI + 0.4)
  humvee(-3.2, -34, 0, 0x6b6248)

  // crates, barrels, sandbags, barriers
  const woodMat = new THREE.MeshStandardMaterial({ map: TX.woodTexture(1, 1, 19), roughness: 0.9 })
  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x555e44, roughness: 0.8, metalness: 0.3 })
  function crateStack(x, z, n, ry) {
    for (let i = 0; i < n; i++) {
      b.box(1.25, 1.25, 1.25, i % 2 ? woodMat : oliveMat, x + (i % 2 ? 0.18 : -0.1), 0.62 + i * 1.25, z, ry + (b.rnd() - 0.5) * 0.15)
    }
    b.collider(x, z, 1.5, 1.5, n * 1.25, ry)
  }
  crateStack(-12, -20, 3, 0.3); crateStack(14, 6, 2, 0.9); crateStack(-22, 2, 2)
  crateStack(24, -30, 3, -0.2); crateStack(6, 20, 2, 0.5); crateStack(-6, -14, 1)
  const barrelMats = [0x6a6a58, 0x7a5c38, 0x4f5a4c, 0x8a8a7c].map((c) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, metalness: 0.55 }))
  function barrels(x, z) {
    const n = 3 + (b.rnd() * 3 | 0)
    for (let i = 0; i < n; i++) {
      b.cyl(0.33, 0.33, 0.95, barrelMats[(b.rnd() * 4) | 0], x + (b.rnd() - 0.5) * 1.6, 0.47, z + (b.rnd() - 0.5) * 1.6)
    }
    b.collider(x, z, 1.9, 1.9, 1.0)
  }
  barrels(-18, -26); barrels(18, -6); barrels(-32, 14); barrels(33, 22)
  function sandbagWall(x, z, ry, len = 5) {
    const g = new THREE.Group()
    const bagGeo = new THREE.SphereGeometry(0.5, 10, 7)
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xa08a62, roughness: 1 })
    const count = Math.floor(len / 0.55)
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < count; i++) {
        const bag = new THREE.Mesh(bagGeo, bagMat)
        bag.scale.set(0.62, 0.2, 0.34)
        bag.position.set(-len / 2 + i * 0.55 + (row % 2) * 0.27, 0.14 + row * 0.24, (b.rnd() - 0.5) * 0.1)
        bag.rotation.y = b.rnd() * 0.4
        bag.castShadow = true; bag.receiveShadow = true
        g.add(bag)
      }
    }
    b.add(g, x, 0, z, ry)
    b.collider(x, z, len, 0.85, 0.85, ry)
  }
  sandbagWall(0, -19, 0, 9); sandbagWall(-8, -19.5, 0.1, 6)
  sandbagWall(12, 12, Math.PI / 2, 7); sandbagWall(-14, 16, -0.4, 6)
  sandbagWall(20, -20, 0.8, 5)

  // perimeter fence (posts + rails + chainlink planes) with colliders
  {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6a6f6a, roughness: 0.6, metalness: 0.6 })
    // chainlink texture
    const cc = document.createElement('canvas'); cc.width = cc.height = 128
    const cctx = cc.getContext('2d')
    cctx.clearRect(0, 0, 128, 128)
    cctx.strokeStyle = 'rgba(190,196,196,0.9)'; cctx.lineWidth = 2
    for (let i = -128; i < 256; i += 16) {
      cctx.beginPath(); cctx.moveTo(i, 0); cctx.lineTo(i + 128, 128); cctx.stroke()
      cctx.beginPath(); cctx.moveTo(i + 128, 0); cctx.lineTo(i, 128); cctx.stroke()
    }
    const linkTex = new THREE.CanvasTexture(cc)
    linkTex.wrapS = linkTex.wrapT = THREE.RepeatWrapping
    linkTex.repeat.set(30, 1.4)
    const linkMat = new THREE.MeshStandardMaterial({ map: linkTex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.5, color: 0xcccccc })
    const half = BOUND + 1.5
    const sides = [
      [0, -half, half * 2, 0], [0, half, half * 2, 0],
      [-half, 0, half * 2, Math.PI / 2], [half, 0, half * 2, Math.PI / 2],
    ]
    for (const [sx, sz, len, ry] of sides) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.8), linkMat)
      plane.position.set(sx, 1.4, sz); plane.rotation.y = ry
      plane.userData.noShoot = true
      b.group.add(plane)
      const top = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.08), postMat)
      top.position.set(sx, 2.85, sz); top.rotation.y = ry
      b.group.add(top)
      for (let d = -len / 2; d <= len / 2; d += 6) {
        const px = sx + Math.cos(ry) * d, pz = sz - Math.sin(ry) * d
        b.cyl(0.05, 0.05, 3.1, postMat, px, 1.55, pz)
      }
      b.collider(sx, sz, len, 0.4, 3, ry)
    }
  }

  b.spawnPoints = [
    [-44, -44], [44, -44], [-44, 44], [44, 44],
    [0, -44], [0, 44], [-44, 0], [44, 0],
    [-30, -42], [32, 42], [-42, 18], [42, -16],
  ]
  const res = b.finish()
  res.bounds = { minX: -BOUND, maxX: BOUND, minZ: -BOUND, maxZ: BOUND }
  res.playerSpawn = { x: 0, z: 36, yaw: 0 }
  res.flashlightDefault = false
  res.exposure = 1.08
  return res
}

// ---------------------------------------------------------------- GRAVEYARD
function buildGraveyard(scene) {
  const b = new Builder(scene, { seed: 3703 })
  const S = 84, BOUND = 40
  scene.fog = new THREE.FogExp2(0x11161f, 0.020)
  scene.background = new THREE.Color(0x0b0f16)
  scene.add(skyDome(0x0a101e, 0x232f3d))

  const moon = new THREE.DirectionalLight(0xa9c2e0, 1.15)
  moon.position.set(45, 70, -35)
  moon.castShadow = true
  moon.shadow.mapSize.set(2048, 2048)
  moon.shadow.camera.left = -58; moon.shadow.camera.right = 58
  moon.shadow.camera.top = 58; moon.shadow.camera.bottom = -58
  moon.shadow.camera.far = 240
  moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.03
  scene.add(moon)
  scene.add(new THREE.HemisphereLight(0x33455e, 0x141a14, 0.55))
  // faint warm window-glow from the mausoleum door handled via emissive plane below

  // stars
  {
    const pts = []
    for (let i = 0; i < 900; i++) {
      const a = b.rnd() * Math.PI * 2, e = Math.asin(b.rnd() * 0.95)
      const r = 390
      pts.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r + 10, Math.sin(a) * Math.cos(e) * r)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    const stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xcdd8e8, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }))
    stars.userData.noShoot = true
    b.group.add(stars)
    // moon disc sprite
    const moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: TX.glowTexture('rgba(230,238,250,1)', 'rgba(180,200,230,0)'), fog: false, depthWrite: false, transparent: true, opacity: 0.95,
    }))
    moonSprite.scale.set(46, 46, 1)
    moonSprite.position.set(150, 190, -260)
    moonSprite.userData.noShoot = true
    b.group.add(moonSprite)
  }

  const grass = new THREE.MeshStandardMaterial({ map: TX.grassTexture(16, 16, true), roughness: 1 })
  const outerGrass = new THREE.MeshStandardMaterial({ map: TX.grassTexture(50, 50, true), color: 0x777777, roughness: 1 })
  const og = b.groundPlane(640, 640, outerGrass, 0, -0.06, 0); og.userData.noShoot = true
  b.groundPlane(S, S, grass)

  // dirt path south gate -> mausoleum + cross path
  const pathMat = new THREE.MeshStandardMaterial({ map: TX.dirtTexture(1.5, 16), roughness: 1 })
  const pathMatH = new THREE.MeshStandardMaterial({ map: TX.dirtTexture(16, 1.5), roughness: 1 })
  b.groundPlane(4.2, S, pathMat, 0, 0.02, 0)
  b.groundPlane(S, 3.4, pathMatH, 0, 0.018, 6)

  const stoneMat = new THREE.MeshStandardMaterial({ map: TX.stoneTexture(2, 1, 201), roughness: 1 })
  const stoneDark = new THREE.MeshStandardMaterial({ map: TX.stoneTexture(1, 1, 202), color: 0x9a9a96, roughness: 1 })
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.55, metalness: 0.7 })
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x3a3128, roughness: 1 })
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1d2b20, roughness: 1, flatShading: true })

  function deadTree(x, z, s = 1) {
    const g = new THREE.Group()
    const h = (3.4 + b.rnd() * 1.6) * s
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * s, 0.3 * s, h, 7), barkMat)
    trunk.position.y = h / 2
    trunk.rotation.z = (b.rnd() - 0.5) * 0.14
    trunk.castShadow = true
    g.add(trunk)
    const nb = 3 + (b.rnd() * 3 | 0)
    for (let i = 0; i < nb; i++) {
      const bl = (1.1 + b.rnd() * 1.4) * s
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.07 * s, bl, 5), barkMat)
      const by = h * (0.55 + b.rnd() * 0.4)
      branch.position.set((b.rnd() - 0.5) * 0.3, by, (b.rnd() - 0.5) * 0.3)
      branch.rotation.set((b.rnd() - 0.5) * 1.7, b.rnd() * Math.PI * 2, 0.8 + b.rnd() * 0.8)
      branch.castShadow = true
      g.add(branch)
    }
    b.add(g, x, 0, z, b.rnd() * Math.PI * 2)
    b.collider(x, z, 0.65 * s, 0.65 * s, h)
  }
  function pine(x, z, s = 1) {
    const g = new THREE.Group()
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.24 * s, 2.2 * s, 7), barkMat)
    trunk.position.y = 1.1 * s; trunk.castShadow = true
    g.add(trunk)
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry((2.1 - i * 0.55) * s, 2.4 * s, 8), pineMat)
      cone.position.y = (2.4 + i * 1.55) * s
      cone.castShadow = true
      g.add(cone)
    }
    b.add(g, x, 0, z, b.rnd() * Math.PI * 2)
    b.collider(x, z, 0.6 * s, 0.6 * s, 6 * s)
  }
  function tombstone(x, z) {
    const ry = b.rnd() * Math.PI * 2
    const w = 0.55 + b.rnd() * 0.4, h = 0.75 + b.rnd() * 0.55
    const kind = b.rnd()
    const g = new THREE.Group()
    if (kind < 0.18) { // cross
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.16, h + 0.3, 0.14), stoneDark)
      v.position.y = (h + 0.3) / 2
      const hz = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.15, 0.14), stoneDark)
      hz.position.y = h * 0.78
      v.castShadow = hz.castShadow = true
      g.add(v, hz)
    } else {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.13), stoneDark)
      slab.position.y = h / 2
      slab.castShadow = true; slab.receiveShadow = true
      g.add(slab)
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.13, 12, 1, false, 0, Math.PI), stoneDark)
      cap.rotation.z = Math.PI / 2; cap.rotation.y = Math.PI / 2
      cap.position.y = h
      cap.castShadow = true
      g.add(cap)
    }
    g.rotation.x = (b.rnd() - 0.5) * 0.22
    g.rotation.z = (b.rnd() - 0.5) * 0.22
    g.position.y = -0.05
    b.add(g, x, 0, z, ry)
    if (h > 0.95) b.collider(x, z, w + 0.25, 0.5, h, ry)
  }
  function crypt(x, z, ry, big = false) {
    const g = new THREE.Group()
    const w = big ? 11 : 6.5, d = big ? 8 : 5, h = big ? 5.2 : 3.6
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat)
    body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true
    g.add(body)
    // pitched stone roof
    for (const s of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.22, d * 0.62), stoneDark)
      slab.position.set(0, h + d * 0.16, s * d * 0.24)
      slab.rotation.x = s * 0.62
      slab.castShadow = true
      g.add(slab)
    }
    // portico columns + dark doorway
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.5 * (big ? 1.4 : 1), h * 0.62),
      new THREE.MeshStandardMaterial({ color: 0x05060a, roughness: 1 }))
    door.position.set(0, h * 0.31, d / 2 + 0.03)
    g.add(door)
    const ped = new THREE.Mesh(new THREE.BoxGeometry(w * 0.66, 0.5, 0.4), stoneDark)
    ped.position.set(0, h * 0.8, d / 2 + 0.55)
    g.add(ped)
    const nCol = big ? 6 : 4
    for (let i = 0; i < nCol; i++) {
      const cx = -w * 0.3 + i * (w * 0.6 / (nCol - 1))
      if (Math.abs(cx) < 1.1) continue
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, h * 0.66, 9), stoneDark)
      col.position.set(cx, h * 0.33, d / 2 + 0.55)
      col.castShadow = true
      g.add(col)
    }
    if (big) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.0),
        new THREE.MeshStandardMaterial({ map: TX.signTexture('HOLLOWCREEK', 'EST. 1811', '#3c3f3d', '#c9c9bd', 33), roughness: 0.9 }))
      sign.position.set(0, h * 0.8, d / 2 + 0.78)
      g.add(sign)
      // two obelisks flanking
      for (const s of [-1, 1]) {
        const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.4, 2.6, 4), stoneDark)
        ob.position.set(s * (w / 2 + 1.4), 1.3, d / 2 + 0.6)
        ob.rotation.y = Math.PI / 4
        ob.castShadow = true
        g.add(ob)
      }
    }
    b.add(g, x, 0, z, ry)
    b.collider(x, z, w + 1.2, d + 1.2, h, ry)
  }

  crypt(0, -30, 0, true)          // mausoleum at north end of path
  crypt(-22, -14, Math.PI / 2.4, false)
  crypt(23, -8, -Math.PI / 2.3, false)
  crypt(-18, 16, Math.PI / 5, false)
  crypt(20, 20, -Math.PI / 4, false)

  // ruined chapel west
  {
    const g = new THREE.Group()
    const wallH = 3.2
    const back = new THREE.Mesh(new THREE.BoxGeometry(9, wallH + 2.2, 0.6), stoneMat)
    back.position.set(0, (wallH + 2.2) / 2, -3.2); back.castShadow = true; back.receiveShadow = true
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.6, wallH, 6.4), stoneMat)
    left.position.set(-4.5, wallH / 2, 0); left.castShadow = true
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.6, wallH * 0.55, 6.4), stoneMat)
    right.position.set(4.5, wallH * 0.27, 0); right.castShadow = true
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.5, 2.2), stoneMat)
    tower.position.set(-4.5, 3.75, -3.2); tower.castShadow = true
    const towerTop = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.8, 4), stoneDark)
    towerTop.position.set(-4.5, 8.4, -3.2); towerTop.rotation.y = Math.PI / 4
    g.add(back, left, right, tower, towerTop)
    // arched window glow holes (dark planes)
    const winMat = new THREE.MeshStandardMaterial({ color: 0x0a0d14, roughness: 1 })
    for (const wx of [-2.5, 0.5, 3]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.4), winMat)
      win.position.set(wx, 3.4, -2.88)
      g.add(win)
    }
    b.add(g, -27, 0, -24, 0.5)
    b.collider(-27, -24, 10, 8, 5, 0.5)
  }

  // trees + tombs scatter (avoid path & crypts roughly via distance checks)
  const avoid = [
    { x: 0, z: -30, r: 10 }, { x: -22, z: -14, r: 8 }, { x: 23, z: -8, r: 8 },
    { x: -18, z: 16, r: 8 }, { x: 20, z: 20, r: 8 }, { x: -27, z: -24, r: 9 },
    { x: 0, z: 34, r: 5 },
  ]
  function clearOf(x, z) {
    if (Math.abs(x) < 3.4) return false        // main path
    if (Math.abs(z - 6) < 2.6) return false     // cross path
    for (const a of avoid) {
      const dx = x - a.x, dz = z - a.z
      if (dx * dx + dz * dz < a.r * a.r) return false
    }
    return true
  }
  let placed = 0, tries = 0
  while (placed < 26 && tries < 400) {
    tries++
    const x = (b.rnd() - 0.5) * 74, z = (b.rnd() - 0.5) * 74
    if (!clearOf(x, z)) continue
    if (b.rnd() > 0.45) deadTree(x, z, 0.85 + b.rnd() * 0.5)
    else pine(x, z, 0.9 + b.rnd() * 0.6)
    placed++
  }
  // dense pine forest ring outside the fence
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + b.rnd() * 0.12
    const dist = 52 + b.rnd() * 30
    pine(Math.cos(a) * dist, Math.sin(a) * dist, 1.3 + b.rnd() * 0.9)
  }
  // tombstones (rows-ish clusters)
  for (let i = 0; i < 64; i++) {
    const x = (b.rnd() - 0.5) * 72, z = (b.rnd() - 0.5) * 72
    if (!clearOf(x, z)) continue
    tombstone(x, z)
  }
  // dead bushes + rocks
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x222b1e, roughness: 1, flatShading: true })
  for (let i = 0; i < 26; i++) {
    const x = (b.rnd() - 0.5) * 76, z = (b.rnd() - 0.5) * 76
    if (!clearOf(x, z)) continue
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + b.rnd() * 0.5, 0), bushMat)
    bush.scale.y = 0.6
    bush.position.set(x, 0.3, z)
    bush.castShadow = true
    b.group.add(bush)
  }

  // iron fence perimeter + south gate pillars
  {
    const half = BOUND + 0.6
    const mkRun = (x, z, ry, len) => {
      const rail1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, len), ironMat)
      rail1.rotation.y = ry; rail1.position.set(x, 1.55, z)
      const rail2 = rail1.clone(); rail2.position.y = 0.5
      b.group.add(rail1, rail2)
      const n = Math.floor(len / 1.1)
      const barGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.9, 5)
      const spikeGeo = new THREE.ConeGeometry(0.07, 0.3, 5)
      for (let i = 0; i <= n; i++) {
        const d = -len / 2 + (i / n) * len
        const px = x + Math.sin(ry) * d, pz = z + Math.cos(ry) * d
        const bar = new THREE.Mesh(barGeo, ironMat)
        bar.position.set(px, 0.95, pz)
        b.group.add(bar)
        const spike = new THREE.Mesh(spikeGeo, ironMat)
        spike.position.set(px, 2.05, pz)
        b.group.add(spike)
      }
      b.collider(x, z, Math.abs(Math.sin(ry)) > 0.7 ? 0.5 : len, Math.abs(Math.sin(ry)) > 0.7 ? len : 0.5, 2)
    }
    mkRun(0, -half, Math.PI / 2, half * 2)       // north (along X)
    mkRun(-half, 0, 0, half * 2)                // west (along Z)
    mkRun(half, 0, 0, half * 2)                 // east
    // south split for the gate
    mkRun(-(half / 2 + 1.6), half, Math.PI / 2, half - 3.2)
    mkRun((half / 2 + 1.6), half, Math.PI / 2, half - 3.2)
    // gate pillars
    for (const s of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.4, 1.1), stoneMat)
      pillar.position.set(s * 2.6, 1.7, half)
      pillar.castShadow = true; pillar.receiveShadow = true
      b.group.add(pillar)
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), stoneDark)
      ball.position.set(s * 2.6, 3.7, half)
      ball.castShadow = true
      b.group.add(ball)
      b.collider(s * 2.6, half, 1.2, 1.2, 3.4)
    }
  }

  // drifting ground-fog wisps
  {
    const tex = TX.glowTexture('rgba(170,190,215,1)', 'rgba(170,190,215,0)')
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.10, depthWrite: false })
    const wisps = []
    for (let i = 0; i < 22; i++) {
      const s = new THREE.Sprite(mat)
      s.scale.set(10 + b.rnd() * 16, 2.2 + b.rnd() * 1.6, 1)
      s.position.set((b.rnd() - 0.5) * 78, 0.7 + b.rnd() * 0.8, (b.rnd() - 0.5) * 78)
      s.userData.noShoot = true
      b.group.add(s); wisps.push(s)
    }
    b.extras.push((dt) => {
      for (const s of wisps) {
        s.position.x += Math.sin(s.position.z) * dt * 0.5 + dt * 0.35
        if (s.position.x > 42) s.position.x = -42
      }
    })
  }

  b.spawnPoints = [
    [-36, -36], [36, -36], [-36, 36], [36, 36],
    [0, -37], [-37, 0], [37, 0], [0, 38],
    [-24, -36], [26, -34], [-36, -18], [37, 20],
  ]
  const res = b.finish()
  res.bounds = { minX: -BOUND, maxX: BOUND, minZ: -BOUND, maxZ: BOUND }
  res.playerSpawn = { x: 0, z: 35, yaw: 0 }
  res.flashlightDefault = true
  res.exposure = 1.12
  return res
}

// ---------------------------------------------------------------- UNIVERSITY CAMPUS
function buildCampus(scene) {
  const b = new Builder(scene, { seed: 4409 })
  const S = 92, BOUND = 44
  scene.fog = new THREE.Fog(0xd6ceb6, 42, 235)
  scene.background = new THREE.Color(0xc8cfc0)
  scene.add(skyDome(0x6f96c4, 0xe9dcbc))

  const sun = new THREE.DirectionalLight(0xffe2ae, 2.5)
  sun.position.set(38, 58, 52)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -64; sun.shadow.camera.right = 64
  sun.shadow.camera.top = 64; sun.shadow.camera.bottom = -64
  sun.shadow.camera.far = 260
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03
  scene.add(sun)
  scene.add(new THREE.HemisphereLight(0xbccfe4, 0x67754e, 1.1))
  clouds(b, 74, 7, 'rgba(245,242,235,1)', 0.20)

  // ground: lawns + gravel paths + central plaza
  const lawn = new THREE.MeshStandardMaterial({ map: TX.grassTexture(17, 17, false), roughness: 1 })
  const lawnOuter = new THREE.MeshStandardMaterial({ map: TX.grassTexture(46, 46, false), color: 0x9a9a8e, roughness: 1 })
  const og = b.groundPlane(620, 620, lawnOuter, 0, -0.06, 0); og.userData.noShoot = true
  b.groundPlane(S, S, lawn)
  const pathMatV = new THREE.MeshStandardMaterial({ map: TX.concreteTexture(2, 20, '#b7a888', 301), roughness: 1 })
  const pathMatH = new THREE.MeshStandardMaterial({ map: TX.concreteTexture(20, 2, '#b7a888', 302), roughness: 1 })
  b.groundPlane(5, S, pathMatV, 0, 0.03, 0)
  b.groundPlane(S, 5, pathMatH, 0, 0.032, 0)
  const plazaMat = new THREE.MeshStandardMaterial({ map: TX.concreteTexture(4, 4, '#a9a294', 303), roughness: 0.95 })
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(10.5, 36), plazaMat)
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.045; plaza.receiveShadow = true
  b.group.add(plaza)
  const plazaRing = new THREE.Mesh(new THREE.RingGeometry(9.2, 9.9, 36),
    new THREE.MeshStandardMaterial({ color: 0x7d7668, roughness: 0.9 }))
  plazaRing.rotation.x = -Math.PI / 2; plazaRing.position.y = 0.055; plazaRing.receiveShadow = true
  b.group.add(plazaRing)

  // shared materials
  const brickA = new THREE.MeshStandardMaterial({ map: TX.facadeTexture(11, '#8a5a44'), roughness: 0.92 })
  const brickB = new THREE.MeshStandardMaterial({ map: TX.facadeTexture(12, '#7d5240'), roughness: 0.92 })
  const stoneF = new THREE.MeshStandardMaterial({ map: TX.facadeTexture(13, '#9a938a'), roughness: 0.95 })
  const modernF = new THREE.MeshStandardMaterial({ map: TX.facadeTexture(14, '#a8abad'), roughness: 0.9 })
  const dormF = new THREE.MeshStandardMaterial({ map: TX.facadeTexture(15, '#86604c'), roughness: 0.92 })
  const flatRoofMat = new THREE.MeshStandardMaterial({ color: 0x4a4d4a, roughness: 1 })
  const slateMat = new THREE.MeshStandardMaterial({ color: 0x3f4652, roughness: 0.85, metalness: 0.1 })
  const tileMat = new THREE.MeshStandardMaterial({ color: 0x7a4030, roughness: 0.9 })
  const copperMat = new THREE.MeshStandardMaterial({ color: 0x4f7d6a, roughness: 0.55, metalness: 0.5 })
  const trimStone = new THREE.MeshStandardMaterial({ map: TX.stoneTexture(2, 1, 401), roughness: 0.95 })
  const winDark = new THREE.MeshStandardMaterial({ color: 0x1d2833, roughness: 0.2, metalness: 0.5 })
  const winWarm = new THREE.MeshStandardMaterial({ color: 0xc9903e, emissive: 0xffb85c, emissiveIntensity: 0.38, roughness: 0.4 })
  const winCool = new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.15, metalness: 0.6 })
  const woodDark = new THREE.MeshStandardMaterial({ map: TX.woodTexture(1, 1, 402), roughness: 0.9 })
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x6e5636, roughness: 0.45, metalness: 0.85 })
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.35, metalness: 0.9 })

  function signMesh(text, sub, w, bg = '#2e2a26', fg = '#e8d9ae') {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.31),
      new THREE.MeshStandardMaterial({ map: TX.signTexture(text, sub, bg, fg, 7), roughness: 0.85 }))
    return m
  }
  function windowRow2(parent, w, y, count, zOff, pw = 1.35, ph = 1.7) {
    for (let i = 0; i < count; i++) {
      const r = b.rnd()
      const mat = r < 0.22 ? winWarm : r < 0.4 ? winCool : winDark
      const win = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat)
      win.position.set(count === 1 ? 0 : -w / 2 + (i + 0.5) * (w / count), y, zOff)
      if (zOff < 0) win.rotation.y = Math.PI // back-wall row faces outward
      parent.add(win)
      const sill = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.24, 0.14, 0.12), trimStone)
      sill.position.set(win.position.x, y - ph / 2 - 0.1, zOff + 0.02)
      parent.add(sill)
    }
  }
  function stepsFront(parent, w, zFront) {
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, 0.75), trimStone)
      st.position.set(0, 0.1 + i * 0.2, zFront + 0.4 + (2 - i) * 0.55)
      st.receiveShadow = true; st.castShadow = true
      parent.add(st)
    }
  }
  // Academic hall: brick body + gabled/flat roof + windows + optional portico.
  function hall({ x, z, ry, w, d, h, facade, roof = slateMat, roofH = 2.2, flat = false, signText = '', signSub = '', cols = 0 }) {
    const g = new THREE.Group()
    const mats = [facade, facade, flatRoofMat, flatRoofMat, facade, facade]
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats)
    body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true
    g.add(body)
    if (flat) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.35, d + 0.8), flatRoofMat)
      slab.position.y = h + 0.18; slab.castShadow = true
      g.add(slab)
    } else {
      const rf = prismRoof(w + 0.8, d + 0.8, roofH, roof)
      rf.position.y = h
      g.add(rf)
    }
    const nWin = Math.max(3, Math.round(w / 3))
    windowRow2(g, w, h * 0.72, nWin, d / 2 + 0.04)
    if (h > 6) windowRow2(g, w, h * 0.38, nWin, d / 2 + 0.04)
    windowRow2(g, w, h * 0.55, nWin, -d / 2 - 0.04)
    // door
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.8, 0.16), woodDark)
    door.position.set(0, 1.4, d / 2 + 0.06)
    g.add(door)
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.35, 0.3), trimStone)
    lintel.position.set(0, 3.0, d / 2 + 0.1)
    g.add(lintel)
    if (cols > 0) {
      const pw = w * 0.58
      const plat = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.5, 2.6), trimStone)
      plat.position.set(0, 0.25, d / 2 + 1.3); plat.castShadow = true; plat.receiveShadow = true
      g.add(plat)
      for (let i = 0; i < cols; i++) {
        const cxx = cols === 1 ? 0 : -pw / 2 + 0.5 + i * ((pw - 1) / (cols - 1))
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.25, 3.6, 12), trimStone)
        col.position.set(cxx, 2.3, d / 2 + 2.25); col.castShadow = true
        g.add(col)
      }
      const ent = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.5, 0.45, 2.9), trimStone)
      ent.position.set(0, 4.3, d / 2 + 1.35); ent.castShadow = true
      g.add(ent)
      const ped = prismRoof(pw + 0.6, 2.9, 1.15, trimStone)
      ped.rotation.y = Math.PI / 2
      ped.position.set(0, 4.52, d / 2 + 1.35)
      g.add(ped)
      stepsFront(g, pw * 0.7, d / 2 + 2.4)
      // portico collider (world offset along front direction)
      const fx = Math.sin(ry), fz = Math.cos(ry)
      b.collider(x + fx * (d / 2 + 1.4), z + fz * (d / 2 + 1.4), pw, 2.8, 3.2, ry)
    } else {
      stepsFront(g, 3.4, d / 2)
    }
    if (signText) {
      const s = signMesh(signText, signSub, Math.min(w * 0.62, 10))
      s.position.set(0, h - 1.55, d / 2 + 0.07)
      g.add(s)
    }
    b.add(g, x, 0, z, ry)
    b.collider(x, z, w, d, h + (flat ? 0.4 : roofH), ry)
    return g
  }

  // ---- Memorial Hall + Clock Tower (north) ----
  {
    const g = new THREE.Group()
    const hallBody = new THREE.Mesh(new THREE.BoxGeometry(26, 8, 10), [brickA, brickA, flatRoofMat, flatRoofMat, brickA, brickA])
    hallBody.position.set(0, 4, -3); hallBody.castShadow = true; hallBody.receiveShadow = true
    g.add(hallBody)
    const hallRoof = prismRoof(26.8, 10.8, 2.6, slateMat); hallRoof.position.set(0, 8, -3); g.add(hallRoof)
    windowRow2(g, 24, 5.9, 8, 2.04)
    windowRow2(g, 24, 2.9, 8, 2.04)
    windowRow2(g, 24, 4.4, 8, -8.04)
    const hsign = signMesh('MEMORIAL HALL', 'WESTFIELD UNIVERSITY', 8.5)
    hsign.position.set(0, 6.72, 2.07); g.add(hsign)
    // tower shaft
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 17, 5.6), [stoneF, stoneF, flatRoofMat, flatRoofMat, stoneF, stoneF])
    shaft.position.set(0, 8.5, 3.2); shaft.castShadow = true; shaft.receiveShadow = true
    g.add(shaft)
    for (const [cx, cz] of [[-2.6, 5.6], [2.6, 5.6], [-2.6, 0.8], [2.6, 0.8]]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.7, 17, 0.7), trimStone)
      pil.position.set(cx, 8.5, cz); pil.castShadow = true
      g.add(pil)
    }
    // clock housing + faces
    const housing = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.9, 6.6), trimStone)
    housing.position.set(0, 18.7, 3.2); housing.castShadow = true
    g.add(housing)
    const clockTex = TX.clockTexture()
    const clockMat = new THREE.MeshStandardMaterial({ map: clockTex, transparent: true, roughness: 0.6 })
    const clockFaces = [
      [0, 18.7, 3.2 + 3.31, 0], [0, 18.7, 3.2 - 3.31, Math.PI],
      [3.31, 18.7, 3.2, Math.PI / 2], [-3.31, 18.7, 3.2, -Math.PI / 2],
    ]
    for (const [cx, cy, cz, ry] of clockFaces) {
      const cf = new THREE.Mesh(new THREE.CircleGeometry(1.62, 28), clockMat)
      cf.position.set(cx, cy, cz); cf.rotation.y = ry
      g.add(cf)
    }
    // belfry window + spire + finial
    const belfry = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.5), winDark)
    belfry.position.set(0, 15.9, 6.03); g.add(belfry)
    const spire = new THREE.Mesh(new THREE.ConeGeometry(4.9, 4.6, 4), slateMat)
    spire.position.set(0, 22.9, 3.2); spire.rotation.y = Math.PI / 4; spire.castShadow = true
    g.add(spire)
    const finialRod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), goldMat)
    finialRod.position.set(0, 25.6, 3.2); g.add(finialRod)
    const finialBall = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), goldMat)
    finialBall.position.set(0, 25.25, 3.2); g.add(finialBall)
    // entrance door in tower base + steps
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.0, 0.18), woodDark)
    door.position.set(0, 1.5, 6.05); g.add(door)
    stepsFront(g, 4.4, 6.1)
    b.add(g, 0, 0, -32)
    b.collider(0, -35, 26, 11, 9)
    b.collider(0, -28.8, 6.4, 6.4, 17)
  }

  hall({ x: -28, z: -6, ry: Math.PI / 2, w: 26, d: 12, h: 9, facade: brickB, roof: slateMat, roofH: 2.6, signText: 'LIBRARY', signSub: 'READING ROOM · EST 1892', cols: 6 })
  hall({ x: 28, z: -6, ry: -Math.PI / 2, w: 20, d: 11, h: 10, facade: modernF, flat: true, signText: 'SCIENCE BLOCK', signSub: 'LABORATORIES' })
  hall({ x: -25, z: -29, ry: 0, w: 18, d: 8, h: 7, facade: dormF, roof: tileMat, roofH: 2.0, signText: 'NORTH DORMITORY', signSub: '' })
  hall({ x: -26, z: 22, ry: Math.PI, w: 18, d: 8, h: 7, facade: dormF, roof: tileMat, roofH: 2.0, signText: 'SOUTH DORMITORY', signSub: '' })
  hall({ x: 25, z: 25, ry: Math.PI, w: 18, d: 9, h: 8, facade: brickA, roof: slateMat, roofH: 2.4, signText: 'ARTS & HUMANITIES', signSub: '', cols: 4 })
  hall({ x: -36, z: 12.5, ry: Math.PI / 2, w: 11, d: 8, h: 7.5, facade: modernF, flat: true, signText: 'GYMNASIUM', signSub: 'SPORTS HALL' })

  // ---- Lecture rotunda (NE) ----
  {
    const g = new THREE.Group()
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.8, 6.5, 20), stoneF)
    drum.position.y = 3.25; drum.castShadow = true; drum.receiveShadow = true
    g.add(drum)
    const cornice = new THREE.Mesh(new THREE.TorusGeometry(5.65, 0.28, 8, 28), trimStone)
    cornice.rotation.x = Math.PI / 2; cornice.position.y = 6.6; cornice.castShadow = true
    g.add(cornice)
    const cone = new THREE.Mesh(new THREE.ConeGeometry(6.6, 3.0, 20), slateMat)
    cone.position.y = 8.1; cone.castShadow = true
    g.add(cone)
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), copperMat)
    dome.position.y = 9.4; dome.castShadow = true
    g.add(dome)
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.9, 0.2), woodDark)
    door.position.set(0, 1.45, 5.75); g.add(door)
    g.add((() => { const s = signMesh('LECTURE HALL', '', 4.4); s.position.set(0, 4.1, 5.78); return s })())
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      if (Math.abs(Math.sin(a)) < 0.25 && Math.cos(a) > 0) continue // door side
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2), i % 3 === 0 ? winWarm : winDark)
      win.position.set(Math.sin(a) * 5.68, 3.6, Math.cos(a) * 5.68)
      win.rotation.y = a
      g.add(win)
    }
    stepsFront(g, 3.2, 5.8)
    b.add(g, 26, 0, -27, Math.atan2(-26, 27))
    b.collider(26, -27, 12, 12, 6.5)
  }

  // ---- Student Union (SW of south path) ----
  {
    const g = new THREE.Group()
    const body = new THREE.Mesh(new THREE.BoxGeometry(16, 5.2, 9), [stoneF, stoneF, flatRoofMat, flatRoofMat, stoneF, stoneF])
    body.position.y = 2.6; body.castShadow = true; body.receiveShadow = true
    g.add(body)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.3, 9.8), flatRoofMat)
    slab.position.y = 5.35; slab.castShadow = true
    g.add(slab)
    // glass front (local +z, faces north after ry=PI)
    const glass = new THREE.Mesh(new THREE.BoxGeometry(13, 2.8, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x2b3f4a }))
    glass.position.set(0, 1.9, 4.55)
    g.add(glass)
    for (let i = 0; i < 5; i++) {
      const mull = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.8, 0.18), trimStone)
      mull.position.set(-5.2 + i * 2.6, 1.9, 4.58)
      g.add(mull)
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.12, 1.9),
      new THREE.MeshStandardMaterial({ color: 0x6e2a34, roughness: 0.85 }))
    awning.position.set(0, 3.55, 5.3); awning.rotation.x = 0.32; awning.castShadow = true
    g.add(awning)
    const s = signMesh('STUDENT UNION', 'CAFÉ · BOOKSHOP', 7)
    s.position.set(0, 4.18, 4.56); g.add(s)
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.6, 0.16), winDark)
    door.position.set(0, 1.3, 4.6); g.add(door)
    stepsFront(g, 5, 4.6)
    b.add(g, -13, 0, 32, Math.PI)
    b.collider(-13, 32, 16.4, 9.4, 5.2)
  }

  // ---- Fountain plaza centrepiece ----
  const fountainJets = new THREE.Group()
  let fountainWaterMat
  {
    const g = new THREE.Group()
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.3, 5.5, 0.22, 28), trimStone)
    plinth.position.y = 0.11; plinth.receiveShadow = true; plinth.castShadow = true
    g.add(plinth)
    const wallStone = trimStone.clone(); wallStone.side = THREE.DoubleSide
    const basinWall = new THREE.Mesh(new THREE.CylinderGeometry(4.7, 4.9, 0.95, 28, 1, true), wallStone)
    basinWall.position.y = 0.55; basinWall.castShadow = true
    g.add(basinWall)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.7, 0.2, 10, 36), trimStone)
    rim.rotation.x = Math.PI / 2; rim.position.y = 1.02; rim.scale.set(1, 1, 0.6); rim.castShadow = true
    g.add(rim)
    const basinFloor = new THREE.Mesh(new THREE.CircleGeometry(4.65, 28),
      new THREE.MeshStandardMaterial({ color: 0x1d3a4a, roughness: 0.9 }))
    basinFloor.rotation.x = -Math.PI / 2; basinFloor.position.y = 0.28
    g.add(basinFloor)
    fountainWaterMat = new THREE.MeshStandardMaterial({
      color: 0x3d7ea6, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88,
      emissive: 0x2a5a78, emissiveIntensity: 0.35,
    })
    const water = new THREE.Mesh(new THREE.CircleGeometry(4.6, 28), fountainWaterMat)
    water.rotation.x = -Math.PI / 2; water.position.y = 0.8
    g.add(water)
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.6, 1.9, 12), trimStone)
    column.position.y = 1.5; column.castShadow = true
    g.add(column)
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 0.7, 0.38, 16), trimStone)
    bowl.position.y = 2.5; bowl.castShadow = true
    g.add(bowl)
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), bronzeMat)
    finial.position.y = 2.95; finial.castShadow = true
    g.add(finial)
    // rotating jet streams from the upper bowl to the basin
    const jetMat = new THREE.MeshBasicMaterial({ color: 0xcfeaf8, transparent: true, opacity: 0.5 })
    const jetGeo = new THREE.CylinderGeometry(0.045, 0.07, 1, 6)
    jetGeo.rotateX(Math.PI / 2)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const from = new THREE.Vector3(Math.cos(a) * 1.05, 2.55, Math.sin(a) * 1.05)
      const to = new THREE.Vector3(Math.cos(a) * 3.9, 0.85, Math.sin(a) * 3.9)
      const jet = new THREE.Mesh(jetGeo, jetMat)
      jet.position.copy(from).add(to).multiplyScalar(0.5)
      jet.lookAt(to)
      jet.scale.set(1, 1, from.distanceTo(to))
      fountainJets.add(jet)
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), jetMat)
      drop.position.copy(to).setY(1.0)
      fountainJets.add(drop)
    }
    g.add(fountainJets)
    b.add(g, 0, 0, 0)
    b.collider(0, 0, 9.8, 9.8, 1.15)
  }
  b.extras.push((dt, t) => {
    fountainJets.rotation.y = t * 0.35
    if (fountainWaterMat) fountainWaterMat.emissiveIntensity = 0.32 + Math.sin(t * 2.1) * 0.1
  })

  // ---- Founder statue (SE of plaza) ----
  {
    const g = new THREE.Group()
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.1, 1.6), trimStone)
    ped.position.y = 1.05; ped.castShadow = true; ped.receiveShadow = true
    g.add(ped)
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.28, 1.95), trimStone)
    cap.position.y = 2.24; cap.castShadow = true
    g.add(cap)
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.52, 1.5, 10), bronzeMat)
    robe.position.y = 3.1; robe.castShadow = true
    g.add(robe)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.75, 10), bronzeMat)
    torso.position.y = 4.1; torso.castShadow = true
    g.add(torso)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), bronzeMat)
    head.position.y = 4.72; head.castShadow = true
    g.add(head)
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.05, 8), bronzeMat)
    arm.position.set(0.5, 4.55, 0.15); arm.rotation.z = -0.85; arm.rotation.x = -0.35; arm.castShadow = true
    g.add(arm)
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.14), bronzeMat)
    book.position.set(-0.48, 3.95, 0.32); book.rotation.x = -0.3; book.castShadow = true
    g.add(book)
    const bx = 7.5, bz = 13, bry = Math.atan2(-bx, -bz)
    b.add(g, bx, 0, bz, bry)
    b.collider(bx, bz, 2.0, 2.0, 2.3, bry)
  }

  // ---- Basketball court (SE corner) ----
  {
    const courtMat = new THREE.MeshStandardMaterial({ map: TX.asphaltTexture(4, 3), roughness: 0.95, color: 0xb9b2a4 })
    const slab = new THREE.Mesh(new THREE.BoxGeometry(16, 0.14, 9), courtMat)
    slab.position.set(30, 0.07, 37); slab.receiveShadow = true
    b.group.add(slab)
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.8 })
    const centre = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 9), lineMat)
    centre.position.set(30, 0.16, 37); b.group.add(centre)
    const circ = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.07, 6, 28), lineMat)
    circ.rotation.x = Math.PI / 2; circ.position.set(30, 0.16, 37); b.group.add(circ)
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a3f42, roughness: 0.6, metalness: 0.6 })
    for (const s of [-1, 1]) {
      const hg = new THREE.Group()
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 3.9, 10), poleMat)
      pole.position.y = 1.95; pole.castShadow = true
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 1.9),
        new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.5 }))
      board.position.set(-s * 0.55, 3.35, 0); board.castShadow = true
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 18),
        new THREE.MeshStandardMaterial({ color: 0xc2541e, roughness: 0.5, metalness: 0.6 }))
      rim.rotation.x = Math.PI / 2; rim.position.set(-s * 1.0, 3.0, 0)
      const net = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.45, 10, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, wireframe: true }))
      net.rotation.x = Math.PI; net.position.set(-s * 1.0, 2.72, 0)
      hg.add(pole, board, rim, net)
      b.add(hg, 30 + s * 7.4, 0, 37)
      b.collider(30 + s * 7.4, 37, 0.35, 0.35, 3.9)
    }
  }

  // ---- Trees (autumn), benches, lamps, hedges, beds ----
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1 })
  const foliageMats = [0xb55a28, 0xc97c2e, 0xa83e22, 0xd29a35, 0x8f6a28, 0xa85a30]
    .map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }))
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x2a4430, roughness: 1, flatShading: true })
  const swayList = []
  function autumnTree(x, z, s = 1, collide = true) {
    const g = new THREE.Group()
    const trunkH = 2.6 * s
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.3 * s, trunkH, 8), barkMat)
    trunk.position.y = trunkH / 2; trunk.castShadow = true
    g.add(trunk)
    for (let i = 0; i < 3; i++) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * s, 0.09 * s, 1.5 * s, 6), barkMat)
      br.position.set((b.rnd() - 0.5) * 0.5, trunkH * 0.82, (b.rnd() - 0.5) * 0.5)
      br.rotation.set((b.rnd() - 0.5) * 1.6, b.rnd() * 6.28, 0.7 + b.rnd() * 0.7)
      br.castShadow = true
      g.add(br)
    }
    const nf = 3 + (b.rnd() * 3 | 0)
    for (let i = 0; i < nf; i++) {
      const r = (0.95 + b.rnd() * 0.6) * s
      const fol = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), foliageMats[(b.rnd() * foliageMats.length) | 0])
      fol.position.set((b.rnd() - 0.5) * 1.7 * s, trunkH + (0.65 + b.rnd() * 1.25) * s, (b.rnd() - 0.5) * 1.7 * s)
      fol.scale.y = 0.82
      fol.castShadow = true
      g.add(fol)
      swayList.push({ m: fol, ph: b.rnd() * 6.28 })
    }
    b.add(g, x, 0, z, b.rnd() * Math.PI * 2)
    if (collide) b.collider(x, z, 0.7 * s, 0.7 * s, 4.5 * s)
  }
  function pineTree(x, z, s = 1, collide = true) {
    const g = new THREE.Group()
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.26 * s, 2.2 * s, 8), barkMat)
    trunk.position.y = 1.1 * s; trunk.castShadow = true
    g.add(trunk)
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry((2.2 - i * 0.55) * s, 2.6 * s, 9), pineMat)
      cone.position.y = (2.6 + i * 1.6) * s; cone.castShadow = true
      g.add(cone)
    }
    b.add(g, x, 0, z, b.rnd() * Math.PI * 2)
    if (collide) b.collider(x, z, 0.65 * s, 0.65 * s, 6 * s)
  }
  // keep random trees out of building fronts / forecourts / entrances
  const treeZones = [
    { x1: -22, x2: -12.5, z1: -19, z2: 7 },   // library front + flag poles
    { x1: 12.5, x2: 22.5, z1: -17, z2: 4 },   // science block front
    { x1: -13, x2: 13, z1: -27, z2: -19 },    // clock hall forecourt
    { x1: 19, x2: 33, z1: -34, z2: -20 },     // rotunda surroundings
    { x1: -22, x2: -4, z1: 23, z2: 27.5 },    // student union terrace
    { x1: -35, x2: -16, z1: -25, z2: -21 },   // north dorm front
    { x1: -35, x2: -17, z1: 15.5, z2: 18 },   // south dorm front
    { x1: 15, x2: 35, z1: 18, z2: 20.5 },     // arts hall front
  ]
  function spotClear(x, z, pad) {
    if (Math.abs(x) < 3.8 || Math.abs(z) < 3.8) return false
    if (Math.hypot(x, z) < 12) return false
    for (const zn of treeZones) {
      if (x > zn.x1 - pad && x < zn.x2 + pad && z > zn.z1 - pad && z < zn.z2 + pad) return false
    }
    for (const c of b.colliders) {
      if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) return false
    }
    return true
  }
  {
    let placed = 0, tries = 0
    while (placed < 24 && tries < 600) {
      tries++
      const x = (b.rnd() - 0.5) * 84, z = (b.rnd() - 0.5) * 84
      if (!spotClear(x, z, 1.6)) continue
      if (b.rnd() > 0.28) autumnTree(x, z, 0.85 + b.rnd() * 0.4)
      else pineTree(x, z, 0.9 + b.rnd() * 0.45)
      placed++
    }
    // a few deliberate shade trees over the south path benches
    for (const [x, z] of [[-6.5, 18], [6.5, 18], [-6.5, 30], [6.5, 30], [-18, 12], [16, -18]]) autumnTree(x, z, 0.95)
  }
  b.extras.push((dt, t) => {
    for (const s of swayList) s.m.rotation.z = Math.sin(t * 1.25 + s.ph) * 0.028
  })
  // falling autumn leaves
  {
    const N = 130
    const pos = new Float32Array(N * 3)
    const seedArr = []
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (b.rnd() - 0.5) * 84
      pos[i * 3 + 1] = b.rnd() * 12
      pos[i * 3 + 2] = (b.rnd() - 0.5) * 84
      seedArr.push(b.rnd() * 6.28)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const leaves = new THREE.Points(geo, new THREE.PointsMaterial({
      map: TX.glowTexture('rgba(255,190,100,1)', 'rgba(255,150,50,0)'),
      color: 0xffffff, size: 0.24, transparent: true, opacity: 0.95, depthWrite: false,
    }))
    leaves.frustumCulled = false
    leaves.userData.noShoot = true
    b.group.add(leaves)
    b.extras.push((dt, t) => {
      for (let i = 0; i < N; i++) {
        pos[i * 3 + 1] -= dt * (0.55 + (i % 5) * 0.13)
        pos[i * 3] += Math.sin(t * 1.8 + seedArr[i]) * dt * 0.7
        pos[i * 3 + 2] += Math.cos(t * 1.4 + seedArr[i]) * dt * 0.4
        if (pos[i * 3 + 1] < 0.15) {
          pos[i * 3] = (Math.random() - 0.5) * 84
          pos[i * 3 + 1] = 9 + Math.random() * 4
          pos[i * 3 + 2] = (Math.random() - 0.5) * 84
        }
      }
      geo.attributes.position.needsUpdate = true
    })
  }

  function bench(x, z, ry) {
    const g = new THREE.Group()
    const seatMat = woodDark
    for (let i = 0; i < 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.07, 0.16), seatMat)
      slat.position.set(0, 0.48, -0.18 + i * 0.19); slat.castShadow = true
      g.add(slat)
    }
    for (let i = 0; i < 2; i++) {
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.15, 0.06), seatMat)
      back.position.set(0, 0.78 + i * 0.24, -0.3 - i * 0.05)
      back.rotation.x = -0.18; back.castShadow = true
      g.add(back)
    }
    const legMat = new THREE.MeshStandardMaterial({ color: 0x24282a, roughness: 0.6, metalness: 0.6 })
    for (const s of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.55), legMat)
      leg.position.set(s, 0.24, 0)
      g.add(leg)
    }
    b.add(g, x, 0, z, ry)
    b.collider(x, z, 2.3, 0.75, 0.55, ry)
  }
  // plaza benches facing the fountain
  for (const a of [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4]) {
    const bx = Math.sin(a) * 8.2, bz = Math.cos(a) * 8.2
    bench(bx, bz, Math.atan2(-bx, -bz))
  }
  bench(-3.6, 14, Math.PI / 2); bench(3.6, 14, -Math.PI / 2)
  bench(-3.6, 26, Math.PI / 2); bench(3.6, 26, -Math.PI / 2)
  bench(-14, -3.6, 0); bench(14, 3.6, Math.PI)
  bench(-24.5, 14, Math.PI / 2); bench(24.5, -16, -Math.PI / 2)

  function lampPost(x, z) {
    const g = new THREE.Group()
    const iron = new THREE.MeshStandardMaterial({ color: 0x232b26, roughness: 0.55, metalness: 0.6 })
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 3.7, 10), iron)
    pole.position.y = 1.85; pole.castShadow = true
    g.add(pole)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.18, 10), iron)
    collar.position.y = 3.35
    g.add(collar)
    const lampGlass = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xffe0ae, emissive: 0xffc478, emissiveIntensity: 0.55, roughness: 0.4 }))
    lampGlass.position.y = 3.85
    g.add(lampGlass)
    const capTop = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.3, 4), iron)
    capTop.position.y = 4.22; capTop.rotation.y = Math.PI / 4; capTop.castShadow = true
    g.add(capTop)
    b.add(g, x, 0, z)
    b.collider(x, z, 0.32, 0.32, 3.9)
  }
  for (const z of [-26, -14, 14, 26]) { lampPost(-3.4, z); lampPost(3.4, z) }
  for (const x of [-26, -14, 14, 26]) { lampPost(x, -3.4); lampPost(x, 3.4) }
  lampPost(-8.5, -8.5); lampPost(8.5, 8.5); lampPost(-20, 40); lampPost(20, 40)

  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x33482c, roughness: 1, flatShading: true })
  function hedge(x, z, len, ry) {
    const g = new THREE.Group()
    const nSeg = Math.max(2, Math.round(len / 2.4))
    for (let i = 0; i < nSeg; i++) {
      const seg = new THREE.Mesh(new THREE.SphereGeometry(1.25, 10, 8), hedgeMat)
      seg.scale.set(1, 0.42, 0.42)
      seg.position.set(-len / 2 + (i + 0.5) * (len / nSeg), 0.52, 0)
      seg.castShadow = true; seg.receiveShadow = true
      g.add(seg)
    }
    b.add(g, x, 0, z, ry)
    b.collider(x, z, len, 1.0, 1.0, ry)
  }
  hedge(-7.5, -25.2, 9, 0); hedge(7.5, -25.2, 9, 0)
  hedge(-20.6, -13, 9, Math.PI / 2); hedge(-20.6, 1, 9, Math.PI / 2)
  hedge(20.6, -13, 9, Math.PI / 2); hedge(20.6, 1, 9, Math.PI / 2)
  hedge(-25, -23.5, 12, 0)
  hedge(25, -19.5, 10, 0)
  hedge(-26, 17.2, 12, 0)
  hedge(25, 19.8, 12, 0)
  hedge(-19.5, 26.8, 4.5, 0); hedge(-6.5, 26.8, 4.5, 0)

  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3a2e20, roughness: 1 })
  const petalMats = [0xc23a5a, 0xe8b13c, 0xd96a2e, 0xe8e0d0].map((c) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }))
  function flowerBed(x, z, len, ry) {
    const g = new THREE.Group()
    const soil = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 1.1), soilMat)
    soil.position.y = 0.11; soil.receiveShadow = true
    g.add(soil)
    const n = Math.floor(len * 2.2)
    for (let i = 0; i < n; i++) {
      const fx = -len / 2 + (i / Math.max(1, n - 1)) * len + (b.rnd() - 0.5) * 0.3
      const fz = (b.rnd() - 0.5) * 0.7
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16 + b.rnd() * 0.1, 0), hedgeMat)
      bush.position.set(fx, 0.32, fz)
      g.add(bush)
      if (b.rnd() > 0.45) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), petalMats[(b.rnd() * petalMats.length) | 0])
        fl.position.set(fx, 0.48, fz)
        g.add(fl)
      }
    }
    b.add(g, x, 0, z, ry)
  }
  flowerBed(-3.9, 33, 7, Math.PI / 2); flowerBed(3.9, 33, 7, Math.PI / 2)
  flowerBed(-3.9, -20, 7, Math.PI / 2); flowerBed(3.9, -20, 7, Math.PI / 2)
  flowerBed(-12, -25.2, 8, 0); flowerBed(12, -25.2, 8, 0)

  // flag poles in front of the library
  const flags = []
  {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.35, metalness: 0.8 })
    const flagCols = [0x6e2a34, 0xd8b94a, 0xe8e2d2]
    ;[-12, -6, 0].forEach((fz, idx) => {
      const fx = -19.3
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 7.2, 10), poleMat)
      pole.position.set(fx, 3.6, fz); pole.castShadow = true
      b.group.add(pole)
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), goldMat)
      ball.position.set(fx, 7.3, fz)
      b.group.add(ball)
      const flagGeo = new THREE.PlaneGeometry(1.9, 1.15, 6, 1)
      flagGeo.translate(0.95, 0, 0)
      const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({
        color: flagCols[idx], roughness: 0.9, side: THREE.DoubleSide,
      }))
      flag.position.set(fx, 6.55, fz)
      flag.castShadow = true
      b.group.add(flag)
      flags.push({ mesh: flag, ph: idx * 2.1 })
      b.collider(fx, fz, 0.3, 0.3, 7.2)
    })
    b.extras.push((dt, t) => {
      for (const f of flags) {
        // flags stream northward (broad-side to viewers on the quad)
        f.mesh.rotation.y = Math.PI / 2 + Math.sin(t * 1.6 + f.ph) * 0.42 - 0.15
        const pos = f.mesh.geometry.attributes.position
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i)
          pos.setZ(i, Math.sin(t * 5 + f.ph + vx * 2.4) * 0.09 * (vx / 1.9))
        }
        pos.needsUpdate = true
      }
    })
  }

  // notice board near the union + café tables with umbrellas
  {
    const g = new THREE.Group()
    for (const s of [-1.1, 1.1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.0, 0.12), woodDark)
      post.position.set(s, 1.0, 0); post.castShadow = true
      g.add(post)
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.5, 0.1), woodDark)
    board.position.y = 1.55; board.castShadow = true
    g.add(board)
    const poster1 = signMesh('CAMPUS FEST', 'SAT · QUAD', 1.1, '#7a2a20', '#f2e2c0')
    poster1.position.set(-0.65, 1.55, 0.07); g.add(poster1)
    const poster2 = signMesh('EXAM WEEK', 'LIBRARY 24H', 1.1, '#24344a', '#dfe8f2')
    poster2.position.set(0.65, 1.55, 0.07); g.add(poster2)
    const roofCap = prismRoof(3.2, 0.7, 0.5, tileMat)
    roofCap.rotation.y = Math.PI / 2; roofCap.position.y = 2.32
    g.add(roofCap)
    b.add(g, -6.5, 0, 25.4, Math.PI)
    b.collider(-6.5, 25.4, 3.0, 0.5, 2.0, Math.PI)
  }
  function cafeSet(x, z) {
    const g = new THREE.Group()
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.06, 16),
      new THREE.MeshStandardMaterial({ color: 0xe6e0d0, roughness: 0.5 }))
    top.position.y = 0.74; top.castShadow = true
    g.add(top)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 8),
      new THREE.MeshStandardMaterial({ color: 0x3a3f42, roughness: 0.5, metalness: 0.6 }))
    pole.position.y = 1.05
    g.add(pole)
    const umb = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.55, 12),
      new THREE.MeshStandardMaterial({ color: 0x6e2a34, roughness: 0.9 }))
    umb.position.y = 2.15; umb.castShadow = true
    g.add(umb)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4
      const chair = new THREE.Group()
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.42), woodDark)
      seat.position.y = 0.45; seat.castShadow = true
      chair.add(seat)
      const backr = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.5, 0.06), woodDark)
      backr.position.set(0, 0.78, -0.2); backr.rotation.x = -0.15; backr.castShadow = true
      chair.add(backr)
      const legMat2 = new THREE.MeshStandardMaterial({ color: 0x2c2c2c, roughness: 0.6, metalness: 0.5 })
      for (const [lx, lz] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 6), legMat2)
        leg.position.set(lx, 0.22, lz)
        chair.add(leg)
      }
      chair.position.set(Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05)
      chair.rotation.y = -a + Math.PI / 2
      g.add(chair)
    }
    b.add(g, x, 0, z, b.rnd() * 6.28)
    b.collider(x, z, 1.6, 1.6, 0.8)
  }
  cafeSet(-20, 26.8); cafeSet(-6, 26.8); cafeSet(-13, 24.2); cafeSet(-22.5, 30)

  // bicycle rack + bikes by the union
  {
    const g = new THREE.Group()
    const rackMat = new THREE.MeshStandardMaterial({ color: 0x8a9094, roughness: 0.35, metalness: 0.85 })
    for (let i = 0; i < 4; i++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 16, Math.PI), rackMat)
      arc.rotation.y = Math.PI / 2
      arc.position.set(0, 0, -1.8 + i * 1.2)
      arc.castShadow = true
      g.add(arc)
    }
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.9 })
    function bike(bx, bz, color) {
      const bg = new THREE.Group()
      const frameMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.6 })
      for (const s of [-0.52, 0.52]) {
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 8, 20), tireMat)
        wheel.rotation.y = Math.PI / 2
        wheel.position.set(0, 0.33, s)
        bg.add(wheel)
      }
      const topTube = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.85), frameMat)
      topTube.position.set(0, 0.78, -0.05)
      const downTube = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.95), frameMat)
      downTube.position.set(0, 0.52, 0.08); downTube.rotation.x = 0.6
      const seatPost = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.35, 0.045), frameMat)
      seatPost.position.set(0, 0.72, -0.42); seatPost.rotation.x = 0.25
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.3), tireMat)
      seat.position.set(0, 0.88, -0.46)
      const bars = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.04), tireMat)
      bars.position.set(0, 0.92, 0.5)
      bg.add(topTube, downTube, seatPost, seat, bars)
      bg.position.set(bx, 0, bz)
      bg.rotation.y = Math.PI / 2 + (b.rnd() - 0.5) * 0.15
      bg.rotation.z = (b.rnd() - 0.5) * 0.08
      g.add(bg)
    }
    bike(0.32, -1.2, 0x2a5a8a); bike(-0.1, 0.6, 0xa83226); bike(0.3, 1.9, 0x3a7a44)
    b.add(g, -3.2, 0, 30, 0)
    b.collider(-3.2, 30, 1.3, 4.6, 1.0)
  }

  // ---- perimeter wall + gates ----
  {
    const wallMat = new THREE.MeshStandardMaterial({ map: TX.brickTexture(505), roughness: 0.95 })
    function wallSeg(cx, cz, len, ry) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 1.05, 0.45), wallMat)
      wall.position.set(cx, 0.53, cz); wall.rotation.y = ry
      wall.castShadow = true; wall.receiveShadow = true
      b.group.add(wall)
      const cap = new THREE.Mesh(new THREE.BoxGeometry(len, 0.13, 0.62), trimStone)
      cap.position.set(cx, 1.12, cz); cap.rotation.y = ry
      cap.castShadow = true
      b.group.add(cap)
      b.collider(cx, cz, len, 0.55, 1.2, ry)
    }
    const W = BOUND + 1.5
    wallSeg(-24.75, -W, 42, 0); wallSeg(24.75, -W, 42, 0)
    wallSeg(-24.75, W, 42, 0); wallSeg(24.75, W, 42, 0)
    wallSeg(-W, -24.75, 42, Math.PI / 2); wallSeg(-W, 24.75, 42, Math.PI / 2)
    wallSeg(W, -24.75, 42, Math.PI / 2); wallSeg(W, 24.75, 42, Math.PI / 2)
    // gate pillars (all four entrances)
    const gatePillars = [[-3.4, W], [3.4, W], [-3.4, -W], [3.4, -W], [-W, -3.4], [-W, 3.4], [W, -3.4], [W, 3.4]]
    for (const [px, pz] of gatePillars) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.5, 1.1), trimStone)
      pil.position.set(px, 1.25, pz); pil.castShadow = true; pil.receiveShadow = true
      b.group.add(pil)
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), trimStone)
      ball.position.set(px, 2.75, pz); ball.castShadow = true
      b.group.add(ball)
      b.collider(px, pz, 1.2, 1.2, 2.5)
    }
    // main south entrance beam + university sign
    const beam = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.55, 0.7), trimStone)
    beam.position.set(0, 4.5, W - 1.3); beam.castShadow = true
    b.group.add(beam)
    const s = signMesh('WESTFIELD UNIVERSITY', 'EST · 1892', 7.4, '#33302a', '#e8d9ae')
    s.position.set(0, 4.5, W - 0.92)
    b.group.add(s)
    const sBack = signMesh('WESTFIELD UNIVERSITY', 'EST · 1892', 7.4, '#33302a', '#e8d9ae')
    sBack.rotation.y = Math.PI
    sBack.position.set(0, 4.5, W - 1.68)
    b.group.add(sBack)
  }

  // outside scenery: parkland trees + neighbouring blocks
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + b.rnd() * 0.15
    const dist = 56 + b.rnd() * 26
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist
    if (b.rnd() > 0.35) autumnTree(x, z, 1.3 + b.rnd() * 0.8, false)
    else pineTree(x, z, 1.3 + b.rnd() * 0.7, false)
  }
  {
    const outMats = [brickA, modernF, stoneF]
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.35
      const dist = 98 + b.rnd() * 34
      const w = 16 + b.rnd() * 14, hgt = 10 + b.rnd() * 14
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, 12),
        [outMats[i % 3], outMats[i % 3], flatRoofMat, flatRoofMat, outMats[i % 3], outMats[i % 3]])
      m.position.set(Math.cos(a) * dist, hgt / 2, Math.sin(a) * dist)
      m.rotation.y = b.rnd() * Math.PI
      m.castShadow = false
      m.userData.noShoot = true
      b.group.add(m)
    }
  }

  b.spawnPoints = [
    [0, -42], [0, 42], [-42, 0], [42, 0],
    [-40, -40], [40, -40], [-40, 40], [41, 41],
    [-42, -18], [42, 18], [-18, -42], [20, 42],
  ]
  const res = b.finish()
  res.bounds = { minX: -BOUND, maxX: BOUND, minZ: -BOUND, maxZ: BOUND }
  res.playerSpawn = { x: 0, z: 40, yaw: 0 }
  res.flashlightDefault = false
  res.exposure = 1.1
  return res
}

export const MAP_SCALE = 1.35

function scaleMapWorld(res, S) {
  res.group.scale.setScalar(S)
  for (const c of res.colliders) {
    c.minX *= S; c.maxX *= S; c.minZ *= S; c.maxZ *= S
    if (c.top !== undefined) c.top *= S
  }
  for (const p of res.spawnPoints) { p.x *= S; p.z *= S }
  const bd = res.bounds
  bd.minX *= S; bd.maxX *= S; bd.minZ *= S; bd.maxZ *= S
  res.playerSpawn.x *= S; res.playerSpawn.z *= S
  return res
}

export function buildMap(scene, id) {
  let res
  if (id === 'military') res = buildMilitary(scene)
  else if (id === 'campus') res = buildCampus(scene)
  else if (id === 'graveyard') res = buildGraveyard(scene)
  else res = buildCity(scene)
  scaleMapWorld(res, MAP_SCALE)
  // widen shadow frustums to cover the enlarged worlds
  scene.traverse((o) => {
    if (o.isDirectionalLight && o.shadow && o.shadow.camera) {
      const cam = o.shadow.camera
      cam.left *= MAP_SCALE; cam.right *= MAP_SCALE
      cam.top *= MAP_SCALE; cam.bottom *= MAP_SCALE
      cam.far *= MAP_SCALE
      cam.updateProjectionMatrix()
    }
  })
  return res
}
