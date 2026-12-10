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
  hairCap: new THREE.SphereGeometry(0.172, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.30),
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
const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 1 })
const woundMat = new THREE.MeshStandardMaterial({ color: 0x5c1410, roughness: 1 })

// --- Face materials: one spherical head material per slot -------------------
let faceMaterials = []
export function setFaceTextures(textures) {
  for (const m of faceMaterials) { if (m.map) m.map.dispose(); m.dispose() }
  faceMaterials = textures.map((tex, idx) => {
    const headTex = makeHeadTexture(tex.image || null, idx)
    return new THREE.MeshStandardMaterial({
      map: headTex, roughness: 0.82, metalness: 0,
      emissive: 0x777777, emissiveMap: headTex, emissiveIntensity: 0.38,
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
  walker: { hp: 100, speed: 2.0, scale: 0.96, damage: 13, score: 100, reach: 1.8 },
  runner: { hp: 75, speed: 4.1, scale: 0.92, damage: 11, score: 150, reach: 1.85 },
  brute: { hp: 560, speed: 1.55, scale: 1.42, damage: 30, score: 350, reach: 2.4 },
  crawler: { hp: 60, speed: 2.9, scale: 0.78, damage: 9, score: 150, reach: 1.6 },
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
    this.speed = def.speed * (0.9 + Math.random() * 0.25)
    this.scale = def.scale * (0.94 + Math.random() * 0.12)
    this.state = 'rising'
    this.riseT = 0
    this.deathT = 0
    this.attackCd = 0
    this.attackT = 0
    this.lungeT = 0
    this.lungeCd = 1 + Math.random() * 2
    this.phase = Math.random() * Math.PI * 2
    this.groanTimer = Math.random() * 6
    this.flinch = 0
    this.blockedTimer = 0
    this.strafeDir = Math.random() > 0.5 ? 1 : -1
    this.faceIndex = (Math.random() * 6) | 0
    this.onDeath = null

    const outfit = slotOutfits[this.faceIndex]
    const skin = outfit ? outfit.skinMat : pick(skinMats)
    const shirt = outfit ? outfit.shirtMat : pick(shirtMats)
    const shirtSolid = outfit ? outfit.shirtSolid : shirt
    const pants = outfit ? outfit.pantsMat : pick(pantsMats)
    const pantsSolid = outfit ? outfit.pantsSolid : pants
    const hairMat = outfit ? outfit.hairMat : pick(hairMats)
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
    const hair = new THREE.Mesh(GEO.hairCap, hairMat)
    hair.position.set(0, 0.142, -0.012)
    hair.scale.set(0.99 * bruteScale, 1.18 * bruteScale, 1.07 * bruteScale)
    hair.castShadow = true
    headPivot.add(hair)
    const nose = ball(skin, 0.028, 0.045, 0.032, 0, 0.075, 0.148, false)
    headPivot.add(nose)
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(GEO.ear, skin)
      ear.scale.set(0.55, 1, 0.75)
      ear.position.set(s * 0.152 * bruteScale, 0.11, 0)
      headPivot.add(ear)
    }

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

    // ---- chase ----
    const toPlayer = new THREE.Vector3().subVectors(playerPos, g.position)
    toPlayer.y = 0
    const dist = toPlayer.length()
    const dir = dist > 0.001 ? toPlayer.clone().normalize() : new THREE.Vector3(0, 0, 1)

    const targetYaw = Math.atan2(dir.x, dir.z)
    let dy = targetYaw - g.rotation.y
    while (dy > Math.PI) dy -= Math.PI * 2
    while (dy < -Math.PI) dy += Math.PI * 2
    g.rotation.y += dy * Math.min(1, dt * 7)

    const reach = this.def.reach * this.scale
    const attacking = dist < reach + 0.35

    // Aggression: lunges when closing in + pack speed near allies.
    this.lungeCd -= dt
    if (this.lungeT > 0) this.lungeT -= dt
    if (!attacking && this.lungeT <= 0 && dist > reach && dist < 3.6 && this.lungeCd <= 0) {
      this.lungeT = 0.38
      this.lungeCd = 2 + Math.random() * 1.8
    }
    let speedMult = this.lungeT > 0 ? 2.15 : 1
    if (others) {
      let near = 0
      for (const o of others) {
        if (o !== this && o.state === 'chase' && o.position.distanceToSquared(g.position) < 16) near++
      }
      if (near >= 2) speedMult *= 1.12
    }

    if (!attacking) {
      const effSpeed = this.speed * speedMult
      this.phase += dt * (this.type === 'runner' ? 11 : this.type === 'crawler' ? 13 : 8.5) * (effSpeed / 2) * 0.55 + dt * 2.2
      let moveDir = dir.clone()
      if (this.blockedTimer > 0.4) {
        moveDir = new THREE.Vector3(dir.z * this.strafeDir, 0, -dir.x * this.strafeDir).add(dir.clone().multiplyScalar(0.45)).normalize()
      }
      const before = g.position.clone()
      g.position.addScaledVector(moveDir, effSpeed * dt)
      this.pushOutOfColliders(colliders)
      this.separateFromOthers(others)
      const moved = g.position.distanceTo(before)
      if (moved < effSpeed * dt * 0.25 && dist > reach) {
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

    this.groanTimer -= dt
    if (this.groanTimer <= 0) {
      this.groanTimer = 3 + Math.random() * 7
      if (dist < 30 && sfx) sfx.groan(Math.max(0.12, 1 - dist / 30))
    }

    // melee attack — faster cadence for runners/crawlers
    this.attackCd -= dt
    if (attacking && this.attackCd <= 0 && dist < reach + 0.45) {
      this.attackCd = this.type === 'brute' ? 1.05
        : this.def.speed > 3.4 ? 0.55
        : this.def.speed > 2.4 ? 0.7 : 0.85
      return { hitPlayer: this.def.damage, from: g.position.clone() }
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
