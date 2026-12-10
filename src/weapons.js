// Weapon definitions + realistic first-person viewmodels built from primitives:
// rails, serrations, ejection ports, stippled grips, side saddles with shells,
// proper iron/optic sights (which align to the centre of the screen on ADS),
// and gloved hands with fingers wrapped around the grips.
import * as THREE from 'three'
import { flashTexture, signTexture } from './textures.js'

export const WEAPONS = {
  rifle: {
    id: 'rifle', name: 'AR-15 · AUTO', slot: 1, levelReq: 3,
    damage: 34, headMult: 3.2, rpm: 620, auto: true, pellets: 1,
    magSize: 30, startReserve: 120, maxReserve: 360,
    reloadTime: 1.6, spreadHip: 0.016, spreadAds: 0.0025,
    recoil: 0.011, kick: 0.045, range: 220, adsFov: 52,
    sfx: 'rifle', pumpDelay: 0,
  },
  shotgun: {
    id: 'shotgun', name: 'M870 · PUMP', slot: 2, levelReq: 2,
    damage: 12, headMult: 2.0, rpm: 75, auto: false, pellets: 8,
    magSize: 6, startReserve: 30, maxReserve: 96,
    reloadTime: 2.3, spreadHip: 0.07, spreadAds: 0.045,
    recoil: 0.055, kick: 0.11, range: 70, adsFov: 58,
    sfx: 'shotgun', pumpDelay: 0.45,
  },
  pistol: {
    id: 'pistol', name: 'M9 · SIDEARM', slot: 3, levelReq: 1,
    damage: 52, headMult: 3.0, rpm: 360, auto: false, pellets: 1,
    magSize: 12, startReserve: 84, maxReserve: 240,
    reloadTime: 1.15, spreadHip: 0.011, spreadAds: 0.002,
    recoil: 0.02, kick: 0.06, range: 160, adsFov: 48,
    sfx: 'pistol', pumpDelay: 0,
  },
}

export const WEAPON_ORDER = ['rifle', 'shotgun', 'pistol']

function makeGripTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')
  x.fillStyle = '#25262b'; x.fillRect(0, 0, 128, 128)
  let s = 12345
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
  for (let i = 0; i < 1100; i++) {
    x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.28)'
    x.beginPath(); x.arc(rnd() * 128, rnd() * 128, 0.8 + rnd() * 1.4, 0, Math.PI * 2); x.fill()
  }
  x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 3
  for (let i = -2; i < 10; i++) {
    x.beginPath(); x.moveTo(i * 18, 0); x.lineTo(i * 18 + 40, 128); x.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const MAT = {
  gunmetal: new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.42, metalness: 0.78 }),
  wornMetal: new THREE.MeshStandardMaterial({ color: 0x43464b, roughness: 0.38, metalness: 0.85 }),
  darkMetal: new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.52, metalness: 0.65 }),
  rail: new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.6, metalness: 0.45 }),
  polymer: new THREE.MeshStandardMaterial({ color: 0x33363a, roughness: 0.88, metalness: 0.08 }),
  grip: new THREE.MeshStandardMaterial({ map: makeGripTexture(), roughness: 0.95, metalness: 0.02 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.98, metalness: 0 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6e4f30, roughness: 0.72, metalness: 0.0 }),
  barrel: new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.32, metalness: 0.88 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xb08d3e, roughness: 0.35, metalness: 0.9 }),
  sightGlass: new THREE.MeshStandardMaterial({ color: 0x11303a, roughness: 0.15, metalness: 0.4, emissive: 0x1a4a55, emissiveIntensity: 0.6 }),
  shellRed: new THREE.MeshStandardMaterial({ color: 0xa83226, roughness: 0.5, metalness: 0.2 }),
  whiteDot: new THREE.MeshBasicMaterial({ color: 0xe8f0e2 }),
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
  // receiver with ejection port, brass deflector, forward assist, pin details
  g.add(box(0.052, 0.082, 0.36, MAT.gunmetal, 0, 0, -0.04))
  g.add(box(0.056, 0.03, 0.1, MAT.darkMetal, 0.004, 0.012, -0.09)) // dust cover area
  const deflector = box(0.02, 0.028, 0.035, MAT.wornMetal, 0.032, 0.005, -0.03)
  deflector.rotation.z = -0.4
  g.add(deflector)
  const fa = cyl(0.009, 0.009, 0.025, MAT.darkMetal, 0.03, -0.012, 0.015)
  fa.rotation.z = Math.PI / 2.4
  g.add(fa)
  g.add(box(0.056, 0.012, 0.05, MAT.darkMetal, 0, -0.028, 0.06)) // takedown area
  // top Picatinny rail with slots
  g.add(box(0.034, 0.016, 0.44, MAT.rail, 0, 0.05, -0.13))
  for (let i = 0; i < 10; i++) {
    g.add(box(0.04, 0.006, 0.014, MAT.darkMetal, 0, 0.059, -0.32 + i * 0.042))
  }
  // free-float handguard (octagonal) + side/top rail strips + vent slots
  const hg = cyl(0.033, 0.033, 0.25, MAT.polymer, 0, 0.002, -0.345, 8)
  hg.rotation.x = Math.PI / 2
  g.add(hg)
  g.add(box(0.038, 0.012, 0.22, MAT.rail, 0, 0.037, -0.345))
  for (const sx of [-1, 1]) {
    g.add(box(0.012, 0.03, 0.2, MAT.rail, sx * 0.036, 0.002, -0.345))
    for (let i = 0; i < 4; i++) {
      g.add(box(0.006, 0.014, 0.02, MAT.darkMetal, sx * 0.041, 0.01, -0.41 + i * 0.045))
    }
  }
  // gas block + tube
  g.add(box(0.03, 0.04, 0.05, MAT.darkMetal, 0, 0.028, -0.445))
  g.add(barrelZ(0.005, 0.2, MAT.wornMetal, 0, 0.042, -0.38))
  // barrel + muzzle brake with slots
  g.add(barrelZ(0.0105, 0.22, MAT.barrel, 0, 0.012, -0.53))
  const brake = barrelZ(0.017, 0.06, MAT.darkMetal, 0, 0.012, -0.625)
  g.add(brake)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    const slot = box(0.008, 0.008, 0.03, MAT.rail, Math.cos(a) * 0.017, 0.012 + Math.sin(a) * 0.017, -0.625)
    g.add(slot)
  }
  // buffer tube + adjustable stock with cheek riser and buttpad
  const tube = barrelZ(0.016, 0.17, MAT.darkMetal, 0, 0.006, 0.17)
  g.add(tube)
  const stock = box(0.048, 0.095, 0.2, MAT.polymer, 0, -0.002, 0.29)
  g.add(stock)
  g.add(box(0.05, 0.032, 0.14, MAT.polymer, 0, 0.058, 0.27)) // cheek riser
  g.add(box(0.052, 0.118, 0.028, MAT.rubber, 0, 0.0, 0.4)) // buttpad
  g.add(box(0.01, 0.03, 0.07, MAT.darkMetal, -0.028, -0.03, 0.3)) // adjustment lever
  // pistol grip (textured) + beavertail + trigger guard + trigger
  const grip = box(0.04, 0.115, 0.052, MAT.grip, 0, -0.088, 0.062)
  grip.rotation.x = 0.38
  g.add(grip)
  const beaver = box(0.038, 0.03, 0.045, MAT.polymer, 0, -0.035, 0.095)
  beaver.rotation.x = 0.5
  g.add(beaver)
  g.add(box(0.01, 0.009, 0.075, MAT.darkMetal, 0, -0.078, -0.018)) // guard bottom
  g.add(box(0.01, 0.04, 0.01, MAT.darkMetal, 0, -0.06, -0.052)) // guard front
  const trigger = box(0.008, 0.038, 0.012, MAT.wornMetal, 0, -0.056, -0.008)
  trigger.rotation.x = -0.25
  g.add(trigger)
  // selector switch (left side)
  const sel = cyl(0.009, 0.009, 0.02, MAT.wornMetal, -0.03, 0.008, 0.03)
  sel.rotation.z = Math.PI / 2
  g.add(sel)
  g.add(box(0.008, 0.014, 0.045, MAT.wornMetal, -0.038, 0.012, 0.045))
  // foregrip (angled stubby)
  const fg = box(0.038, 0.075, 0.042, MAT.grip, 0, -0.068, -0.35)
  fg.rotation.x = 0.3
  g.add(fg)
  // curved magazine: three segments + ribs
  const mag1 = box(0.037, 0.1, 0.054, MAT.darkMetal, 0, -0.09, -0.1); mag1.rotation.x = -0.1
  const mag2 = box(0.037, 0.095, 0.054, MAT.darkMetal, 0, -0.165, -0.128); mag2.rotation.x = 0.16
  const mag3 = box(0.037, 0.085, 0.054, MAT.darkMetal, 0, -0.225, -0.17); mag3.rotation.x = 0.46
  g.add(mag1, mag2, mag3)
  g.add(box(0.04, 0.01, 0.057, MAT.rail, 0, -0.145, -0.118))
  g.add(box(0.04, 0.01, 0.057, MAT.rail, 0, -0.2, -0.148))
  // charging handle
  g.add(box(0.055, 0.015, 0.03, MAT.gunmetal, 0, 0.038, 0.15))
  // --- red-dot optic: mount, tube, lenses, and the actual dot on the rear lens
  g.add(box(0.032, 0.038, 0.055, MAT.darkMetal, 0, 0.072, -0.06))
  const opticTube = barrelZ(0.021, 0.058, MAT.darkMetal, 0, 0.098, -0.06)
  g.add(opticTube)
  const rearLens = new THREE.Mesh(new THREE.CircleGeometry(0.017, 18), MAT.sightGlass)
  rearLens.position.set(0, 0.098, -0.0305)
  g.add(rearLens)
  const frontLens = new THREE.Mesh(new THREE.CircleGeometry(0.017, 18), MAT.sightGlass)
  frontLens.position.set(0, 0.098, -0.0895)
  frontLens.rotation.y = Math.PI
  g.add(frontLens)
  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(0.0038, 12),
    new THREE.MeshBasicMaterial({ color: 0xff2a18 }),
  )
  dot.position.set(0, 0.098, -0.0298)
  g.add(dot)
  // backup iron sights (front post aligns near the dot line; rear aperture block)
  g.add(box(0.007, 0.05, 0.007, MAT.darkMetal, 0, 0.075, -0.44))
  g.add(box(0.03, 0.022, 0.03, MAT.darkMetal, 0, 0.072, 0.09))
  const muzzle = addMuzzle(g, 0, 0.012, -0.66)
  return { group: g, ...muzzle }
}

function buildShotgun() {
  const g = new THREE.Group()
  // receiver with ejection port, loading gate, trigger group
  g.add(box(0.054, 0.088, 0.27, MAT.gunmetal, 0, 0, 0.02))
  g.add(box(0.058, 0.032, 0.11, MAT.darkMetal, 0.003, 0.008, -0.06)) // ejection port area
  g.add(box(0.04, 0.014, 0.1, MAT.darkMetal, 0, -0.048, 0.0)) // loading gate
  g.add(box(0.036, 0.012, 0.38, MAT.rail, 0, 0.05, -0.16)) // vent rib base
  g.add(box(0.01, 0.009, 0.075, MAT.darkMetal, 0, -0.078, -0.018))
  g.add(box(0.01, 0.04, 0.01, MAT.darkMetal, 0, -0.06, -0.052))
  const trigger = box(0.008, 0.038, 0.012, MAT.wornMetal, 0, -0.056, -0.008)
  trigger.rotation.x = -0.25
  g.add(trigger)
  const safety = cyl(0.008, 0.008, 0.062, MAT.wornMetal, 0, -0.005, 0.1)
  safety.rotation.z = Math.PI / 2
  g.add(safety)
  // barrel + choke + magazine tube + cap + barrel band
  g.add(barrelZ(0.0135, 0.42, MAT.barrel, 0, 0.028, -0.35))
  g.add(barrelZ(0.015, 0.045, MAT.wornMetal, 0, 0.028, -0.565))
  g.add(barrelZ(0.0115, 0.36, MAT.darkMetal, 0, -0.014, -0.31))
  g.add(barrelZ(0.017, 0.032, MAT.gunmetal, 0, -0.014, -0.495)) // mag cap
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0045, 8, 18), MAT.wornMetal)
  band.position.set(0, 0.007, -0.2)
  band.castShadow = true
  g.add(band)
  // heat shield with slots
  g.add(box(0.036, 0.011, 0.3, MAT.darkMetal, 0, 0.047, -0.32))
  for (let i = 0; i < 5; i++) {
    g.add(box(0.005, 0.013, 0.016, MAT.rail, -0.011, 0.047, -0.42 + i * 0.05))
    g.add(box(0.005, 0.013, 0.016, MAT.rail, 0.011, 0.047, -0.42 + i * 0.05))
  }
  // pump forend: wood core + grip ribs (slides on pump anim via userData)
  const pump = new THREE.Group()
  const pumpCore = cyl(0.027, 0.027, 0.15, MAT.wood, 0, 0, 0)
  pumpCore.rotation.x = Math.PI / 2
  pump.add(pumpCore)
  for (const rz of [-0.045, 0, 0.045]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.0285, 0.0045, 8, 18), MAT.wood)
    rib.position.z = rz
    rib.castShadow = true
    pump.add(rib)
  }
  pump.position.set(0, -0.014, -0.28)
  g.add(pump)
  g.userData.pump = pump
  // bead sight (brass ball at the muzzle — aligns to centre on ADS)
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), MAT.brass)
  bead.position.set(0, 0.05, -0.545)
  bead.castShadow = true
  g.add(bead)
  // side saddle (left, visible from the shooter's side) with loaded shells
  g.add(box(0.014, 0.052, 0.17, MAT.darkMetal, -0.034, 0.01, -0.05))
  for (let i = 0; i < 4; i++) {
    const shell = barrelZ(0.0085, 0.052, MAT.shellRed, -0.044, 0.01, -0.115 + i * 0.042)
    const brassTip = barrelZ(0.0088, 0.014, MAT.brass, -0.044, 0.01, -0.088 + i * 0.042)
    g.add(shell, brassTip)
  }
  // Monte-Carlo wood stock: wrist, comb, buttpad
  const wrist = box(0.044, 0.07, 0.11, MAT.wood, 0, -0.055, 0.1)
  wrist.rotation.x = 0.45
  g.add(wrist)
  const stock = box(0.046, 0.095, 0.21, MAT.wood, 0, -0.028, 0.25)
  stock.rotation.x = 0.16
  g.add(stock)
  const comb = box(0.044, 0.032, 0.16, MAT.wood, 0, 0.028, 0.24)
  comb.rotation.x = 0.16
  g.add(comb)
  const pad = box(0.05, 0.115, 0.026, MAT.rubber, 0, -0.048, 0.362)
  pad.rotation.x = 0.16
  g.add(pad)
  const muzzle = addMuzzle(g, 0, 0.028, -0.6)
  return { group: g, ...muzzle }
}

function buildPistol() {
  const g = new THREE.Group()
  // slide with top rib, rear/front serrations, barrel + crown, recoil plug
  g.add(box(0.036, 0.042, 0.2, MAT.darkMetal, 0, 0.016, -0.085))
  g.add(box(0.013, 0.008, 0.18, MAT.wornMetal, 0, 0.04, -0.085))
  for (let i = 0; i < 5; i++) {
    const s = box(0.038, 0.03, 0.005, MAT.gunmetal, 0, 0.016, 0.002 - i * 0.011)
    s.rotation.x = 0.3
    g.add(s)
  }
  for (let i = 0; i < 3; i++) {
    const s = box(0.038, 0.03, 0.005, MAT.gunmetal, 0, 0.016, -0.15 - i * 0.011)
    s.rotation.x = -0.3
    g.add(s)
  }
  g.add(barrelZ(0.0095, 0.028, MAT.barrel, 0, 0.01, -0.192))
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.0105, 0.0028, 8, 16), MAT.wornMetal)
  crown.position.set(0, 0.01, -0.205)
  g.add(crown)
  g.add(barrelZ(0.008, 0.02, MAT.gunmetal, 0, -0.012, -0.188)) // recoil spring plug
  // frame + dust-cover rail + slide stop / takedown details
  g.add(box(0.033, 0.032, 0.16, MAT.gunmetal, 0, -0.032, -0.075))
  g.add(box(0.029, 0.013, 0.07, MAT.darkMetal, 0, -0.054, -0.13))
  g.add(box(0.005, 0.014, 0.03, MAT.darkMetal, -0.018, -0.02, -0.02))
  g.add(box(0.005, 0.012, 0.05, MAT.darkMetal, 0.018, -0.024, -0.09))
  // slide marking on the left flat
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.023),
    new THREE.MeshStandardMaterial({ map: signTexture('9×19', '', '#24262a', '#c8ccd0', 21), roughness: 0.5, metalness: 0.4 }))
  mark.position.set(-0.0185, 0.016, -0.09)
  mark.rotation.y = -Math.PI / 2
  g.add(mark)
  // sights: rear notch posts with dots + front blade with dot
  for (const sx of [-0.009, 0.009]) {
    g.add(box(0.008, 0.017, 0.008, MAT.darkMetal, sx, 0.047, 0.012))
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 6), MAT.whiteDot)
    d.position.set(sx, 0.047, 0.0165)
    g.add(d)
  }
  g.add(box(0.005, 0.019, 0.006, MAT.darkMetal, 0, 0.048, -0.165))
  const fd = new THREE.Mesh(new THREE.SphereGeometry(0.0026, 8, 6), MAT.whiteDot)
  fd.position.set(0, 0.052, -0.161)
  g.add(fd)
  // grip: stippled frame, beavertail, mag release, baseplate
  const grip = box(0.035, 0.125, 0.058, MAT.grip, 0, -0.105, 0.018)
  grip.rotation.x = 0.22
  g.add(grip)
  const beaver = box(0.033, 0.035, 0.03, MAT.gunmetal, 0, -0.04, 0.045)
  beaver.rotation.x = 0.35
  g.add(beaver)
  for (let i = 0; i < 3; i++) {
    const groove = box(0.037, 0.008, 0.012, MAT.darkMetal, 0, -0.085 - i * 0.026, -0.008 + i * 0.006)
    groove.rotation.x = 0.22
    g.add(groove)
  }
  const magBtn = cyl(0.007, 0.007, 0.012, MAT.darkMetal, -0.02, -0.068, 0.005)
  magBtn.rotation.z = Math.PI / 2
  g.add(magBtn)
  const baseplate = box(0.04, 0.017, 0.062, MAT.darkMetal, 0, -0.165, 0.032)
  baseplate.rotation.x = 0.22
  g.add(baseplate)
  // trigger guard + curved trigger blade
  g.add(box(0.009, 0.009, 0.068, MAT.gunmetal, 0, -0.063, -0.045))
  g.add(box(0.009, 0.04, 0.01, MAT.gunmetal, 0, -0.048, -0.075))
  const trigger = box(0.008, 0.042, 0.011, MAT.wornMetal, 0, -0.052, -0.04)
  trigger.rotation.x = -0.3
  g.add(trigger)
  const muzzle = addMuzzle(g, 0, 0.01, -0.215)
  return { group: g, ...muzzle }
}

const BUILDERS = { rifle: buildRifle, shotgun: buildShotgun, pistol: buildPistol }

const HAND_GEO = {
  palm: new THREE.SphereGeometry(1, 12, 10),
  finger: new THREE.CapsuleGeometry(0.012, 0.05, 3, 6),
  sleeve: new THREE.CylinderGeometry(0.044, 0.054, 0.16, 10),
}

// Gloved hand with curled fingers, thumb, knuckle pad and a jacket sleeve.
// Local space: palm at origin, fingers point -Y and curl toward +Z.
function makeHandGlove(side, gloveMat, sleeveMat) {
  const hand = new THREE.Group()
  const palm = new THREE.Mesh(HAND_GEO.palm, gloveMat)
  palm.scale.set(0.052, 0.068, 0.034)
  palm.castShadow = true
  hand.add(palm)
  const knuckle = new THREE.Mesh(HAND_GEO.palm, gloveMat)
  knuckle.scale.set(0.05, 0.03, 0.04)
  knuckle.position.set(0, 0.04, -0.008)
  hand.add(knuckle)
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(HAND_GEO.finger, gloveMat)
    f.position.set(-0.036 + i * 0.024, -0.095, 0.012)
    f.rotation.x = 1.05
    f.rotation.z = (i - 1.5) * -0.12
    f.castShadow = true
    hand.add(f)
  }
  const thumb = new THREE.Mesh(HAND_GEO.finger, gloveMat)
  thumb.position.set(-side * 0.05, -0.05, 0.015)
  thumb.rotation.z = side * 0.9
  thumb.rotation.x = 0.4
  hand.add(thumb)
  const sleeve = new THREE.Mesh(HAND_GEO.sleeve, sleeveMat)
  sleeve.position.set(0, 0.13, -0.015)
  sleeve.castShadow = true
  hand.add(sleeve)
  return hand
}

// Builds all three viewmodels (hidden except active). Caller attaches group to camera.
export function buildWeaponRig() {
  const rig = new THREE.Group()
  const models = {}
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x35302a, roughness: 0.92 })
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x4c5548, roughness: 0.98 })
  for (const id of WEAPON_ORDER) {
    const m = BUILDERS[id]()
    m.group.visible = false
    // right (firing) hand on the grip
    const handR = makeHandGlove(1, gloveMat, sleeveMat)
    if (id === 'pistol') { handR.position.set(0, -0.095, 0.035); handR.rotation.x = 0.5 }
    else { handR.position.set(0, -0.09, 0.08); handR.rotation.x = 0.9 }
    m.group.add(handR)
    // support hand: forend grip on rifle/shotgun, two-handed grip on the pistol
    const handL = makeHandGlove(-1, gloveMat, sleeveMat)
    if (id === 'rifle') { handL.position.set(0, -0.075, -0.33); handL.rotation.x = 1.1 }
    else if (id === 'shotgun') { handL.position.set(0, -0.075, -0.27); handL.rotation.x = 1.1 }
    else { handL.position.set(0, -0.125, -0.03); handL.rotation.x = 0.55 }
    m.group.add(handL)
    m.leftHand = handL
    rig.add(m.group)
    models[id] = m
  }
  return { rig, models }
}
