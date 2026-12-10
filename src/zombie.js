// Humanoid zombies with articulated bodies animated by code.
// - Head: sphere with the uploaded face photo wrapped around it
//   (see makeHeadTexture in faces.js), plus hair cap, ears and nose.
// - Body: tapered torso, spherical joints, cylindrical limbs, hands with
//   fingers. Each face slot can carry an "outfit" generated from a full
//   photo (shirt/pants textures + sampled colours from faces.js).
import * as THREE from 'three'
import { makeHeadTexture, makeOutfitTextures } from './faces.js'

// Shared geometries (created once, reused by every zombie).
const GEO = {
  ball: new THREE.SphereGeometry(1, 14, 10),
  torso: new THREE.CylinderGeometry(0.205, 0.165, 0.56, 14),
  neck: new THREE.CylinderGeometry(0.055, 0.072, 0.16, 10),
  headBall: new THREE.SphereGeometry(0.165, 28, 20),
  ear: new THREE.SphereGeometry(0.045, 10, 8),
  upperArm: new THREE.CylinderGeometry(0.064, 0.052, 0.32, 10),
  foreArm: new THREE.CylinderGeometry(0.052, 0.040, 0.30, 10),
  thigh: new THREE.CylinderGeometry(0.098, 0.075, 0.46, 12),
  shin: new THREE.CylinderGeometry(0.072, 0.050, 0.42, 12),
  finger: new THREE.CapsuleGeometry(0.011, 0.055, 3, 6),
}

const SKIN_TONES = [0xaab38c, 0x9fa686, 0xb8a888, 0x8f9c84, 0xc0aa90, 0x9aa492]
const SHIRT_TONES = [0x6f6455, 0x5d6660, 0x7c5a4e, 0x526276, 0x776551, 0x655e52, 0x55634e]
const PANTS_TONES = [0x4a464c, 0x554e42, 0x444c58, 0x5d5040]
const HAIR_TONES = [0x241d16, 0x1c1c20, 0x8a8578, 0x4a3421, 0x6e6a62]

const zombieMat = (c, roughness) => new THREE.MeshStandardMaterial({
  color: c, roughness, emissive: c, emissiveIntensity: 0.14,
})
const skinMats = SKIN_TONES.map((c) => zombieMat(c, 0.95))
const shirtMats = SHIRT_TONES.map((c) => zombieMat(c, 0.98))
const pantsMats = PANTS_TONES.map((c) => zombieMat(c, 0.98))
const hairMats = HAIR_TONES.map((c) => {
  const m = zombieMat(c, 1)
  m.side = THREE.DoubleSide
  return m
})
// Procedural cloth textures for non-custom zombies (faded plain/plaid/stripe
// shirts, denim pants) so fabrics read as fabric instead of flat colour.
function clothTexture(hex, pattern, seed) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')
  x.fillStyle = '#' + hex.toString(16).padStart(6, '0')
  x.fillRect(0, 0, 256, 256)
  let s = seed * 7919 + 13
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
  for (let i = 0; i < 2200; i++) {
    x.fillStyle = rnd() > 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.05)'
    x.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2)
  }
  if (pattern === 'stripe') {
    for (let y = 0; y < 256; y += 30) {
      x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(0, y, 256, 8)
      x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(0, y + 8, 256, 3)
    }
  } else if (pattern === 'plaid') {
    for (let i = 0; i < 256; i += 42) {
      x.fillStyle = 'rgba(0,0,0,0.15)'; x.fillRect(i, 0, 11, 256); x.fillRect(0, i, 256, 11)
      x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(i + 11, 0, 3, 256); x.fillRect(0, i + 11, 256, 3)
    }
  } else if (pattern === 'denim') {
    x.fillStyle = 'rgba(255,255,255,0.10)'; x.fillRect(0, 0, 256, 40)
    x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 3
    for (const lx of [58, 128, 198]) { x.beginPath(); x.moveTo(lx, 0); x.lineTo(lx, 256); x.stroke() }
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(0, 232, 256, 24)
  }
  // stains + grime
  for (let i = 0; i < 14; i++) {
    x.fillStyle = `rgba(20,16,10,${0.05 + rnd() * 0.09})`
    x.beginPath()
    x.ellipse(rnd() * 256, rnd() * 256, 8 + rnd() * 30, 6 + rnd() * 20, rnd() * 3, 0, Math.PI * 2)
    x.fill()
  }
  const gr = x.createLinearGradient(0, 190, 0, 256)
  gr.addColorStop(0, 'rgba(15,12,8,0)'); gr.addColorStop(1, 'rgba(15,12,8,0.4)')
  x.fillStyle = gr; x.fillRect(0, 190, 256, 66)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}
const shirtTexMats = SHIRT_TONES.map((c, i) => {
  const tex = clothTexture(c, ['plain', 'plaid', 'stripe'][i % 3], i + 11)
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, emissive: 0x555555, emissiveMap: tex, emissiveIntensity: 0.22 })
})
const pantsTexMats = PANTS_TONES.map((c, i) => {
  const tex = clothTexture(c, 'denim', i + 31)
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.98, emissive: 0x444444, emissiveMap: tex, emissiveIntensity: 0.2 })
})

const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 1 })
const woundMat = new THREE.MeshStandardMaterial({ color: 0x5c1410, roughness: 1 })

// --- Face materials: one spherical head material per slot -------------------
let faceMaterials = []
export function setFaceTextures(textures) {
  for (const m of faceMaterials) { if (m.map) m.map.dispose(); m.dispose() }
  faceMaterials = textures.map((tex, idx) => {
    const headTex = makeHeadTexture(tex.image || null, idx)
    return new THREE.MeshStandardMaterial({
      map: headTex, roughness: 0.78, metalness: 0,
      emissive: 0x777777, emissiveMap: headTex, emissiveIntensity: 0.22,
    })
  })
}
export function getFaceMaterials() { return faceMaterials }

// --- Per-slot outfits generated from uploaded full-body photos --------------
const slotOutfits = [null, null, null, null, null, null]
export function setSlotOutfit(slot, data) {
  if (slot < 0 || slot >= slotOutfits.length) return
  if (!data) { slotOutfits[slot] = null; return }
  const { sourceCanvas, colors } = data
  const { shirtTexture, pantsTexture } = makeOutfitTextures(sourceCanvas, colors)
  const rgb = (a) => `rgb(${a[0]},${a[1]},${a[2]})`
  const shirtMat = new THREE.MeshStandardMaterial({
    map: shirtTexture, roughness: 0.92,
    emissive: 0x555555, emissiveMap: shirtTexture, emissiveIntensity: 0.35,
  })
  const pantsMat = new THREE.MeshStandardMaterial({
    map: pantsTexture, roughness: 0.95,
    emissive: 0x444444, emissiveMap: pantsTexture, emissiveIntensity: 0.3,
  })
  const hairMat = zombieMat(rgb(colors.hair), 1)
  hairMat.side = THREE.DoubleSide
  slotOutfits[slot] = {
    shirtMat, pantsMat, colors,
    shirtSolid: zombieMat(rgb(colors.shirt), 0.95),
    pantsSolid: zombieMat(rgb(colors.pants), 0.98),
    skinMat: zombieMat(rgb(colors.skin), 0.95),
    hairMat,
  }
}
export function getSlotOutfit(slot) { return slotOutfits[slot] || null }

function pick(arr) { return arr[(Math.random() * arr.length) | 0] }
const ball = (mat, sx, sy, sz, x = 0, y = 0, z = 0, cast = true) => {
  const m = new THREE.Mesh(GEO.ball, mat)
  m.scale.set(sx, sy, sz); m.position.set(x, y, z)
  m.castShadow = cast
  return m
}

export const ZOMBIE_TYPES = {
  walker: { hp: 100, speed: 2.3, scale: 0.96, damage: 16, score: 100, reach: 1.8 },
  runner: { hp: 75, speed: 4.6, scale: 0.92, damage: 14, score: 150, reach: 1.85 },
  brute: { hp: 560, speed: 1.8, scale: 1.42, damage: 38, score: 350, reach: 2.4 },
  crawler: { hp: 60, speed: 3.3, scale: 0.78, damage: 12, score: 150, reach: 1.6 },
}

// ---------------------------------------------------------------------------
// Navigation: grid A* over the map colliders (nav grid built in main.js and
// attached as colliders.navGrid), line-of-sight sampling, and point blocking.
// ---------------------------------------------------------------------------
function pointBlocked(x, z, colliders, pad, topMin = 0.65) {
  for (const c of colliders) {
    if (c.top !== undefined && c.top <= topMin) continue
    if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) return true
  }
  return false
}
function lineBlocked(x1, z1, x2, z2, colliders, pad = 0.45) {
  const dx = x2 - x1, dz = z2 - z1
  const dist = Math.hypot(dx, dz)
  const steps = Math.max(1, Math.ceil(dist / 0.6))
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    if (pointBlocked(x1 + dx * t, z1 + dz * t, colliders, pad, 1.0)) return true
  }
  return false
}
export function hasLOS(x1, z1, x2, z2, colliders) {
  return !lineBlocked(x1, z1, x2, z2, colliders, 0.4)
}

function findPath(nav, sx, sz, gx, gz) {
  if (!nav) return null
  const { cell, minX, minZ, cols, rows, blocked } = nav
  const clampCell = (x, z) => [
    Math.max(0, Math.min(cols - 1, Math.floor((x - minX) / cell))),
    Math.max(0, Math.min(rows - 1, Math.floor((z - minZ) / cell))),
  ]
  const freeNear = (cx, cz) => {
    if (!blocked[cz * cols + cx]) return cz * cols + cx
    for (let r = 1; r <= 3; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        const nx = cx + dx, nz = cz + dy
        if (nx >= 0 && nz >= 0 && nx < cols && nz < rows && !blocked[nz * cols + nx]) return nz * cols + nx
      }
    }
    return -1
  }
  const [scx, scz] = clampCell(sx, sz)
  const [gcx, gcz] = clampCell(gx, gz)
  const start = freeNear(scx, scz)
  const goal = freeNear(gcx, gcz)
  if (start < 0 || goal < 0) return null
  const N = cols * rows
  const gScore = new Float32Array(N).fill(Infinity)
  const came = new Int32Array(N).fill(-1)
  const closed = new Uint8Array(N)
  const goalX = goal % cols, goalZ = (goal / cols) | 0
  const heur = (idx) => Math.hypot((idx % cols) - goalX, ((idx / cols) | 0) - goalZ)
  const heapF = [], heapI = []
  const hpush = (f, i) => {
    heapF.push(f); heapI.push(i)
    let c = heapF.length - 1
    while (c > 0) {
      const p = (c - 1) >> 1
      if (heapF[p] <= heapF[c]) break
      ;[heapF[p], heapF[c]] = [heapF[c], heapF[p]]
      ;[heapI[p], heapI[c]] = [heapI[c], heapI[p]]
      c = p
    }
  }
  const hpop = () => {
    const topI = heapI[0]
    const lf = heapF.pop(), li = heapI.pop()
    if (heapF.length) {
      heapF[0] = lf; heapI[0] = li
      let c = 0
      for (;;) {
        const l = c * 2 + 1, r = l + 1
        let m = c
        if (l < heapF.length && heapF[l] < heapF[m]) m = l
        if (r < heapF.length && heapF[r] < heapF[m]) m = r
        if (m === c) break
        ;[heapF[m], heapF[c]] = [heapF[c], heapF[m]]
        ;[heapI[m], heapI[c]] = [heapI[c], heapI[m]]
        c = m
      }
    }
    return topI
  }
  gScore[start] = 0
  hpush(heur(start), start)
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]]
  let expansions = 0, found = false
  while (heapF.length) {
    const cur = hpop()
    if (closed[cur]) continue
    closed[cur] = 1
    if (cur === goal) { found = true; break }
    if (++expansions > 12000) break
    const cx = cur % cols, cz = (cur / cols) | 0
    for (const [dx, dz, cost] of DIRS) {
      const nx = cx + dx, nz = cz + dz
      if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue
      const ni = nz * cols + nx
      if (blocked[ni] || closed[ni]) continue
      if (dx && dz && (blocked[cz * cols + nx] || blocked[nz * cols + cx])) continue
      const tg = gScore[cur] + cost
      if (tg < gScore[ni]) {
        gScore[ni] = tg; came[ni] = cur
        hpush(tg + heur(ni) * 1.12, ni)
      }
    }
  }
  if (!found) return null
  const cells = []
  let cur = goal
  while (cur !== -1) { cells.push(cur); cur = came[cur] }
  cells.reverse()
  const pts = cells.map((idx) => new THREE.Vector3(
    minX + ((idx % cols) + 0.5) * cell, 0,
    minZ + (((idx / cols) | 0) + 0.5) * cell,
  ))
  pts.push(new THREE.Vector3(gx, 0, gz))
  return pts
}

// Find a hidden relocation spot near the player: clear of colliders and
// (first pass) out of the player's line of sight, so the zombie simply
// arrives from cover instead of popping in visibly.
function findHiddenSpawnNear(playerPos, colliders) {
  const nav = colliders.navGrid
  const candidates = []
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2
    const dist = 10 + Math.random() * 9
    let x = playerPos.x + Math.cos(a) * dist
    let z = playerPos.z + Math.sin(a) * dist
    if (nav) {
      x = Math.max(nav.minX + 2, Math.min(nav.minX + nav.cols * nav.cell - 2, x))
      z = Math.max(nav.minZ + 2, Math.min(nav.minZ + nav.rows * nav.cell - 2, z))
    }
    if (pointBlocked(x, z, colliders, 0.8)) continue
    const spot = new THREE.Vector3(x, 0, z)
    candidates.push(spot)
    if (!hasLOS(x, z, playerPos.x, playerPos.z, colliders)) return spot
  }
  if (candidates.length) {
    candidates.sort((p, q) => {
      const dp = Math.hypot(p.x - playerPos.x, p.z - playerPos.z)
      const dq = Math.hypot(q.x - playerPos.x, q.z - playerPos.z)
      return dq - dp
    })
    return candidates[0]
  }
  return null
}

let nextId = 1

export class Zombie {
  constructor(type) {
    this.id = nextId++
    this.type = type
    const def = ZOMBIE_TYPES[type]
    this.def = def
    this.maxHp = def.hp
    this.hp = def.hp
    this.dmg = def.damage
    this.speed = def.speed * (0.9 + Math.random() * 0.25)
    this.scale = def.scale * (0.94 + Math.random() * 0.12)
    this.state = 'rising'
    this.riseT = 0
    this.deathT = 0
    this.attackCd = 0
    this.attackT = 0
    this.lungeT = 0
    this.lungeCd = 1 + Math.random() * 2
    // hunting AI state
    this.memoryPos = null
    this.memoryAge = 99
    this.perceived = false
    this.path = null
    this.pathIdx = 0
    this.pathGoal = null
    this.repathT = Math.random() * 0.8
    this.searchPoint = null
    this.searchIdx = 0
    this.searchDwell = 0
    this.lastShotHeard = 0
    // anti-stuck tracking
    this.progressT = 0
    this.lastCheckPos = null
    this.stuckT = 0
    this.repathForced = false
    this.relocateCd = 0
    this.phase = Math.random() * Math.PI * 2
    this.groanTimer = Math.random() * 6
    this.flinch = 0
    this.blockedTimer = 0
    this.strafeDir = Math.random() > 0.5 ? 1 : -1
    this.faceIndex = (Math.random() * 6) | 0
    this.onDeath = null

    const outfit = slotOutfits[this.faceIndex]
    const skin = outfit ? outfit.skinMat : pick(skinMats)
    const shirtIdx = (Math.random() * SHIRT_TONES.length) | 0
    const pantsIdx = (Math.random() * PANTS_TONES.length) | 0
    const shirt = outfit ? outfit.shirtMat : shirtTexMats[shirtIdx]
    const shirtSolid = outfit ? outfit.shirtSolid : shirtMats[shirtIdx]
    const pants = outfit ? outfit.pantsMat : pantsTexMats[pantsIdx]
    const pantsSolid = outfit ? outfit.pantsSolid : pantsMats[pantsIdx]
    const headMat = faceMaterials.length ? faceMaterials[this.faceIndex % faceMaterials.length] : skin
    const bruteScale = type === 'brute' ? 1.06 : 1

    const g = new THREE.Group()
    this.group = g

    // Pelvis (root) at hip height
    const pelvis = ball(pantsSolid, 0.205, 0.145, 0.135, 0, 0.97, 0)
    g.add(pelvis)

    // Torso pivot at waist so it can lean
    const torsoPivot = new THREE.Group()
    torsoPivot.position.y = 1.0
    g.add(torsoPivot)
    const torso = new THREE.Mesh(GEO.torso, shirt)
    torso.scale.set(1, 1, 0.68)
    torso.position.y = 0.3
    torso.castShadow = true
    torsoPivot.add(torso)
    const chest = ball(shirtSolid, 0.215, 0.18, 0.145, 0, 0.42, 0.01)
    torsoPivot.add(chest)
    if (!outfit && Math.random() < 0.4) {
      const wound = ball(woundMat, 0.07, 0.09, 0.02, (Math.random() - 0.5) * 0.2, 0.4, 0.145, false)
      torsoPivot.add(wound)
    }

    // Neck + head
    const neck = new THREE.Mesh(GEO.neck, skin)
    neck.position.y = 0.575
    torsoPivot.add(neck)
    const headPivot = new THREE.Group()
    headPivot.position.y = 0.6
    torsoPivot.add(headPivot)
    const head = new THREE.Mesh(GEO.headBall, headMat)
    head.position.y = 0.13
    head.scale.set(0.95 * bruteScale, 1.14 * bruteScale, 1.02 * bruteScale)
    head.castShadow = true
    headPivot.add(head)
    // No 3D nose/ears/hair cap: the photo itself is the face (painted ears and
    // hair are baked into the head texture), so nothing covers the picture.

    // Arms: shoulder pivots with ball joints, tapered sleeves, skin forearms,
    // and hands with individual fingers + thumbs.
    const mkArm = (side) => {
      const shoulder = new THREE.Group()
      shoulder.position.set(side * 0.245, 0.5, 0)
      torsoPivot.add(shoulder)
      shoulder.add(ball(shirtSolid, 0.078, 0.078, 0.078, 0, 0, 0))
      const upper = new THREE.Mesh(GEO.upperArm, shirtSolid)
      upper.position.y = -0.16
      upper.castShadow = true
      shoulder.add(upper)
      const elbow = new THREE.Group()
      elbow.position.y = -0.32
      shoulder.add(elbow)
      elbow.add(ball(shirtSolid, 0.056, 0.056, 0.056, 0, 0, 0, false))
      const fore = new THREE.Mesh(GEO.foreArm, skin)
      fore.position.y = -0.15
      fore.castShadow = true
      elbow.add(fore)
      const handG = new THREE.Group()
      handG.position.y = -0.31
      elbow.add(handG)
      const palm = ball(skin, 0.05, 0.07, 0.03, 0, -0.035, 0, false)
      handG.add(palm)
      for (let i = 0; i < 4; i++) {
        const finger = new THREE.Mesh(GEO.finger, skin)
        finger.position.set(-0.0345 + i * 0.023, -0.105, 0.008)
        finger.rotation.x = 0.55
        finger.rotation.z = (i - 1.5) * -0.1
        handG.add(finger)
      }
      const thumb = new THREE.Mesh(GEO.finger, skin)
      thumb.position.set(-side * 0.048, -0.055, 0.01)
      thumb.rotation.z = side * 0.85
      thumb.rotation.x = 0.3
      handG.add(thumb)
      shoulder.rotation.x = -1.15 + (Math.random() - 0.5) * 0.3
      elbow.rotation.x = -0.5 - Math.random() * 0.25
      return { shoulder, elbow, hand: handG, upper, fore }
    }
    const armL = mkArm(-1)
    const armR = mkArm(1)

    // Legs: hip pivots, tapered trousers, ball knees, shoe-like feet.
    const mkLeg = (side) => {
      const hip = new THREE.Group()
      hip.position.set(side * 0.11, 0.92, 0)
      g.add(hip)
      hip.add(ball(pantsSolid, 0.09, 0.09, 0.09, 0, 0, 0, false))
      const thigh = new THREE.Mesh(GEO.thigh, pants)
      thigh.position.y = -0.23
      thigh.castShadow = true
      hip.add(thigh)
      const knee = new THREE.Group()
      knee.position.y = -0.46
      hip.add(knee)
      knee.add(ball(pantsSolid, 0.068, 0.068, 0.068, 0, 0, 0, false))
      const shin = new THREE.Mesh(GEO.shin, pants)
      shin.position.y = -0.21
      shin.castShadow = true
      knee.add(shin)
      const foot = ball(darkMat, 0.072, 0.045, 0.135, 0, -0.435, 0.05, false)
      knee.add(foot)
      return { hip, knee, thigh, shin }
    }
    const legL = mkLeg(-1)
    const legR = mkLeg(1)

    this.parts = { torsoPivot, headPivot, armL, armR, legL, legR, head, torso, chest }
    this.hitMeshes = []
    const register = (mesh, part) => {
      mesh.userData.zombie = this
      mesh.userData.part = part
      this.hitMeshes.push(mesh)
    }
    register(head, 'head')
    register(torso, 'body')
    register(chest, 'body')
    register(pelvis, 'body')
    register(armL.upper, 'body'); register(armL.fore, 'body')
    register(armR.upper, 'body'); register(armR.fore, 'body')
    register(legL.thigh, 'body'); register(legL.shin, 'body')
    register(legR.thigh, 'body'); register(legR.shin, 'body')

    g.scale.setScalar(this.scale)
    if (type === 'crawler') torsoPivot.rotation.x = 0.85
    this.baseY = type === 'crawler' ? -0.15 : 0
    g.position.y = this.baseY - 1.9
    this.headBaseTilt = (Math.random() - 0.5) * 0.35
    this.headBaseYaw = (Math.random() - 0.5) * 0.4
  }

  get position() { return this.group.position }

  update(dt, playerPos, colliders, others, sfx) {
    const g = this.group
    const P = this.parts

    if (this.state === 'rising') {
      this.riseT += dt / 1.1
      const t = Math.min(1, this.riseT)
      const eased = 1 - Math.pow(1 - t, 3)
      g.position.y = (this.baseY - 1.9) + eased * 1.9
      P.armL.shoulder.rotation.x = -2.4 + Math.sin(t * 9) * 0.3
      P.armR.shoulder.rotation.x = -2.4 + Math.cos(t * 9) * 0.3
      if (t >= 1) { this.state = 'chase'; g.position.y = this.baseY }
      return
    }

    if (this.state === 'dying') {
      this.deathT += dt
      const t = this.deathT
      if (t < 0.55) {
        const k = t / 0.55
        g.rotation.x = -k * Math.PI * 0.48
        g.position.y = this.baseY + Math.sin(k * Math.PI) * 0.08
      } else if (t > 3.2) {
        g.position.y -= dt * 0.45
        if (t > 4.4) this.state = 'dead'
      }
      P.armL.shoulder.rotation.x *= 0.9
      P.armR.shoulder.rotation.x *= 0.9
      P.legL.hip.rotation.x *= 0.9
      P.legR.hip.rotation.x *= 0.9
      return
    }

    // ---- senses: sight (line of sight), hearing nearby, gunshot memory ----
    const toPlayer = new THREE.Vector3().subVectors(playerPos, g.position)
    toPlayer.y = 0
    const dist = toPlayer.length()
    const dir = dist > 0.001 ? toPlayer.clone().normalize() : new THREE.Vector3(0, 0, 1)
    const los = dist < 34 && !lineBlocked(g.position.x, g.position.z, playerPos.x, playerPos.z, colliders, 0.45)
    if (sfx && sfx.lastShotAt && sfx.lastShotAt !== this.lastShotHeard) {
      this.lastShotHeard = sfx.lastShotAt
      const sp = sfx.lastShotPos
      if (sp && Math.hypot(sp.x - g.position.x, sp.z - g.position.z) < 55) {
        this.memoryPos = sp.clone(); this.memoryAge = 0
      }
    }
    this.perceived = los || dist < 8
    if (this.perceived) {
      this.memoryPos = playerPos.clone(); this.memoryAge = 0
      this.searchPoint = null; this.searchIdx = 0; this.searchDwell = 0
    } else {
      this.memoryAge += dt
    }
    if (!this.memoryPos) { this.memoryPos = playerPos.clone(); this.memoryAge = 0 }

    // objective: hunt the player -> last known position -> expanding search
    let objective = null
    let dwelling = false
    if (this.perceived) {
      objective = playerPos
    } else {
      const dMem = Math.hypot(g.position.x - this.memoryPos.x, g.position.z - this.memoryPos.z)
      if (dMem > 2.2 || this.memoryAge < 2) {
        objective = this.memoryPos
      } else if (this.searchDwell > 0) {
        this.searchDwell -= dt
        dwelling = true
        objective = g.position.clone()
      } else {
        this.searchIdx++
        if (this.searchIdx > 14) this.searchIdx = 1
        const ang = this.searchIdx * 2.39996 + this.id
        const rad = Math.min(2.5 + this.searchIdx * 0.9, 12)
        this.searchPoint = new THREE.Vector3(
          this.memoryPos.x + Math.cos(ang) * rad, 0,
          this.memoryPos.z + Math.sin(ang) * rad,
        )
        this.searchDwell = 0.9
        objective = this.searchPoint
      }
    }
    if (!objective) objective = playerPos

    const reach = this.def.reach * this.scale
    const attacking = this.perceived && dist < reach + 0.35

    // facing: the player when perceived, travel/search direction otherwise
    let faceYaw = Math.atan2(dir.x, dir.z)
    if (!this.perceived) {
      const ox = objective.x - g.position.x, oz = objective.z - g.position.z
      if (Math.hypot(ox, oz) > 0.4) faceYaw = Math.atan2(ox, oz)
      if (dwelling) faceYaw += Math.sin(performance.now() / 1000 * 1.1 + this.id) * 0.9
    }
    let dy = faceYaw - g.rotation.y
    while (dy > Math.PI) dy -= Math.PI * 2
    while (dy < -Math.PI) dy += Math.PI * 2
    g.rotation.y += dy * Math.min(1, dt * 7)

    // Aggression: lunges when closing in + pack speed near allies.
    this.lungeCd -= dt
    if (this.lungeT > 0) this.lungeT -= dt
    if (!attacking && this.perceived && this.lungeT <= 0 && dist > reach && dist < 4.2 && this.lungeCd <= 0) {
      this.lungeT = 0.38
      this.lungeCd = 1.4 + Math.random() * 1.2
    }
    let speedMult = this.lungeT > 0 ? 2.3 : 1
    if (others) {
      let near = 0
      for (const o of others) {
        if (o !== this && o.state === 'chase' && o.position.distanceToSquared(g.position) < 16) near++
      }
      if (near >= 2) speedMult *= 1.12
    }

    if (!attacking && !dwelling) {
      const effSpeed = this.speed * speedMult
      this.phase += dt * (this.type === 'runner' ? 11 : this.type === 'crawler' ? 13 : 8.5) * (effSpeed / 2) * 0.55 + dt * 2.2

      // A* repath (staggered per zombie) toward the current objective
      this.repathT -= dt
      const goalMoved = !this.pathGoal || this.pathGoal.distanceTo(objective) > 3.5
      if (this.repathT <= 0 || goalMoved || !this.path) {
        if (this.repathT <= 0) this.repathT = 0.5 + Math.random() * 0.7
        const nav = colliders.navGrid
        this.path = nav ? findPath(nav, g.position.x, g.position.z, objective.x, objective.z) : null
        this.pathIdx = 0
        this.pathGoal = objective.clone()
        if (!this.path && !this.perceived && this.relocateCd <= 0) {
          // no route exists on the nav grid — reappear somewhere hidden
          // nearby and hunt from there instead of grinding against a wall
          this.tryRelocate(playerPos, colliders)
        }
      }
      let targetPoint = objective
      if (!this.perceived && this.path && this.path.length) {
        while (this.pathIdx < this.path.length - 1 &&
          !lineBlocked(g.position.x, g.position.z, this.path[this.pathIdx + 1].x, this.path[this.pathIdx + 1].z, colliders, 0.4)) {
          this.pathIdx++
        }
        targetPoint = this.path[this.pathIdx]
        if (Math.hypot(targetPoint.x - g.position.x, targetPoint.z - g.position.z) < 0.9 && this.pathIdx < this.path.length - 1) {
          this.pathIdx++
          targetPoint = this.path[this.pathIdx]
        }
      }
      const toT = new THREE.Vector3().subVectors(targetPoint, g.position)
      toT.y = 0
      let moveDir = toT.lengthSq() > 0.0025 ? toT.normalize() : dir.clone()
      if (this.blockedTimer > 0.4) {
        moveDir = new THREE.Vector3(moveDir.z * this.strafeDir, 0, -moveDir.x * this.strafeDir)
          .add(moveDir.clone().multiplyScalar(0.45)).normalize()
      }
      // steering: separation from neighbours + whisker obstacle avoidance
      const steer = moveDir.clone()
      if (others) {
        for (const o of others) {
          if (o === this || o.state === 'dying' || o.state === 'dead') continue
          const dx = g.position.x - o.position.x, dz = g.position.z - o.position.z
          const d2 = dx * dx + dz * dz
          if (d2 > 0.0001 && d2 < 2.1) {
            const d = Math.sqrt(d2)
            steer.x += (dx / d) * (1 - d / 1.45) * 0.8
            steer.z += (dz / d) * (1 - d / 1.45) * 0.8
          }
        }
      }
      const perp = new THREE.Vector3(moveDir.z, 0, -moveDir.x)
      for (const side of [-1, 1]) {
        const px = g.position.x + moveDir.x * 1.3 + perp.x * side * 0.7
        const pz = g.position.z + moveDir.z * 1.3 + perp.z * side * 0.7
        if (pointBlocked(px, pz, colliders, 0.5)) {
          steer.x -= perp.x * side * 0.9
          steer.z -= perp.z * side * 0.9
        }
      }
      if (steer.lengthSq() > 0.0001) steer.normalize()

      const before = g.position.clone()
      g.position.addScaledVector(steer, effSpeed * dt)
      this.pushOutOfColliders(colliders)
      this.separateFromOthers(others)
      const moved = g.position.distanceTo(before)
      if (moved < effSpeed * dt * 0.25 && dist > reach) {
        this.blockedTimer += dt
        if (this.blockedTimer > 0.7) { this.repathT = 0; this.blockedTimer = 0.2 }
      } else {
        this.blockedTimer = Math.max(0, this.blockedTimer - dt * 2)
        if (this.blockedTimer === 0 && Math.random() < dt * 0.3) this.strafeDir *= -1
      }
      g.position.y = this.baseY + Math.abs(Math.sin(this.phase)) * 0.05

      // anti-stuck progress tracking: barely moved while hunting?
      // 1) force a fresh path  2) if still stuck, relocate near the player
      this.progressT += dt
      this.relocateCd -= dt
      if (this.progressT >= 1.2) {
        const movedDist = this.lastCheckPos
          ? Math.hypot(g.position.x - this.lastCheckPos.x, g.position.z - this.lastCheckPos.z)
          : 99
        if (movedDist < 0.5) {
          this.stuckT += this.progressT
          if (this.stuckT > 2.5 && !this.repathForced) { this.repathT = 0; this.repathForced = true }
          if (this.stuckT > 4 && !this.perceived && this.relocateCd <= 0) {
            this.tryRelocate(playerPos, colliders)
          }
        } else {
          this.stuckT = 0; this.repathForced = false
        }
        this.lastCheckPos = this.group.position.clone()
        this.progressT = 0
      }
    }

    // ---- procedural animation ----
    const tNow = performance.now() / 1000
    const swing = attacking ? 0.5 : 1
    P.legL.hip.rotation.x = Math.sin(this.phase) * 0.62 * swing
    P.legR.hip.rotation.x = Math.sin(this.phase + Math.PI) * 0.62 * swing
    P.legL.knee.rotation.x = Math.max(0, -Math.sin(this.phase)) * 0.7 * swing + 0.08
    P.legR.knee.rotation.x = Math.max(0, -Math.sin(this.phase + Math.PI)) * 0.7 * swing + 0.08

    const jolt = this.flinch > 0 ? Math.sin(this.flinch * 22) * 0.25 * this.flinch : 0
    const dashLean = this.lungeT > 0 ? 0.2 : 0
    P.torsoPivot.rotation.x = (this.type === 'crawler' ? 0.85 : 0.16) + dashLean + Math.sin(this.phase * 2) * 0.04 + jolt
    P.torsoPivot.rotation.z = Math.sin(this.phase) * 0.06
    P.torsoPivot.rotation.y = Math.sin(this.phase * 0.5) * 0.08

    P.headPivot.rotation.z = this.headBaseTilt + Math.sin(tNow * 0.9 + this.id) * 0.09 + jolt * 0.6
    P.headPivot.rotation.y = this.headBaseYaw + Math.sin(tNow * 0.6 + this.id * 2) * 0.12
    P.headPivot.rotation.x = 0.12 + Math.sin(tNow * 1.3 + this.id) * 0.05

    if (attacking) {
      this.attackT += dt
      const swipe = Math.sin(this.attackT * 7)
      P.armL.shoulder.rotation.x = -1.5 + swipe * 0.55
      P.armR.shoulder.rotation.x = -1.5 + Math.cos(this.attackT * 7) * 0.55
      P.armL.elbow.rotation.x = -0.3 - Math.max(0, swipe) * 0.5
      P.armR.elbow.rotation.x = -0.3 - Math.max(0, Math.cos(this.attackT * 7)) * 0.5
      g.position.addScaledVector(dir, dt * 0.9)
      this.pushOutOfColliders(colliders)
    } else {
      this.attackT = 0
      // shambling reach (z spread signs swing hands OUTWARD from the body)
      const reachBase = this.lungeT > 0 ? -1.65 : -1.12
      P.armL.shoulder.rotation.x = reachBase + Math.sin(this.phase * 1.4 + this.id) * 0.14
      P.armR.shoulder.rotation.x = reachBase + Math.cos(this.phase * 1.3 + this.id * 2) * 0.14
      P.armL.shoulder.rotation.z = -0.3 + Math.sin(tNow * 0.8 + this.id) * 0.07
      P.armR.shoulder.rotation.z = 0.3 - Math.cos(tNow * 0.7 + this.id) * 0.07
      P.armL.elbow.rotation.x = -0.55 + Math.sin(tNow * 1.1 + this.id) * 0.15
      P.armR.elbow.rotation.x = -0.55 + Math.cos(tNow + this.id) * 0.15
      // hands clawopen when lunging
      const claw = this.lungeT > 0 ? 0.35 : 0
      P.armL.hand.rotation.x = claw + Math.sin(tNow * 1.4 + this.id) * 0.12
      P.armR.hand.rotation.x = claw + Math.cos(tNow * 1.2 + this.id * 2) * 0.12
    }
    if (this.flinch > 0) this.flinch = Math.max(0, this.flinch - dt * 3)

    // growls only when REALLY near (barely audible mid-range, loud up close)
    if (dist < 6.5) {
      this.groanTimer -= dt * (1.9 - dist * 0.18)
      if (this.groanTimer <= 0) {
        this.groanTimer = 1.1 + Math.random() * 1.8
        if (sfx) sfx.groan(Math.max(0.35, Math.min(1, 1 - dist / 8)))
      }
    } else {
      this.groanTimer = Math.max(this.groanTimer, 1.2)
    }

    // melee attack — faster cadence for runners/crawlers
    this.attackCd -= dt
    if (attacking && this.attackCd <= 0 && dist < reach + 0.45) {
      this.attackCd = this.type === 'brute' ? 0.9
        : this.def.speed > 3.4 ? 0.48
        : this.def.speed > 2.4 ? 0.6 : 0.7
      return { hitPlayer: this.dmg, from: g.position.clone() }
    }
    return null
  }

  pushOutOfColliders(colliders) {
    const p = this.group.position
    const r = 0.42 * this.scale
    for (const c of colliders) {
      if (c.top !== undefined && c.top < 0.7) continue
      const minX = c.minX - r, maxX = c.maxX + r, minZ = c.minZ - r, maxZ = c.maxZ + r
      if (p.x > minX && p.x < maxX && p.z > minZ && p.z < maxZ) {
        const dxl = p.x - minX, dxr = maxX - p.x, dzl = p.z - minZ, dzr = maxZ - p.z
        const m = Math.min(dxl, dxr, dzl, dzr)
        if (m === dxl) p.x = minX
        else if (m === dxr) p.x = maxX
        else if (m === dzl) p.z = minZ
        else p.z = maxZ
      }
    }
  }

  separateFromOthers(others) {
    if (!others) return
    const p = this.group.position
    for (const o of others) {
      if (o === this || o.state === 'dying' || o.state === 'dead' || o.state === 'rising') continue
      const dx = p.x - o.position.x, dz = p.z - o.position.z
      const d2 = dx * dx + dz * dz
      const minD = 0.75 * Math.max(this.scale, o.scale)
      if (d2 > 0.0001 && d2 < minD * minD) {
        const d = Math.sqrt(d2)
        const push = ((minD - d) / d) * 0.5
        p.x += dx * push; p.z += dz * push
      }
    }
  }

  // By any means necessary: if this zombie genuinely cannot reach the player
  // (sealed route, stuck behind elements), quietly reappear at a hidden spot
  // near them and hunt again. Only used when the player can't currently see it.
  tryRelocate(playerPos, colliders) {
    const spot = findHiddenSpawnNear(playerPos, colliders)
    if (!spot) { this.stuckT = 0; this.repathT = 0; return false }
    this.group.position.set(spot.x, this.baseY, spot.z)
    this.group.rotation.set(0, Math.atan2(playerPos.x - spot.x, playerPos.z - spot.z), 0)
    this.memoryPos = playerPos.clone()
    this.memoryAge = 0
    this.path = null; this.pathIdx = 0; this.pathGoal = null; this.repathT = 0
    this.searchPoint = null; this.searchIdx = 0; this.searchDwell = 0
    this.blockedTimer = 0; this.stuckT = 0; this.repathForced = false
    this.relocateCd = 6
    this.lungeCd = Math.min(this.lungeCd, 0.4)
    this.lastCheckPos = this.group.position.clone()
    return true
  }

  damage(amount, part) {
    if (this.state === 'dying' || this.state === 'dead') return false
    this.hp -= amount
    this.flinch = Math.min(1, this.flinch + 0.55)
    if (this.hp <= 0) {
      this.state = 'dying'
      this.deathT = 0
      this.group.rotation.x = 0
      if (this.onDeath) this.onDeath(this, part)
      return true
    }
    return false
  }

  dispose() {
    // Geometries/materials are shared — nothing to free except one-off bits
    // (all current geometries are shared, so this is intentionally cheap).
    this.group.traverse((o) => {
      if (o.isMesh && o.geometry && !Object.values(GEO).includes(o.geometry)) {
        o.geometry.dispose()
      }
    })
  }
}
