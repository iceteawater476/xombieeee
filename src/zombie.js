// Procedural humanoid zombies: articulated torso/head/arms/legs animated by code.
// The head's front (+Z) face carries one of the 6 face textures from public/faces/.
import * as THREE from 'three'

// Shared geometries (created once, reused by every zombie).
const GEO = {
  torso: new THREE.BoxGeometry(0.52, 0.68, 0.28),
  pelvis: new THREE.BoxGeometry(0.44, 0.26, 0.26),
  head: new THREE.BoxGeometry(0.34, 0.42, 0.34),
  neck: new THREE.CylinderGeometry(0.09, 0.11, 0.12, 8),
  upperArm: new THREE.BoxGeometry(0.13, 0.42, 0.13),
  foreArm: new THREE.BoxGeometry(0.11, 0.38, 0.11),
  thigh: new THREE.BoxGeometry(0.16, 0.5, 0.17),
  shin: new THREE.BoxGeometry(0.13, 0.48, 0.14),
  hand: new THREE.BoxGeometry(0.12, 0.16, 0.05),
  foot: new THREE.BoxGeometry(0.13, 0.08, 0.24),
}

const SKIN_TONES = [0xaab38c, 0x9fa686, 0xb8a888, 0x8f9c84, 0xc0aa90, 0x9aa492]
const SHIRT_TONES = [0x6f6455, 0x5d6660, 0x7c5a4e, 0x526276, 0x776551, 0x655e52, 0x55634e]
const PANTS_TONES = [0x4a464c, 0x554e42, 0x444c58, 0x5d5040]

// Slight emissive lift so zombies stay readable when backlit / in fog / at night.
const zombieMat = (c, roughness) => new THREE.MeshStandardMaterial({
  color: c, roughness, emissive: c, emissiveIntensity: 0.14,
})
const skinMats = SKIN_TONES.map((c) => zombieMat(c, 0.95))
const shirtMats = SHIRT_TONES.map((c) => zombieMat(c, 0.98))
const pantsMats = PANTS_TONES.map((c) => zombieMat(c, 0.98))
const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 1 })

// Face materials are rebuilt whenever faces are (re)loaded/uploaded.
let faceMaterials = []
export function setFaceTextures(textures) {
  faceMaterials = textures.map((tex) => {
    // emissiveMap = the face itself, so faces stay readable in shadow/fog
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.9, metalness: 0,
      emissive: 0x8a8a8a, emissiveMap: tex, emissiveIntensity: 0.42,
    })
    // Box material order: [+x, -x, +y, -y, +z (FRONT = face), -z (back of head)]
    // Side/back use a skin-tone material tinted to blend with the photo.
    const sideMat = zombieMat(0x9fa686, 0.95)
    return [sideMat, sideMat, sideMat, sideMat, faceMat, sideMat]
  })
}
export function getFaceMaterials() { return faceMaterials }

function pick(arr) { return arr[(Math.random() * arr.length) | 0] }

export const ZOMBIE_TYPES = {
  walker: { hp: 100, speed: 1.7, scale: 1.0, damage: 12, score: 100, reach: 1.75 },
  runner: { hp: 70, speed: 3.4, scale: 0.95, damage: 10, score: 150, reach: 1.8 },
  brute: { hp: 520, speed: 1.25, scale: 1.45, damage: 26, score: 350, reach: 2.3 },
  crawler: { hp: 55, speed: 2.5, scale: 0.72, damage: 8, score: 150, reach: 1.5 },
}

let nextId = 1

export class Zombie {
  constructor(type, faceTexturesReady) {
    this.id = nextId++
    this.type = type
    const def = ZOMBIE_TYPES[type]
    this.def = def
    this.maxHp = def.hp
    this.hp = def.hp
    this.speed = def.speed * (0.85 + Math.random() * 0.3)
    this.scale = def.scale * (0.94 + Math.random() * 0.12)
    this.state = 'rising' // rising -> chase -> attacking handled inline -> dying -> dead
    this.riseT = 0
    this.deathT = 0
    this.attackCd = 0
    this.phase = Math.random() * Math.PI * 2
    this.groanTimer = Math.random() * 6
    this.flinch = 0
    this.blockedTimer = 0
    this.strafeDir = Math.random() > 0.5 ? 1 : -1
    this.faceIndex = (Math.random() * 6) | 0
    this.onDeath = null

    const skin = pick(skinMats)
    const shirt = pick(shirtMats)
    const pants = pick(pantsMats)
    const mats = faceMaterials.length ? faceMaterials[this.faceIndex % faceMaterials.length]
      : [skin, skin, skin, skin, skin, skin]

    const g = new THREE.Group()
    this.group = g

    // Pelvis/root at hip height ~0.95 (scaled later)
    const pelvis = new THREE.Mesh(GEO.pelvis, pants)
    pelvis.position.y = 0.95
    pelvis.castShadow = true
    g.add(pelvis)

    // Torso pivot at waist so it can lean
    const torsoPivot = new THREE.Group()
    torsoPivot.position.y = 1.05
    g.add(torsoPivot)
    const torso = new THREE.Mesh(GEO.torso, shirt)
    torso.position.y = 0.34
    torso.castShadow = true
    torsoPivot.add(torso)
    // chest wound decal-ish box (dark red patch) for flavour on some
    if (Math.random() < 0.4) {
      const wound = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.24, 0.02),
        new THREE.MeshStandardMaterial({ color: 0x5c1410, roughness: 1 }),
      )
      wound.position.set((Math.random() - 0.5) * 0.2, 0.38, 0.15)
      torsoPivot.add(wound)
    }

    // Neck + head pivot
    const neck = new THREE.Mesh(GEO.neck, skin)
    neck.position.y = 0.74
    torsoPivot.add(neck)
    const headPivot = new THREE.Group()
    headPivot.position.y = 0.72
    torsoPivot.add(headPivot)
    const head = new THREE.Mesh(GEO.head, mats)
    head.position.y = 0.18
    head.castShadow = true
    headPivot.add(head)
    if (type === 'brute') head.scale.setScalar(1.08)

    // Arms: shoulder pivots. Classic zombie reach — arms raised forward.
    const mkArm = (side) => {
      const shoulder = new THREE.Group()
      shoulder.position.set(side * 0.33, 0.62, 0)
      torsoPivot.add(shoulder)
      const upper = new THREE.Mesh(GEO.upperArm, shirt)
      upper.position.y = -0.2
      upper.castShadow = true
      shoulder.add(upper)
      const elbow = new THREE.Group()
      elbow.position.y = -0.4
      shoulder.add(elbow)
      const fore = new THREE.Mesh(GEO.foreArm, skin)
      fore.position.y = -0.17
      fore.castShadow = true
      elbow.add(fore)
      const hand = new THREE.Mesh(GEO.hand, skin)
      hand.position.y = -0.42
      elbow.add(hand)
      // rotate whole arm forward (zombie reach): shoulder rotation.x negative swings arm forward (+Z)
      shoulder.rotation.x = -1.25 + (Math.random() - 0.5) * 0.3
      elbow.rotation.x = -0.35 - Math.random() * 0.3
      return { shoulder, elbow }
    }
    const armL = mkArm(-1)
    const armR = mkArm(1)

    // Legs: hip pivots
    const mkLeg = (side) => {
      const hip = new THREE.Group()
      hip.position.set(side * 0.14, 0.9, 0)
      g.add(hip)
      const thigh = new THREE.Mesh(GEO.thigh, pants)
      thigh.position.y = -0.24
      thigh.castShadow = true
      hip.add(thigh)
      const knee = new THREE.Group()
      knee.position.y = -0.48
      hip.add(knee)
      const shin = new THREE.Mesh(GEO.shin, pants)
      shin.position.y = -0.22
      shin.castShadow = true
      knee.add(shin)
      const foot = new THREE.Mesh(GEO.foot, darkMat)
      foot.position.set(0, -0.46, 0.05)
      knee.add(foot)
      return { hip, knee }
    }
    const legL = mkLeg(-1)
    const legR = mkLeg(1)

    this.parts = { torsoPivot, headPivot, armL, armR, legL, legR, head, torso }
    this.hitMeshes = []
    const register = (mesh, part, mult) => {
      mesh.userData.zombie = this
      mesh.userData.part = part
      mesh.userData.mult = mult
      this.hitMeshes.push(mesh)
    }
    register(head, 'head', 1) // multiplier applied via weapon def
    register(torso, 'body', 1)
    register(pelvis, 'body', 1)

    g.scale.setScalar(this.scale)
    if (type === 'crawler') {
      // hunched low: pitch torso forward, shorten perceived height via group pitch
      torsoPivot.rotation.x = 0.85
      g.position.y = -0.55
    }
    this.baseY = type === 'crawler' ? -0.15 : 0
    g.position.y = this.baseY - 1.9 // rises out of the ground on spawn
    this.headBaseTilt = (Math.random() - 0.5) * 0.35
    this.headBaseYaw = (Math.random() - 0.5) * 0.4
    void faceTexturesReady
  }

  get position() { return this.group.position }

  // Returns 'dead' when fully sunk/removed.
  update(dt, playerPos, colliders, others, sfx) {
    const g = this.group
    const P = this.parts

    if (this.state === 'rising') {
      this.riseT += dt / 1.1
      const t = Math.min(1, this.riseT)
      const eased = 1 - Math.pow(1 - t, 3)
      g.position.y = (this.baseY - 1.9) + eased * 1.9
      // arms claw upward while emerging
      P.armL.shoulder.rotation.x = -2.4 + Math.sin(t * 9) * 0.3
      P.armR.shoulder.rotation.x = -2.4 + Math.cos(t * 9) * 0.3
      if (t >= 1) { this.state = 'chase'; g.position.y = this.baseY }
      return
    }

    if (this.state === 'dying') {
      this.deathT += dt
      const t = this.deathT
      if (t < 0.55) {
        // topple backwards
        const k = t / 0.55
        g.rotation.x = -k * Math.PI * 0.48
        g.position.y = this.baseY + Math.sin(k * Math.PI) * 0.08
      } else if (t > 3.2) {
        // sink into ground
        g.position.y -= dt * 0.45
        if (t > 4.4) this.state = 'dead'
      }
      // limbs go limp
      P.armL.shoulder.rotation.x *= 0.9
      P.armR.shoulder.rotation.x *= 0.9
      P.legL.hip.rotation.x *= 0.9
      P.legR.hip.rotation.x *= 0.9
      return
    }

    // ---- chase ----
    const toPlayer = new THREE.Vector3().subVectors(playerPos, g.position)
    toPlayer.y = 0
    const dist = toPlayer.length()
    const dir = dist > 0.001 ? toPlayer.clone().normalize() : new THREE.Vector3(0, 0, 1)

    // face the player (+Z toward player for non-camera objects via lookAt)
    const targetYaw = Math.atan2(dir.x, dir.z)
    let dy = targetYaw - g.rotation.y
    while (dy > Math.PI) dy -= Math.PI * 2
    while (dy < -Math.PI) dy += Math.PI * 2
    g.rotation.y += dy * Math.min(1, dt * 7)

    const reach = this.def.reach * this.scale
    const attacking = dist < reach + 0.35

    // movement (with simple strafe-unstick when pressed against geometry)
    if (!attacking) {
      this.phase += dt * (this.type === 'runner' ? 11 : this.type === 'crawler' ? 13 : 7.5) * (this.speed / 1.7) * 0.55 + dt * 2.2
      let moveDir = dir.clone()
      if (this.blockedTimer > 0.4) {
        // sidestep around the obstacle we are pressed against
        moveDir = new THREE.Vector3(dir.z * this.strafeDir, 0, -dir.x * this.strafeDir).add(dir.clone().multiplyScalar(0.45)).normalize()
      }
      const before = g.position.clone()
      g.position.addScaledVector(moveDir, this.speed * dt)
      this.pushOutOfColliders(colliders)
      this.separateFromOthers(others)
      const moved = g.position.distanceTo(before)
      if (moved < this.speed * dt * 0.25 && dist > reach) {
        this.blockedTimer += dt
      } else {
        this.blockedTimer = Math.max(0, this.blockedTimer - dt * 2)
        if (this.blockedTimer === 0 && Math.random() < dt * 0.3) this.strafeDir *= -1
      }
      g.position.y = this.baseY + Math.abs(Math.sin(this.phase)) * 0.05
    }

    // ---- procedural animation ----
    const tNow = performance.now() / 1000
    const swing = attacking ? 0.5 : 1
    P.legL.hip.rotation.x = Math.sin(this.phase) * 0.62 * swing
    P.legR.hip.rotation.x = Math.sin(this.phase + Math.PI) * 0.62 * swing
    P.legL.knee.rotation.x = Math.max(0, -Math.sin(this.phase)) * 0.7 * swing + 0.08
    P.legR.knee.rotation.x = Math.max(0, -Math.sin(this.phase + Math.PI)) * 0.7 * swing + 0.08

    const lunge = this.flinch > 0 ? Math.sin(this.flinch * 22) * 0.25 * this.flinch : 0
    P.torsoPivot.rotation.x = (this.type === 'crawler' ? 0.85 : 0.16) + Math.sin(this.phase * 2) * 0.04 + lunge
    P.torsoPivot.rotation.z = Math.sin(this.phase) * 0.06
    P.torsoPivot.rotation.y = Math.sin(this.phase * 0.5) * 0.08

    P.headPivot.rotation.z = this.headBaseTilt + Math.sin(tNow * 0.9 + this.id) * 0.09 + lunge * 0.6
    P.headPivot.rotation.y = this.headBaseYaw + Math.sin(tNow * 0.6 + this.id * 2) * 0.12
    P.headPivot.rotation.x = 0.12 + Math.sin(tNow * 1.3 + this.id) * 0.05

    if (attacking && this.attackT === undefined) this.attackT = 0
    if (attacking) {
      // swipe: both arms arc down/forward repeatedly
      this.attackT = (this.attackT || 0) + dt
      const swipe = Math.sin(this.attackT * 7)
      P.armL.shoulder.rotation.x = -1.5 + swipe * 0.55
      P.armR.shoulder.rotation.x = -1.5 + Math.cos(this.attackT * 7) * 0.55
      P.armL.elbow.rotation.x = -0.3 - Math.max(0, swipe) * 0.5
      P.armR.elbow.rotation.x = -0.3 - Math.max(0, Math.cos(this.attackT * 7)) * 0.5
      g.position.addScaledVector(dir, dt * 0.6) // lunge pressure
      this.pushOutOfColliders(colliders)
    } else {
      this.attackT = 0
      // shambling reach with independent sway (z signs spread arms OUTWARD:
      // left arm at -x needs negative z to swing its hand toward -x, and vice versa)
      P.armL.shoulder.rotation.x = -1.12 + Math.sin(this.phase * 1.4 + this.id) * 0.14
      P.armR.shoulder.rotation.x = -1.12 + Math.cos(this.phase * 1.3 + this.id * 2) * 0.14
      P.armL.shoulder.rotation.z = -0.3 + Math.sin(tNow * 0.8 + this.id) * 0.07
      P.armR.shoulder.rotation.z = 0.3 - Math.cos(tNow * 0.7 + this.id) * 0.07
      P.armL.elbow.rotation.x = -0.55 + Math.sin(tNow * 1.1 + this.id) * 0.15
      P.armR.elbow.rotation.x = -0.55 + Math.cos(tNow + this.id) * 0.15
    }
    if (this.flinch > 0) this.flinch = Math.max(0, this.flinch - dt * 3)

    // groans (distance-scaled volume handled by caller via intensity)
    this.groanTimer -= dt
    if (this.groanTimer <= 0) {
      this.groanTimer = 3 + Math.random() * 7
      if (dist < 30 && sfx) sfx.groan(Math.max(0.12, 1 - dist / 30))
    }

    // melee attack
    this.attackCd -= dt
    if (attacking && this.attackCd <= 0 && dist < reach + 0.45) {
      this.attackCd = 1.0 / (this.def.speed > 2.5 ? 1.6 : 1.0) // runners/crawlers swipe faster
      return { hitPlayer: this.def.damage, from: g.position.clone() }
    }
    return null
  }

  pushOutOfColliders(colliders) {
    const p = this.group.position
    const r = 0.42 * this.scale
    const heightTop = 2.1 * this.scale
    for (const c of colliders) {
      if (c.top !== undefined && c.top < 0.7) continue // low props zombies stumble over visually (still push-out below)
      if (c.top !== undefined && c.top <= 0.05) continue
      void heightTop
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

  damage(amount, part) {
    if (this.state === 'dying' || this.state === 'dead') return false
    this.hp -= amount
    this.flinch = Math.min(1, this.flinch + 0.55)
    if (this.hp <= 0) {
      this.state = 'dying'
      this.deathT = 0
      // don't stay upright-rotated weirdly: reset group pitch start from 0
      this.group.rotation.x = 0
      if (this.onDeath) this.onDeath(this, part)
      return true
    }
    return false
  }

  dispose() {
    // Geometries/materials are shared — only the two one-off wound meshes leak tiny bits.
    // Traverse and dispose non-shared geometries (wound patches).
    this.group.traverse((o) => {
      if (o.isMesh && o.geometry && !Object.values(GEO).includes(o.geometry)) {
        o.geometry.dispose()
      }
    })
  }
}
