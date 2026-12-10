// Weapon definitions + first-person viewmodels built from primitives.
import * as THREE from 'three'
import { flashTexture } from './textures.js'

export const WEAPONS = {
  rifle: {
    id: 'rifle', name: 'AR-15 · AUTO', slot: 1, levelReq: 3,
    damage: 34, headMult: 3.2, rpm: 620, auto: true, pellets: 1,
    magSize: 30, startReserve: 150, maxReserve: 360,
    reloadTime: 1.6, spreadHip: 0.016, spreadAds: 0.0025,
    recoil: 0.011, kick: 0.045, range: 220, adsFov: 52,
    sfx: 'rifle', pumpDelay: 0,
  },
  shotgun: {
    id: 'shotgun', name: 'M870 · PUMP', slot: 2, levelReq: 2,
    damage: 12, headMult: 2.0, rpm: 75, auto: false, pellets: 8,
    magSize: 6, startReserve: 36, maxReserve: 96,
    reloadTime: 2.3, spreadHip: 0.07, spreadAds: 0.045,
    recoil: 0.055, kick: 0.11, range: 70, adsFov: 58,
    sfx: 'shotgun', pumpDelay: 0.45,
  },
  pistol: {
    id: 'pistol', name: 'M9 · SIDEARM', slot: 3, levelReq: 1,
    damage: 52, headMult: 3.0, rpm: 360, auto: false, pellets: 1,
    magSize: 12, startReserve: 108, maxReserve: 240,
    reloadTime: 1.15, spreadHip: 0.011, spreadAds: 0.002,
    recoil: 0.02, kick: 0.06, range: 160, adsFov: 48,
    sfx: 'pistol', pumpDelay: 0,
  },
}

export const WEAPON_ORDER = ['rifle', 'shotgun', 'pistol']

const MAT = {
  gunmetal: new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.45, metalness: 0.75 }),
  darkMetal: new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.55, metalness: 0.65 }),
  polymer: new THREE.MeshStandardMaterial({ color: 0x35383c, roughness: 0.85, metalness: 0.1 }),
  tanPolymer: new THREE.MeshStandardMaterial({ color: 0x6b5f4a, roughness: 0.85, metalness: 0.05 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6e4f30, roughness: 0.8, metalness: 0.0 }),
  barrel: new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.35, metalness: 0.85 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xb08d3e, roughness: 0.35, metalness: 0.9 }),
  sightGlass: new THREE.MeshStandardMaterial({ color: 0x11303a, roughness: 0.15, metalness: 0.4, emissive: 0x1a4a55, emissiveIntensity: 0.6 }),
}

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  m.position.set(x, y, z)
  m.castShadow = true
  return m
}

function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat)
  m.position.set(x, y, z)
  m.castShadow = true
  return m
}

// Cylinders in three point along +Y; barrels need to point along -Z (forward).
function barrelZ(r, len, mat, x, y, z) {
  const m = cyl(r, r, len, mat, x, y, z)
  m.rotation.x = Math.PI / 2
  return m
}

function addMuzzle(group, x, y, z) {
  const flashTex = flashTexture()
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: flashTex, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: 0,
  }))
  flash.position.set(x, y, z)
  flash.scale.set(0.55, 0.55, 1)
  group.add(flash)
  const light = new THREE.PointLight(0xffb45e, 0, 14, 1.8)
  light.position.set(x, y, z)
  group.add(light)
  const tip = new THREE.Object3D()
  tip.position.set(x, y, z)
  group.add(tip)
  return { flash, light, tip }
}

function buildRifle() {
  const g = new THREE.Group()
  // receiver + handguard
  g.add(box(0.055, 0.085, 0.34, MAT.gunmetal, 0, 0, -0.05))
  g.add(box(0.05, 0.07, 0.22, MAT.polymer, 0, 0.005, -0.32))
  // barrel + muzzle brake
  g.add(barrelZ(0.011, 0.2, MAT.barrel, 0, 0.012, -0.5))
  g.add(box(0.035, 0.04, 0.06, MAT.darkMetal, 0, 0.012, -0.59))
  // gas tube
  g.add(barrelZ(0.006, 0.18, MAT.darkMetal, 0, 0.045, -0.42))
  // stock
  const stock = box(0.045, 0.09, 0.2, MAT.polymer, 0, -0.005, 0.2)
  stock.rotation.x = 0.06
  g.add(stock)
  g.add(box(0.05, 0.11, 0.025, MAT.darkMetal, 0, 0.005, 0.31)) // buttplate
  // pistol grip + foregrip
  const grip = box(0.04, 0.11, 0.05, MAT.polymer, 0, -0.085, 0.06)
  grip.rotation.x = 0.35
  g.add(grip)
  const fg = box(0.038, 0.07, 0.04, MAT.polymer, 0, -0.065, -0.34)
  fg.rotation.x = 0.25
  g.add(fg)
  // magazine (curved illusion: two segments)
  const mag1 = box(0.038, 0.11, 0.055, MAT.darkMetal, 0, -0.095, -0.1)
  mag1.rotation.x = -0.12
  g.add(mag1)
  const mag2 = box(0.038, 0.09, 0.055, MAT.darkMetal, 0, -0.17, -0.135)
  mag2.rotation.x = 0.28
  g.add(mag2)
  // carry handle + red-dot sight
  g.add(box(0.03, 0.025, 0.16, MAT.darkMetal, 0, 0.062, -0.04))
  g.add(box(0.045, 0.05, 0.07, MAT.darkMetal, 0, 0.095, -0.06))
  const sight = box(0.03, 0.032, 0.012, MAT.sightGlass, 0, 0.098, -0.062)
  sight.material = MAT.sightGlass
  g.add(sight)
  // the actual red dot on the rear lens — centred in the sight picture on ADS
  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(0.0038, 12),
    new THREE.MeshBasicMaterial({ color: 0xff2a18 }),
  )
  dot.position.set(0, 0.098, -0.0555)
  g.add(dot)
  // front sight post + charging handle
  g.add(box(0.008, 0.035, 0.008, MAT.darkMetal, 0, 0.055, -0.42))
  g.add(box(0.05, 0.02, 0.03, MAT.gunmetal, 0, 0.03, 0.13))
  // brass deflector / details
  g.add(box(0.06, 0.02, 0.02, MAT.gunmetal, 0.005, 0.01, 0.02))
  const muzzle = addMuzzle(g, 0, 0.012, -0.64)
  return { group: g, ...muzzle }
}

function buildShotgun() {
  const g = new THREE.Group()
  // receiver
  g.add(box(0.055, 0.09, 0.26, MAT.gunmetal, 0, 0, 0.02))
  // barrel + magazine tube under it
  g.add(barrelZ(0.013, 0.42, MAT.barrel, 0, 0.028, -0.34))
  g.add(barrelZ(0.011, 0.34, MAT.darkMetal, 0, -0.012, -0.3))
  // pump forend (slides on pump anim via userData)
  const pump = new THREE.Group()
  pump.add(cyl(0.026, 0.026, 0.13, MAT.wood, 0, 0, 0))
  pump.children[0].rotation.x = Math.PI / 2
  pump.position.set(0, -0.012, -0.28)
  g.add(pump)
  g.userData.pump = pump
  // bead sight (brass ball on the muzzle — aligns to centre on ADS)
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), MAT.brass)
  bead.position.set(0, 0.05, -0.53)
  bead.castShadow = true
  g.add(bead)
  // stock (wood) + grip
  const stock = box(0.045, 0.085, 0.24, MAT.wood, 0, -0.02, 0.24)
  stock.rotation.x = 0.14
  g.add(stock)
  const grip = box(0.04, 0.1, 0.05, MAT.wood, 0, -0.08, 0.07)
  grip.rotation.x = 0.3
  g.add(grip)
  // loading port + trigger guard hints
  g.add(box(0.04, 0.015, 0.09, MAT.darkMetal, 0, -0.048, 0.0))
  g.add(box(0.05, 0.02, 0.02, MAT.gunmetal, 0, 0.02, -0.1))
  const muzzle = addMuzzle(g, 0, 0.028, -0.58)
  return { group: g, ...muzzle }
}

function buildPistol() {
  const g = new THREE.Group()
  // slide + frame
  g.add(box(0.035, 0.045, 0.19, MAT.darkMetal, 0, 0.015, -0.08))
  g.add(box(0.032, 0.03, 0.15, MAT.gunmetal, 0, -0.035, -0.07))
  // barrel tip
  g.add(barrelZ(0.009, 0.03, MAT.barrel, 0, 0.008, -0.185))
  // sights
  g.add(box(0.006, 0.016, 0.006, MAT.darkMetal, 0, 0.045, -0.16))
  g.add(box(0.024, 0.014, 0.006, MAT.darkMetal, 0, 0.044, 0.005))
  // grip (angled)
  const grip = box(0.034, 0.12, 0.055, MAT.polymer, 0, -0.1, 0.015)
  grip.rotation.x = 0.22
  g.add(grip)
  g.add(box(0.038, 0.018, 0.06, MAT.darkMetal, 0, -0.158, 0.028)) // baseplate
  // trigger guard
  g.add(box(0.01, 0.012, 0.06, MAT.darkMetal, 0, -0.058, -0.045))
  // slide serrations hint
  for (let i = 0; i < 3; i++) g.add(box(0.037, 0.03, 0.006, MAT.gunmetal, 0, 0.015, 0.0 - i * 0.012))
  const muzzle = addMuzzle(g, 0, 0.008, -0.21)
  return { group: g, ...muzzle }
}

const BUILDERS = { rifle: buildRifle, shotgun: buildShotgun, pistol: buildPistol }

// Builds all three viewmodels (hidden except active). Caller attaches group to camera.
export function buildWeaponRig() {
  const rig = new THREE.Group()
  const models = {}
  for (const id of WEAPON_ORDER) {
    const m = BUILDERS[id]()
    m.group.visible = false
    // hands: simple gloved mitts gripping the weapon
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x2e2a24, roughness: 0.95 })
    const handR = box(0.055, 0.05, 0.09, gloveMat, 0, -0.09, id === 'pistol' ? 0.03 : 0.08)
    handR.rotation.x = id === 'pistol' ? 0.5 : 0.9
    m.group.add(handR)
    if (id !== 'pistol') {
      const handL = box(0.05, 0.045, 0.08, gloveMat, 0, -0.075, id === 'rifle' ? -0.33 : -0.27)
      handL.rotation.x = 1.1
      m.group.add(handL)
      m.leftHand = handL
    }
    rig.add(m.group)
    models[id] = m
  }
  return { rig, models }
}
