// Deadfall Protocol — game core: renderer, player controller, shooting,
// waves, pickups, HUD, minimap, menu/pause/game-over flow, touch controls.
import * as THREE from 'three'
import { buildMap, MAPS } from './maps.js'
import { Zombie, ZOMBIE_TYPES, setFaceTextures, getFaceMaterials, setSlotOutfit, getSlotOutfit, hasLOS } from './zombie.js'
import { WEAPONS, WEAPON_ORDER, buildWeaponRig } from './weapons.js'
import { Sfx } from './audio.js'
import { loadFaceTextures, analyzeOutfit, FACE_COUNT } from './faces.js'
import { glowTexture } from './textures.js'

const $ = (id) => document.getElementById(id)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const lerp = (a, b, t) => a + (b - a) * t

function storeGet(k, dflt) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : dflt } catch { return dflt } }
function storeSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* ignore */ } }

// ------------------------------------------------------------ settings
const settings = Object.assign({ sens: 1, volume: 0.8, quality: 'high', muted: false },
  storeGet('deadfall_settings', {}))
function saveSettings() { storeSet('deadfall_settings', settings) }

// ------------------------------------------------------------ progression (weapon unlocks)
const XP_THRESHOLDS = [0, 400, 1100, 2200, 3800, 6000, 9000, 13000]
function levelForXp(xp) {
  let lv = 1
  while (lv < XP_THRESHOLDS.length && xp >= XP_THRESHOLDS[lv]) lv++
  return lv
}
const progress = Object.assign({ xp: 0, kills: 0 }, storeGet('deadfall_progress', {}))
function isUnlocked(id) { return levelForXp(progress.xp) >= (WEAPONS[id].levelReq || 1) }
function refreshArsenalUI() {
  const lv = levelForXp(progress.xp)
  for (const id of WEAPON_ORDER) {
    const el = $(`unlock-${id}`)
    if (!el) continue
    const w = WEAPONS[id]
    if (isUnlocked(id)) {
      el.textContent = id === G.currentWeapon ? `EQUIPPED · LV ${w.levelReq}` : `UNLOCKED · LV ${w.levelReq}`
      el.classList.remove('locked')
    } else {
      el.textContent = `LOCKED · LV ${w.levelReq}`
      el.classList.add('locked')
    }
  }
  const bar = $('xpBar'), txt = $('xpText')
  if (bar && txt) {
    const cur = XP_THRESHOLDS[lv - 1] || 0
    const next = XP_THRESHOLDS[lv]
    const pct = next ? Math.min(100, ((progress.xp - cur) / (next - cur)) * 100) : 100
    bar.style.width = pct.toFixed(1) + '%'
    txt.textContent = next
      ? `LV ${lv} · ${progress.xp} XP · ${next - progress.xp} XP TO LV ${lv + 1} · ${progress.kills} LIFETIME KILLS`
      : `LV ${lv} · ${progress.xp} XP · MAX LEVEL · ${progress.kills} LIFETIME KILLS`
  }
}
function awardXP(n) {
  if (n <= 0) return
  const beforeLevel = levelForXp(progress.xp)
  const beforeUnlocked = WEAPON_ORDER.filter(isUnlocked)
  progress.xp += n
  storeSet('deadfall_progress', progress)
  const afterLevel = levelForXp(progress.xp)
  refreshArsenalUI()
  if (typeof updateWeaponHUD === 'function') updateWeaponHUD(true)
  if (afterLevel > beforeLevel) {
    const newly = WEAPON_ORDER.filter((id) => isUnlocked(id) && !beforeUnlocked.includes(id))
    if (newly.length && G.mode === 'playing') {
      const names = newly.map((id) => WEAPONS[id].name).join(' + ')
      showBanner('LEVEL UP', `${names} UNLOCKED`)
      sfx.waveHorn(); sfx.pickup()
    } else if (newly.length) {
      toast(`ARSENAL: ${newly.map((id) => WEAPONS[id].name).join(' + ')} UNLOCKED`)
    }
  }
}

// ------------------------------------------------------------ state
const G = {
  mode: 'loading', // loading -> menu -> playing <-> paused -> over
  mapId: 'city',
  scene: null, mapData: null,
  zombies: [], pickups: [],
  player: null,
  currentWeapon: 'rifle',
  ammo: {}, // id -> {mag, reserve}
  fireCd: 0, reloading: false, reloadT: 0, reloadDur: 0,
  switching: 0, switchTarget: null,
  pumpT: -1, pumpBaseZ: 0,
  kick: 0, recoilPitch: 0, trauma: 0, adsAmt: 0, adsHeld: false,
  wave: 0, spawnQueue: [], spawnTimer: 0, spawnInterval: 2, aliveCap: 10,
  intermission: 0, // >0 between waves
  stats: null,
  elapsed: 0,
  menuScene: null, menuMapData: null, menuZombies: [],
  faceTextures: [], customFaceUrls: {},
  bannerT: 0, toastT: 0, hitmarkT: 0, hitmarkKind: '',
  flashlight: false,
  deathT: 0,
}

const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0
if (isTouch) document.body.classList.add('touch')

// ------------------------------------------------------------ audio
const sfx = new Sfx()
sfx.volume = settings.volume
sfx.muted = !!settings.muted
window.addEventListener('pointerdown', () => sfx.init(), { once: false })
window.addEventListener('keydown', () => sfx.init())

// ------------------------------------------------------------ renderer / camera
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05
renderer.shadowMap.type = THREE.PCFSoftShadowMap
$('viewport').appendChild(renderer.domElement)

const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 900)
camera.rotation.order = 'YXZ'
camera.position.set(0, 14, 34)

function applyQuality() {
  const q = settings.quality
  const dpr = window.devicePixelRatio || 1
  renderer.setPixelRatio(q === 'high' ? Math.min(dpr, 2) : q === 'medium' ? Math.min(dpr, 1.5) : 1)
  renderer.setSize(innerWidth, innerHeight)
  const shadows = q !== 'low'
  if (renderer.shadowMap.enabled !== shadows) {
    renderer.shadowMap.enabled = shadows
    for (const sc of [G.scene, G.menuScene]) {
      if (!sc) continue
      sc.traverse((o) => { if (o.isMesh && o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.needsUpdate = true) })
    }
  }
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
})

// flashlight (attached to camera)
const flashlight = new THREE.SpotLight(0xfff1cf, 0, 75, 0.46, 0.55, 1.3)
// Mounted ahead of the muzzle so the cone doesn't blow out the viewmodel.
flashlight.position.set(0.27, -0.36, -0.85)
flashlight.target.position.set(0, -0.05, -14)
camera.add(flashlight, flashlight.target)

// Interior light: one reusable point light that follows the player and fades
// up inside enterable buildings (see map interiors).
const interiorLight = new THREE.PointLight(0xffd9a0, 0, 19, 1.6)

// ------------------------------------------------------------ weapon rig
const rig = buildWeaponRig()
rig.rig.visible = false
camera.add(rig.rig)
const HIP_POS = {
  rifle: new THREE.Vector3(0.22, -0.25, -0.7),
  shotgun: new THREE.Vector3(0.21, -0.255, -0.68),
  pistol: new THREE.Vector3(0.155, -0.22, -0.5),
}
const ADS_POS = {
  // rifle optic tube centre sits at local y 0.098 — rig y -0.098 puts it dead
  // centre, and z -0.5 brings the bore close enough to aim through
  rifle: new THREE.Vector3(0, -0.098, -0.5),
  shotgun: new THREE.Vector3(0, -0.05, -0.6),
  pistol: new THREE.Vector3(0, -0.044, -0.55),
}

// ------------------------------------------------------------ particles
const PMAX = 900
const pPos = new Float32Array(PMAX * 3)
const pCol = new Float32Array(PMAX * 3)
const pVel = new Float32Array(PMAX * 3)
const pLife = new Float32Array(PMAX)
const pLife0 = new Float32Array(PMAX)
const pGrav = new Float32Array(PMAX)
for (let i = 0; i < PMAX; i++) { pPos[i * 3 + 1] = -100 }
let pCursor = 0
function makeParticles(scene) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pPos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(pCol, 3))
  const mat = new THREE.PointsMaterial({
    size: 0.15, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, sizeAttenuation: true,
    map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)'),
  })
  const pts = new THREE.Points(geo, mat)
  pts.frustumCulled = false
  pts.userData.noShoot = true
  scene.add(pts)
  return pts
}
let particlePoints = null
function burst(pos, color, count, speed = 3.2, life = 0.5, grav = 5, up = 1.2) {
  const c = new THREE.Color(color)
  for (let n = 0; n < count; n++) {
    const i = pCursor; pCursor = (pCursor + 1) % PMAX
    pPos[i * 3] = pos.x; pPos[i * 3 + 1] = pos.y; pPos[i * 3 + 2] = pos.z
    const a = Math.random() * Math.PI * 2
    const e = Math.random() - 0.35
    const sp = speed * (0.3 + Math.random() * 0.9)
    pVel[i * 3] = Math.cos(a) * sp
    pVel[i * 3 + 1] = (e + up * 0.4) * sp
    pVel[i * 3 + 2] = Math.sin(a) * sp
    const jitter = 0.75 + Math.random() * 0.45
    pCol[i * 3] = c.r * jitter; pCol[i * 3 + 1] = c.g * jitter; pCol[i * 3 + 2] = c.b * jitter
    pLife[i] = pLife0[i] = life * (0.5 + Math.random() * 0.8)
    pGrav[i] = grav
  }
}
function updateParticles(dt) {
  if (!particlePoints) return
  for (let i = 0; i < PMAX; i++) {
    if (pLife[i] <= 0) continue
    pLife[i] -= dt
    if (pLife[i] <= 0) { pPos[i * 3 + 1] = -100; continue }
    pVel[i * 3 + 1] -= pGrav[i] * dt
    if (pGrav[i] < 0) { // dust drifts up/out—dampen
      pVel[i * 3] *= 0.98; pVel[i * 3 + 1] *= 0.98; pVel[i * 3 + 2] *= 0.98
    }
    pPos[i * 3] += pVel[i * 3] * dt
    pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt
    pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt
    if (pPos[i * 3 + 1] < 0.03) { pPos[i * 3 + 1] = 0.03; pVel[i * 3 + 1] = 0 }
  }
  particlePoints.geometry.attributes.position.needsUpdate = true
  particlePoints.geometry.attributes.color.needsUpdate = true
}

// ------------------------------------------------------------ tracers
const tracers = []
function makeTracers(scene) {
  for (const t of tracers) scene.remove(t.mesh)
  tracers.length = 0
  const geo = new THREE.BoxGeometry(0.016, 0.016, 1)
  for (let i = 0; i < 26; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.visible = false
    mesh.userData.noShoot = true
    scene.add(mesh)
    tracers.push({ mesh, t: 0, dur: 0.07 })
  }
}
let tracerIdx = 0
const _tv = new THREE.Vector3()
function spawnTracer(from, to, color = 0xffd9a0, dur = 0.07) {
  const tr = tracers[tracerIdx++ % tracers.length]
  if (!tr) return
  const len = from.distanceTo(to)
  if (len < 0.5) return
  tr.mesh.visible = true
  tr.mesh.material.color.setHex(color)
  tr.mesh.position.copy(from).add(to).multiplyScalar(0.5)
  tr.mesh.lookAt(to)
  tr.mesh.scale.set(1, 1, len)
  tr.t = dur; tr.dur = dur
  tr.mesh.material.opacity = 0.85
}
function updateTracers(dt) {
  for (const tr of tracers) {
    if (tr.t <= 0) continue
    tr.t -= dt
    tr.mesh.material.opacity = Math.max(0, (tr.t / tr.dur)) * 0.85
    if (tr.t <= 0) tr.mesh.visible = false
  }
}

// ------------------------------------------------------------ pickups
const pickupGlowTex = glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)')
function makePickupMesh(type) {
  const g = new THREE.Group()
  if (type === 'ammo') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.38),
      new THREE.MeshStandardMaterial({ color: 0x3f6b2a, roughness: 0.7, metalness: 0.3 }))
    box.position.y = 0.45; box.castShadow = true
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 0.41),
      new THREE.MeshStandardMaterial({ color: 0xd8b94a, roughness: 0.6 }))
    lid.position.y = 0.65
    g.add(box, lid)
  } else {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.55 }))
    box.position.y = 0.45; box.castShadow = true
    const red = new THREE.MeshStandardMaterial({ color: 0xc22418, roughness: 0.6 })
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.03), red)
    c1.position.set(0, 0.45, 0.26)
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.03), red)
    c2.position.set(0, 0.45, 0.26)
    const c3 = c1.clone(); c3.position.z = -0.26; c3.rotation.y = Math.PI
    const c4 = c2.clone(); c4.position.z = -0.26; c4.rotation.y = Math.PI
    g.add(box, c1, c2, c3, c4)
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: pickupGlowTex, color: type === 'ammo' ? 0x9fe870 : 0xff8a7a,
    transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
  }))
  glow.scale.set(1.5, 1.5, 1)
  glow.position.y = 0.5
  g.add(glow)
  return g
}
function spawnPickup(type, pos) {
  const mesh = makePickupMesh(type)
  mesh.position.set(pos.x, 0, pos.z)
  G.scene.add(mesh)
  G.pickups.push({ mesh, type, life: 25, phase: Math.random() * 6 })
}
function updatePickups(dt) {
  const pp = G.player.pos
  let nearestPrompt = null
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const p = G.pickups[i]
    p.life -= dt
    p.phase += dt * 2.4
    p.mesh.rotation.y += dt * 1.4
    p.mesh.position.y = Math.sin(p.phase) * 0.09
    p.mesh.visible = !(p.life < 3 && Math.sin(p.phase * 6) > 0.3)
    const d = Math.hypot(p.mesh.position.x - pp.x, p.mesh.position.z - pp.z)
    if (d < 3.4) nearestPrompt = p
    if (d < 1.5) {
      if (p.type === 'health') {
        if (G.player.health < 100) {
          G.player.health = Math.min(100, G.player.health + 35)
          toast('+35 HEALTH')
          sfx.pickup()
          burst(new THREE.Vector3(p.mesh.position.x, 1, p.mesh.position.z), 0xff6a5a, 14, 1.6, 0.5, -1, 1)
          G.scene.remove(p.mesh)
          G.pickups.splice(i, 1)
          continue
        }
      } else {
        let gained = 0
        for (const id of WEAPON_ORDER) {
          const a = G.ammo[id], w = WEAPONS[id]
          const add = id === 'rifle' ? 60 : id === 'shotgun' ? 12 : 36
          const can = Math.min(add, w.maxReserve - a.reserve)
          if (can > 0) { a.reserve += can; gained += can }
        }
        if (gained > 0) {
          toast(`+${gained} AMMO`)
          sfx.pickup()
          burst(new THREE.Vector3(p.mesh.position.x, 1, p.mesh.position.z), 0xb8e86a, 14, 1.6, 0.5, -1, 1)
          G.scene.remove(p.mesh)
          G.pickups.splice(i, 1)
          continue
        }
      }
    }
    if (p.life <= 0) {
      G.scene.remove(p.mesh)
      G.pickups.splice(i, 1)
    }
  }
  const el = $('pickupPrompt')
  if (nearestPrompt && G.mode === 'playing') {
    el.textContent = nearestPrompt.type === 'ammo' ? '◆ AMMO CACHE' : '◆ MEDKIT'
    el.classList.remove('hidden')
  } else el.classList.add('hidden')
}

// ------------------------------------------------------------ input
const keys = new Set()
let firing = false
let touchAim = false
const touchMove = { x: 0, y: 0 }

addEventListener('keydown', (e) => {
  if (e.repeat) { keys.add(e.code); return }
  keys.add(e.code)
  if (G.mode !== 'playing') return
  if (e.code === 'KeyR') startReload()
  else if (e.code === 'Digit1') switchWeapon('rifle')
  else if (e.code === 'Digit2') switchWeapon('shotgun')
  else if (e.code === 'Digit3') switchWeapon('pistol')
  else if (e.code === 'KeyF') toggleFlashlight()
  else if (e.code === 'KeyM') toggleMute()
  if (e.code === 'Space') e.preventDefault()
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('contextmenu', (e) => { if (G.mode === 'playing') e.preventDefault() })

let adsHeld = false
addEventListener('mousedown', (e) => {
  if (G.mode !== 'playing') return
  if (!isTouch && document.pointerLockElement !== renderer.domElement) return
  if (e.button === 0) { firing = true; if (!WEAPONS[G.currentWeapon].auto) tryShoot() }
  if (e.button === 2) adsHeld = true
})
addEventListener('mouseup', (e) => {
  if (e.button === 0) firing = false
  if (e.button === 2) adsHeld = false
})
addEventListener('mousemove', (e) => {
  if (G.mode !== 'playing' || document.pointerLockElement !== renderer.domElement) return
  const sens = 0.0022 * settings.sens * (1 - G.adsAmt * 0.35)
  G.player.yaw -= e.movementX * sens
  G.player.pitch = clamp(G.player.pitch - e.movementY * sens, -1.45, 1.45)
})
addEventListener('wheel', (e) => {
  if (G.mode !== 'playing') return
  const owned = WEAPON_ORDER.filter(isUnlocked)
  if (owned.length < 2) return
  const i = owned.indexOf(G.currentWeapon)
  const n = owned[(i + (e.deltaY > 0 ? 1 : owned.length - 1)) % owned.length]
  switchWeapon(n)
}, { passive: true })

function lockPointer() {
  if (isTouch || document.pointerLockElement === renderer.domElement) return
  try {
    const p = renderer.domElement.requestPointerLock({ unadjustedMovement: true })
    if (p && p.catch) p.catch(() => {
      // Chrome rejects re-locks within ~1.25s of exiting; retry once shortly.
      setTimeout(() => {
        if (G.mode === 'playing' && !document.pointerLockElement) {
          try { const p2 = renderer.domElement.requestPointerLock(); if (p2 && p2.catch) p2.catch(() => {}) } catch { /* click canvas */ }
        }
      }, 400)
    })
  } catch {
    try { renderer.domElement.requestPointerLock() } catch { /* user can click Resume */ }
  }
}
// Recovery: clicking the view during play re-locks if lock was lost/rejected.
renderer.domElement.addEventListener('click', () => {
  if (G.mode === 'playing' && !isTouch) lockPointer()
})
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement
  if (!locked && G.mode === 'playing' && !isTouch) {
    G.mode = 'paused'
    firing = false; adsHeld = false
    $('pauseStats').textContent = `Wave ${G.wave} · Kills ${G.stats.kills} · Score ${G.stats.score}`
    $('pauseScreen').classList.remove('hidden')
    $('hud').classList.add('hidden')
  }
})

// ------------- touch controls
if (isTouch) {
  const joyBase = $('joyBase'), joyNub = $('joyNub')
  let joyId = null
  const joyCenter = () => { const r = joyBase.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }
  joyBase.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joyBase.setPointerCapture(e.pointerId) })
  joyBase.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyId) return
    const [cx, cy] = joyCenter()
    let dx = e.clientX - cx, dy = e.clientY - cy
    const d = Math.hypot(dx, dy), max = 42
    if (d > max) { dx *= max / d; dy *= max / d }
    joyNub.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`
    touchMove.x = dx / max; touchMove.y = dy / max
  })
  const joyEnd = (e) => {
    if (e.pointerId !== joyId) return
    joyId = null; touchMove.x = touchMove.y = 0
    joyNub.style.transform = 'translate(-50%,-50%)'
  }
  joyBase.addEventListener('pointerup', joyEnd)
  joyBase.addEventListener('pointercancel', joyEnd)

  // drag-to-look on the viewport
  let lookId = null, lastLX = 0, lastLY = 0
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (G.mode !== 'playing') return
    lookId = e.pointerId; lastLX = e.clientX; lastLY = e.clientY
  })
  addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId || G.mode !== 'playing') return
    const sens = 0.0045 * settings.sens
    G.player.yaw -= (e.clientX - lastLX) * sens
    G.player.pitch = clamp(G.player.pitch - (e.clientY - lastLY) * sens, -1.45, 1.45)
    lastLX = e.clientX; lastLY = e.clientY
  })
  addEventListener('pointerup', (e) => { if (e.pointerId === lookId) lookId = null })

  const bindBtn = (id, down, up) => {
    const el = $(id)
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); down() })
    if (up) el.addEventListener('pointerup', () => up())
    el.addEventListener('pointercancel', () => up && up())
  }
  bindBtn('btnFire', () => { firing = true; if (!WEAPONS[G.currentWeapon].auto) tryShoot() }, () => { firing = false })
  bindBtn('btnJump', () => { G.player.wantJump = true })
  bindBtn('btnReload', () => startReload())
  bindBtn('btnAim', () => { touchAim = !touchAim; $('btnAim').style.background = touchAim ? 'rgba(200,210,74,.5)' : '' })
}

// ------------------------------------------------------------ player
function resetPlayer(mapData) {
  const s = mapData.playerSpawn
  return {
    pos: new THREE.Vector3(s.x, 0, s.z),
    feetY: 0, velY: 0, grounded: true,
    vel: new THREE.Vector3(),
    yaw: s.yaw || 0, pitch: 0,
    health: 100, lastHurt: -10,
    stamina: 100, exhausted: false, sprintDelay: 0,
    bobPhase: 0, bobAmt: 0, landDip: 0, stepAcc: 0,
    wantJump: false, crouchAmt: 0,
  }
}

function collideCircle(pos, radius, colliders, feetY, marginTop = 0.35) {
  for (const c of colliders) {
    if (c.top !== undefined && feetY > c.top - marginTop) continue
    const minX = c.minX - radius, maxX = c.maxX + radius
    const minZ = c.minZ - radius, maxZ = c.maxZ + radius
    if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
      const dxl = pos.x - minX, dxr = maxX - pos.x, dzl = pos.z - minZ, dzr = maxZ - pos.z
      const m = Math.min(dxl, dxr, dzl, dzr)
      if (m === dxl) pos.x = minX
      else if (m === dxr) pos.x = maxX
      else if (m === dzl) pos.z = minZ
      else pos.z = maxZ
    }
  }
}

function updatePlayer(dt) {
  const P = G.player
  const wDef = WEAPONS[G.currentWeapon]
  const wantAds = (adsHeld || touchAim) && !G.reloading
  G.adsAmt = clamp(G.adsAmt + (wantAds ? dt * 9 : -dt * 7), 0, 1)

  // input axes
  let ix = 0, iz = 0
  if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1
  if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1
  if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1
  ix += touchMove.x; iz += -touchMove.y
  const len = Math.hypot(ix, iz)
  if (len > 1) { ix /= len; iz /= len }
  const moving = Math.abs(ix) > 0.05 || Math.abs(iz) > 0.05

  const crouchHeld = keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC')
  P.crouchAmt = clamp(P.crouchAmt + ((crouchHeld ? 1 : -1) * dt * 8), 0, 1)

  // stamina / sprint
  const wantSprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && iz > 0.1 && !crouchHeld && G.adsAmt < 0.4
  let sprinting = false
  if (wantSprint && !P.exhausted && P.stamina > 1 && moving) {
    sprinting = true
    P.stamina -= dt * 17
    P.sprintDelay = 0.9
    if (P.stamina <= 0) { P.stamina = 0; P.exhausted = true }
  } else {
    P.sprintDelay -= dt
    if (P.sprintDelay <= 0) P.stamina = Math.min(100, P.stamina + dt * 15)
    if (P.exhausted && P.stamina > 28) P.exhausted = false
  }

  let speed = 4.7
  if (sprinting) speed = 7.3
  if (crouchHeld) speed *= 0.52
  speed *= 1 - G.adsAmt * 0.42

  const sinY = Math.sin(P.yaw), cosY = Math.cos(P.yaw)
  const fwd = new THREE.Vector3(-sinY, 0, -cosY)
  const right = new THREE.Vector3(cosY, 0, -sinY)
  const desired = new THREE.Vector3()
    .addScaledVector(fwd, iz * speed)
    .addScaledVector(right, ix * speed)
  const accel = P.grounded ? 11 : 2.5
  P.vel.lerp(desired, clamp(dt * accel, 0, 1))
  if (!moving && P.grounded) P.vel.multiplyScalar(Math.max(0, 1 - dt * 10))

  // jump + gravity
  P.wantJump = P.wantJump || keys.has('Space')
  if (P.wantJump && P.grounded && !crouchHeld) {
    P.velY = 6.4
    P.grounded = false
    P.wantJump = false
  } else if (!keys.has('Space') && !isTouch) {
    // variable jump height: releasing space cuts upward velocity (only keyboard)
    // (touch jump sets wantJump once; ignore)
  }
  if (keys.has('Space') && P.velY > 3 && !P.grounded) P.velY -= dt * 14 // gentler while held
  P.wantJump = false
  P.velY -= 17 * dt
  P.feetY += P.velY * dt
  if (P.feetY <= 0) {
    if (!P.grounded && P.velY < -3) P.landDip = Math.min(0.16, Math.abs(P.velY) * 0.016)
    P.feetY = 0; P.velY = 0; P.grounded = true
  }

  P.pos.addScaledVector(P.vel, dt)
  collideCircle(P.pos, 0.42, G.mapData.colliders, P.feetY)
  const bd = G.mapData.bounds
  P.pos.x = clamp(P.pos.x, bd.minX + 0.6, bd.maxX - 0.6)
  P.pos.z = clamp(P.pos.z, bd.minZ + 0.6, bd.maxZ - 0.6)

  // head bob + footsteps
  const hSpeed = Math.hypot(P.vel.x, P.vel.z)
  if (P.grounded && hSpeed > 0.6) {
    P.bobPhase += dt * hSpeed * 1.55
    P.bobAmt = lerp(P.bobAmt, clamp(hSpeed / 7, 0.2, 1), dt * 8)
    P.stepAcc += hSpeed * dt
    const stride = sprinting ? 3.1 : 2.35
    if (P.stepAcc > stride) { P.stepAcc = 0; if (!crouchHeld) sfx.footstep() }
  } else {
    P.bobAmt = lerp(P.bobAmt, 0, dt * 6)
  }
  P.landDip = Math.max(0, P.landDip - dt * 1.4)

  // health regen
  if (G.elapsed - P.lastHurt > 7 && P.health > 0 && P.health < 100) {
    P.health = Math.min(100, P.health + dt * 8)
  }

  // camera transform
  const eyeBase = lerp(1.66, 1.12, P.crouchAmt)
  const bobY = Math.sin(P.bobPhase * 2) * 0.032 * P.bobAmt * (1 - G.adsAmt * 0.7)
  const bobX = Math.cos(P.bobPhase) * 0.016 * P.bobAmt * (1 - G.adsAmt * 0.7)
  G.trauma = Math.max(0, G.trauma - dt * 1.6)
  const shake = G.trauma * G.trauma
  const shP = (Math.random() - 0.5) * shake * 0.06
  const shY = (Math.random() - 0.5) * shake * 0.06
  G.recoilPitch = lerp(G.recoilPitch, 0, clamp(dt * 7, 0, 1))

  camera.position.set(
    P.pos.x + bobX * cosY,
    P.feetY + eyeBase + bobY - P.landDip,
    P.pos.z - bobX * sinY,
  )
  const strafeRoll = -ix * 0.014 * (1 - G.adsAmt)
  camera.rotation.set(P.pitch + G.recoilPitch + shP, P.yaw + shY, strafeRoll + (Math.random() - 0.5) * shake * 0.03)
  camera.updateMatrixWorld()

  // FOV: sprint kick + ADS zoom
  const baseFov = 75
  const targetFov = lerp(sprinting ? 82 : baseFov, wDef.adsFov, G.adsAmt)
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = lerp(camera.fov, targetFov, clamp(dt * 11, 0, 1))
    camera.updateProjectionMatrix()
  }
  $('adsVignette').classList.toggle('on', G.adsAmt > 0.55)

  // interior light follows the player indoors
  const insideBuilding = (G.mapData.interiors || []).some((zn) => {
    const dx = P.pos.x - zn.cx, dz = P.pos.z - zn.cz
    const c = Math.cos(zn.ry || 0), s = Math.sin(zn.ry || 0)
    const lx = dx * c - dz * s, lz = dx * s + dz * c
    return Math.abs(lx) < zn.w / 2 && Math.abs(lz) < zn.d / 2
  })
  interiorLight.intensity = lerp(interiorLight.intensity, insideBuilding ? 26 : 0, clamp(dt * 8, 0, 1))
  interiorLight.position.set(P.pos.x, P.feetY + 2.3, P.pos.z)

  // weapon rig placement / animation
  updateWeaponRig(dt, hSpeed)
}

function updateWeaponRig(dt, hSpeed) {
  const P = G.player
  const id = G.currentWeapon
  const hip = HIP_POS[id], ads = ADS_POS[id]
  const base = new THREE.Vector3().lerpVectors(hip, ads, G.adsAmt)
  // bob + sway
  const bobScale = (1 - G.adsAmt * 0.82)
  base.x += Math.sin(P.bobPhase) * 0.012 * P.bobAmt * bobScale
  base.y += Math.abs(Math.cos(P.bobPhase)) * 0.014 * P.bobAmt * bobScale - 0.004
  // kick decay
  G.kick = lerp(G.kick, 0, clamp(dt * 11, 0, 1))
  base.z += G.kick
  // reload dip
  let reloadDip = 0, reloadTilt = 0
  if (G.reloading) {
    const p = clamp(G.reloadT / G.reloadDur, 0, 1)
    const s = Math.sin(p * Math.PI)
    reloadDip = s * 0.14; reloadTilt = s * 0.55
  }
  // switch dip
  let switchDip = 0
  if (G.switching > 0) {
    G.switching -= dt
    const p = clamp(1 - G.switching / 0.32, 0, 1)
    switchDip = Math.sin(p * Math.PI) * 0.2
  }
  rig.rig.position.set(base.x, base.y - reloadDip - switchDip, base.z)
  rig.rig.rotation.set(
    G.kick * 1.4 - reloadTilt - switchDip * 1.4 + Math.sin(P.bobPhase * 2) * 0.004 * P.bobAmt * bobScale,
    0,
    Math.sin(P.bobPhase) * 0.006 * P.bobAmt * bobScale,
  )
  // shotgun pump
  if (id === 'shotgun' && G.pumpT >= 0) {
    const model = rig.models.shotgun
    const pump = model.group.userData.pump
    if (pump) {
      const p = clamp(G.pumpT / 0.28, 0, 1)
      pump.position.z = G.pumpBaseZ + Math.sin(p * Math.PI) * 0.1
    }
  }
  const model = rig.models[id]
  if (model.flash.material.opacity > 0) {
    model.flash.material.opacity = Math.max(0, model.flash.material.opacity - dt * 22)
  }
  if (model.light.intensity > 0) model.light.intensity = Math.max(0, model.light.intensity - dt * 320)
}

// ------------------------------------------------------------ weapons logic
function resetAmmo() {
  G.ammo = {}
  for (const id of WEAPON_ORDER) {
    G.ammo[id] = { mag: WEAPONS[id].magSize, reserve: WEAPONS[id].startReserve }
  }
  // Progressive unlocks: pistol first, rifle once earned (Level 3).
  G.currentWeapon = isUnlocked('rifle') ? 'rifle' : 'pistol'
  G.reloading = false; G.switching = 0; G.fireCd = 0; G.pumpT = -1
  G.adsAmt = 0
  for (const id of WEAPON_ORDER) rig.models[id].group.visible = id === G.currentWeapon
}

function switchWeapon(id) {
  if (G.mode !== 'playing' || id === G.currentWeapon || G.switching > 0.12) return
  if (!isUnlocked(id)) {
    toast(`LOCKED — ${WEAPONS[id].name} AT LEVEL ${WEAPONS[id].levelReq}`)
    sfx.dryFire()
    return
  }
  G.reloading = false
  $('reloadBarWrap').classList.add('hidden')
  const prev = rig.models[G.currentWeapon]
  if (prev) { prev.group.visible = false; prev.flash.material.opacity = 0; prev.light.intensity = 0 }
  G.currentWeapon = id
  rig.models[id].group.visible = true
  G.switching = 0.32
  G.fireCd = Math.max(G.fireCd, 0.22)
  sfx.switchWeapon()
  updateWeaponHUD(true)
}

function startReload() {
  if (G.mode !== 'playing') return
  const w = WEAPONS[G.currentWeapon]
  const a = G.ammo[G.currentWeapon]
  if (G.reloading || G.switching > 0 || a.mag >= w.magSize || a.reserve <= 0) return
  G.reloading = true
  G.reloadT = 0
  G.reloadDur = w.reloadTime
  sfx.reload(w.id)
  $('reloadBarWrap').classList.remove('hidden')
}

function finishReload() {
  const w = WEAPONS[G.currentWeapon]
  const a = G.ammo[G.currentWeapon]
  const need = w.magSize - a.mag
  const take = Math.min(need, a.reserve)
  a.mag += take; a.reserve -= take
  G.reloading = false
  $('reloadBarWrap').classList.add('hidden')
  updateWeaponHUD(true)
}

const raycaster = new THREE.Raycaster()
function tryShoot() {
  if (G.mode !== 'playing' || G.reloading || G.switching > 0.05 || G.pumpT >= 0) return
  const w = WEAPONS[G.currentWeapon]
  const a = G.ammo[G.currentWeapon]
  if (G.fireCd > 0) return
  if (a.mag <= 0) {
    sfx.dryFire()
    G.fireCd = 0.25
    if (a.reserve > 0) startReload()
    return
  }
  G.fireCd = 60 / w.rpm
  a.mag--
  G.stats.shotsFired++

  const model = rig.models[G.currentWeapon]
  // muzzle flash + light
  model.flash.material.opacity = 1
  model.flash.material.rotation = Math.random() * Math.PI * 2
  const fs = (0.75 + Math.random() * 0.5) * (G.currentWeapon === 'shotgun' ? 1.5 : 1)
  model.flash.scale.set(fs * 0.55, fs * 0.55, 1)
  model.light.intensity = G.currentWeapon === 'shotgun' ? 42 : 26
  // recoil / kick / shake
  G.kick += w.kick
  G.recoilPitch += w.recoil * (1 - G.adsAmt * 0.55)
  G.trauma = Math.min(1, G.trauma + w.recoil * 1.6)
  sfx.shot(w.sfx)
  // gunfire gives your position away — nearby zombies come hunting for it
  sfx.lastShotAt = performance.now()
  sfx.lastShotPos = G.player.pos.clone()
  if (w.id === 'shotgun') {
    G.pumpT = -w.pumpDelay // counts up to 0, then pump anim runs
    const pump = model.group.userData.pump
    if (pump) G.pumpBaseZ = pump.position.z
  }

  // muzzle world position for tracer origin
  model.tip.updateWorldMatrix(true, false)
  const muzzlePos = new THREE.Vector3().setFromMatrixPosition(model.tip.matrixWorld)

  const spread = lerp(w.spreadHip, w.spreadAds, G.adsAmt) * (G.player.crouchAmt > 0.5 ? 0.75 : 1)
  const camDir = new THREE.Vector3()
  camera.getWorldDirection(camDir)
  const camRight = new THREE.Vector3().crossVectors(camDir, camera.up).normalize()
  const camUp = new THREE.Vector3().crossVectors(camRight, camDir).normalize()

  // targets: zombie hit meshes (nearest first handled below) + world
  const zombieMeshes = []
  for (const z of G.zombies) {
    if (z.state === 'chase' || z.state === 'rising') zombieMeshes.push(...z.hitMeshes)
  }
  const worldMeshes = G.mapData.shootables

  for (let pellet = 0; pellet < w.pellets; pellet++) {
    const dir = camDir.clone()
      .addScaledVector(camRight, (Math.random() + Math.random() - 1) * spread)
      .addScaledVector(camUp, (Math.random() + Math.random() - 1) * spread)
      .normalize()
    raycaster.set(camera.position, dir)
    raycaster.far = w.range
    const zHits = raycaster.intersectObjects(zombieMeshes, false)
    const wHits = raycaster.intersectObjects(worldMeshes, false)
    const zHit = zHits[0], wHit = wHits[0]
    let endPoint
    if (zHit && (!wHit || zHit.distance < wHit.distance)) {
      endPoint = zHit.point
      const zombie = zHit.object.userData.zombie
      const part = zHit.object.userData.part
      let dmg = w.damage
      if (part === 'head') dmg *= w.headMult
      // distance falloff
      const d = zHit.distance
      if (w.id === 'shotgun' && d > 11) dmg *= clamp(1 - (d - 11) / 38, 0.25, 1)
      else if (w.id === 'rifle' && d > 34) dmg *= clamp(1 - (d - 34) / 160, 0.6, 1)
      G.stats.shotsHit++
      burst(zHit.point, 0x7a1410, part === 'head' ? 16 : 10, 2.6, 0.45, 7, 0.7)
      sfx.zombieHit()
      const died = zombie.damage(dmg, part)
      spawnTracer(muzzlePos, zHit.point, w.id === 'shotgun' ? 0xffb060 : 0xffe0a0, 0.06)
      if (died) {
        onZombieKilled(zombie, part)
        showHitmarker(part === 'head' ? 'kill-head' : 'kill')
      } else {
        showHitmarker(part === 'head' ? 'headshot' : 'hit')
        if (part === 'head') sfx.hitmarker(true); else sfx.hitmarker(false)
      }
    } else if (wHit) {
      endPoint = wHit.point
      // impact dust/sparks
      const isGroundBounce = wHit.point.y < 0.15
      burst(wHit.point, isGroundBounce ? 0x9a8a70 : 0xffc06a, isGroundBounce ? 5 : 7, 1.9, 0.4, isGroundBounce ? -0.5 : 6, 1)
      spawnTracer(muzzlePos, wHit.point, w.id === 'shotgun' ? 0xffb060 : 0xffe0a0, 0.06)
    } else {
      endPoint = camera.position.clone().addScaledVector(dir, w.range)
      spawnTracer(muzzlePos, endPoint, w.id === 'shotgun' ? 0xffb060 : 0xffe0a0, 0.05)
    }
    void endPoint
  }

  updateWeaponHUD(true)
  if (a.mag === 0 && a.reserve > 0 && !w.auto) {
    // semi weapons: let player press R (dry-fire auto-reloads next click)
  }
}

function onZombieKilled(zombie, part) {
  G.stats.kills++
  const headshotKill = part === 'head'
  if (headshotKill) G.stats.headshots++
  let pts = zombie.def.score
  if (headshotKill) pts += 50
  G.stats.score += pts
  progress.kills++
  awardXP(zombie.type === 'brute' ? 30 : headshotKill ? 15 : 10)
  sfx.zombieDie()
  burst(zombie.group.position.clone().add(new THREE.Vector3(0, 1.2 * zombie.scale, 0)), 0x8a1810, 22, 3.4, 0.7, 7, 1.4)
  if (headshotKill) toast(`HEADSHOT · +${pts}`)
  else if (zombie.type === 'brute') toast(`BRUTE DOWN · +${pts}`)
  // drops
  const roll = Math.random()
  if (zombie.type === 'brute') {
    spawnPickup('ammo', zombie.group.position)
    spawnPickup('health', zombie.group.position.clone().add(new THREE.Vector3(1.2, 0, 0.6)))
  } else if (roll < 0.10) spawnPickup('ammo', zombie.group.position)
  else if (roll < 0.15) spawnPickup('health', zombie.group.position)
  // mid-wave surge: halfway through the wave's kills, the horde punches
  // through the perimeter and spawns inside the map around the player
  G.killsThisWave = (G.killsThisWave || 0) + 1
  if (!G.surgeTriggered && G.waveTotal && G.killsThisWave >= Math.ceil(G.waveTotal / 2)) {
    G.surgeTriggered = true
    triggerSurge()
  }
}

// ------------------------------------------------------------ waves
function waveComposition(n) {
  const total = 12 + n * 8
  const brutes = n >= 3 ? Math.min(1 + Math.floor((n - 3) / 2), 6) : 0
  const q = []
  for (let i = 0; i < total - brutes; i++) {
    const r = Math.random()
    let type = 'walker'
    if (n >= 4 && r < 0.14) type = 'crawler'
    else if (n >= 2 && r < 0.14 + Math.min(0.16 + n * 0.02, 0.42)) type = 'runner'
    q.push(type)
  }
  // shuffle, then push brutes into the back half so they arrive as the wave peaks
  for (let i = q.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [q[i], q[j]] = [q[j], q[i]] }
  for (let i = 0; i < brutes; i++) {
    const at = Math.floor(q.length * (0.45 + 0.5 * (brutes === 1 ? 1 : i / Math.max(1, brutes - 1))))
    q.splice(Math.min(at, q.length), 0, 'brute')
  }
  return q
}

function startWave(n) {
  G.wave = n
  G.spawnQueue = waveComposition(n)
  G.waveTotal = G.spawnQueue.length
  G.killsThisWave = 0
  G.surgeTriggered = false
  G.spawnInterval = clamp(0.95 - n * 0.06, 0.2, 0.95)
  G.spawnTimer = 0.2
  const qualityScale = settings.quality === 'low' ? 0.6 : settings.quality === 'medium' ? 0.8 : 1
  G.aliveCap = Math.round(Math.min(20 + n * 4, 44) * qualityScale)
  $('waveLabel').textContent = `WAVE ${n}`
  $('intermission').classList.add('hidden')
  showBanner(`WAVE ${n}`, n >= 3 && n % 2 === 1 ? 'BRUTES INBOUND' : 'HOSTILES INBOUND')
  // no horn: the wave just starts
  updateWeaponHUD(true)
}

function pickSpawnPoint(forceEdge = false) {
  // Mix: many zombies now arrive via hidden mid-map points near the player
  // (out of sight), the rest pour in from the perimeter gates.
  if (!forceEdge && Math.random() < 0.45) return pickMidSpawnPoint()
  const pts = G.mapData.spawnPoints
  const pp = G.player.pos
  const far = pts.filter((p) => Math.hypot(p.x - pp.x, p.z - pp.z) > 22)
  const pool = far.length ? far : pts
  const p = pool[(Math.random() * pool.length) | 0]
  return new THREE.Vector3(p.x + (Math.random() - 0.5) * 3, 0, p.z + (Math.random() - 0.5) * 3)
}

function spawnZombie(type, posOverride = null) {
  const z = new Zombie(type, true)
  const hpScale = 1 + Math.max(0, G.wave - 1) * 0.10
  z.maxHp = z.hp = Math.round(z.maxHp * hpScale)
  z.speed *= Math.min(1 + Math.max(0, G.wave - 1) * 0.05, 1.8)
  z.dmg = Math.round(z.dmg * Math.min(1 + Math.max(0, G.wave - 1) * 0.04, 1.6))
  const pos = posOverride || pickSpawnPoint()
  z.group.position.set(pos.x, z.baseY - 1.9, pos.z)
  z.group.rotation.y = Math.atan2(G.player.pos.x - pos.x, G.player.pos.z - pos.z)
  G.scene.add(z.group)
  // no spawn telegraphs: no dust, no sound — they just appear out of sight
  G.zombies.push(z)
  return z
}

// Mid-map spawn point for surge waves: 15–24 m from the player, inside the
// perimeter, clear of colliders — and preferably out of the player's sight.
function pickMidSpawnPoint() {
  const pp = G.player.pos
  const bd = G.mapData.bounds
  const candidates = []
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2
    const dist = 15 + Math.random() * 9
    const x = clamp(pp.x + Math.cos(a) * dist, bd.minX + 2, bd.maxX - 2)
    const z = clamp(pp.z + Math.sin(a) * dist, bd.minZ + 2, bd.maxZ - 2)
    let blocked = false
    for (const c of G.mapData.colliders) {
      if (x > c.minX - 0.9 && x < c.maxX + 0.9 && z > c.minZ - 0.9 && z < c.maxZ + 0.9) { blocked = true; break }
    }
    if (!blocked) candidates.push(new THREE.Vector3(x, 0, z))
  }
  if (!candidates.length) return pickSpawnPoint(true)
  const hidden = candidates.filter((p) => !hasLOS(p.x, p.z, pp.x, pp.z, G.mapData.colliders))
  const pool = hidden.length ? hidden : candidates
  return pool[(Math.random() * pool.length) | 0]
}

function triggerSurge() {
  const count = clamp(Math.round((G.waveTotal || 10) * 0.35), 3, 12)
  for (let i = 0; i < count; i++) {
    const r = Math.random()
    let type = 'walker'
    if (G.wave >= 5 && r > 0.93) type = 'brute'
    else if (G.wave >= 4 && r < 0.15) type = 'crawler'
    else if (G.wave >= 2 && r < 0.5) type = 'runner'
    spawnZombie(type, pickMidSpawnPoint())
  }
  // silent: no banner, no horn, no warning — they are simply inside now
}

function aliveZombieCount() {
  return G.zombies.filter((z) => z.state === 'chase' || z.state === 'rising').length
}

function updateWaves(dt) {
  if (G.intermission > 0) {
    G.intermission -= dt
    $('intermissionTime').textContent = Math.max(0, Math.ceil(G.intermission))
    if (G.intermission <= 0) startWave(G.wave + 1)
    return
  }
  if (!G.spawnQueue.length && aliveZombieCount() === 0 && G.wave > 0) {
    // wave cleared
    const bonus = 200 + G.wave * 50
    G.stats.score += bonus
    awardXP(40 + G.wave * 20)
    G.waveCleared = G.wave
    showBanner('WAVE CLEARED', `+${bonus} BONUS · REARM AND RELOAD`)
    sfx.pickup()
    G.intermission = 4
    $('intermission').classList.remove('hidden')
    return
  }
  if (G.spawnQueue.length) {
    G.spawnTimer -= dt
    if (G.spawnTimer <= 0 && aliveZombieCount() < G.aliveCap) {
      spawnZombie(G.spawnQueue.shift())
      G.spawnTimer = G.spawnInterval * (0.7 + Math.random() * 0.6)
    }
  }
}

function updateZombies(dt) {
  // Zombies cut the corner: they target where the player is heading.
  const pp = G.player.pos.clone().addScaledVector(G.player.vel, 0.45)
  pp.y = 0
  for (let i = G.zombies.length - 1; i >= 0; i--) {
    const z = G.zombies[i]
    const res = z.update(dt, pp, G.mapData.colliders, G.zombies, sfx)
    if (res && res.hitPlayer) damagePlayer(res.hitPlayer, res.from)
    if (z.state === 'dead') {
      G.scene.remove(z.group)
      z.dispose()
      G.zombies.splice(i, 1)
    }
  }
}

function damagePlayer(amount, fromPos) {
  const P = G.player
  if (G.mode !== 'playing' || P.health <= 0) return
  P.health -= amount
  P.lastHurt = G.elapsed
  G.trauma = Math.min(1, G.trauma + 0.4)
  const flash = $('damageFlash')
  flash.style.transition = 'none'
  flash.style.opacity = '1'
  requestAnimationFrame(() => { flash.style.transition = 'opacity .5s ease-out'; flash.style.opacity = '0' })
  sfx.hurt()
  // blood burst in front of camera
  const dir = new THREE.Vector3()
  camera.getWorldDirection(dir)
  burst(camera.position.clone().addScaledVector(dir, 1.2), 0xa01610, 10, 2, 0.4, 3, 0.5)
  void fromPos
  if (P.health <= 0) {
    P.health = 0
    playerDie()
  }
  updateHealthHUD()
}

function playerDie() {
  G.mode = 'over'
  G.deathT = 0
  firing = false; adsHeld = false
  if (document.pointerLockElement) document.exitPointerLock()
  const s = G.stats
  const wavesSurvived = Math.max(0, G.wave - 1) + (aliveZombieCount() === 0 && G.spawnQueue.length === 0 ? 1 : 0)
  const acc = s.shotsFired ? Math.round((s.shotsHit / s.shotsFired) * 100) : 0
  $('fsWaves').textContent = wavesSurvived
  $('fsKills').textContent = s.kills
  $('fsHeads').textContent = s.headshots
  $('fsAcc').textContent = acc + '%'
  $('fsScore').textContent = s.score
  // best record
  const key = `deadfall_best_${G.mapId}`
  const prev = storeGet(key, { wave: 0, score: 0, kills: 0 })
  const isRecord = s.score > prev.score
  const best = {
    wave: Math.max(prev.wave, wavesSurvived),
    score: Math.max(prev.score, s.score),
    kills: Math.max(prev.kills, s.kills),
  }
  storeSet(key, best)
  $('fsBest').textContent = best.score > 0 ? `${best.score} (W${best.wave})` : '—'
  $('newRecord').classList.toggle('hidden', !isRecord)
  $('deathSub').textContent = isRecord ? 'New record — the line held longer this time.'
    : `You survived to wave ${G.wave}. The horde keeps coming.`
  $('hud').classList.add('hidden')
  $('gameOverScreen').classList.remove('hidden')
  refreshBestLabels()
}

// ------------------------------------------------------------ HUD helpers
function showBanner(title, sub) {
  $('waveBannerTitle').textContent = title
  $('waveBannerSub').textContent = sub || ''
  const b = $('waveBanner')
  b.classList.remove('hidden')
  // restart CSS animation
  const t = $('waveBannerTitle')
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = ''
  G.bannerT = 2.8
}
function toast(msg) {
  const el = $('toast')
  el.textContent = msg
  el.classList.add('show')
  G.toastT = 1.8
}
function showHitmarker(kind) {
  const el = $('hitmarker')
  el.classList.remove('headshot', 'kill')
  if (kind === 'headshot') el.classList.add('headshot')
  if (kind === 'kill' || kind === 'kill-head') el.classList.add('kill')
  if (kind === 'kill-head') el.classList.add('headshot')
  el.classList.add('show')
  G.hitmarkT = 0.16
  if (kind.startsWith('kill')) sfx.hitmarker(true)
}
function toggleFlashlight() {
  G.flashlight = !G.flashlight
  flashlight.intensity = G.flashlight ? 38 : 0
  $('flashlightHint').classList.toggle('on', G.flashlight)
  if (G.flashlight) sfx.switchWeapon()
  toast(G.flashlight ? 'FLASHLIGHT ON' : 'FLASHLIGHT OFF')
}
function toggleMute() {
  settings.muted = !settings.muted
  sfx.setMuted(settings.muted)
  $('btnMute').textContent = settings.muted ? 'SOUND OFF' : 'SOUND ON'
  saveSettings()
}

// ------------------------------------------------------------ YouTube music player
let ytPlayer = null
let ytApiReady = false
let ytQueuedId = null
let ytPlaying = false

function parseYouTubeId(str) {
  if (!str) return null
  const s = String(str).trim()
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s
  const patterns = [
    /[?&]v=([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/,
  ]
  for (const p of patterns) {
    const m = s.match(p)
    if (m) return m[1]
  }
  return null
}
function setYtStatus(t) { const el = $('ytStatus'); if (el) el.textContent = t }
function loadYtVideo(id, autoplay = true) {
  if (!id) return
  $('ytUrl').value = `https://www.youtube.com/watch?v=${id}`
  if (!ytApiReady || !ytPlayer) {
    ytQueuedId = id
    setYtStatus('Loading YouTube player… press play again in a moment.')
    createYtPlayer()
    return
  }
  ytPlayer.loadVideoById({ videoId: id })
  if (autoplay) ytPlayer.playVideo()
  setYtStatus(autoplay ? 'Loading track…' : 'Track loaded — press ▶ PLAY.')
}
function createYtPlayer() {
  if (ytPlayer || !window.YT || !window.YT.Player) return
  ytPlayer = new window.YT.Player('ytPlayer', {
    width: '2', height: '2',
    playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, playsinline: 1 },
    events: {
      onReady: () => {
        ytApiReady = true
        try { ytPlayer.setVolume(Number($('ytVol').value || 60)) } catch { /* ignore */ }
        if (ytQueuedId) {
          const id = ytQueuedId; ytQueuedId = null
          loadYtVideo(id)
        } else {
          setYtStatus('YouTube player ready — paste a link and press ▶ PLAY.')
        }
      },
      onStateChange: (e) => {
        const PLAYING = window.YT.PlayerState ? window.YT.PlayerState.PLAYING : 1
        ytPlaying = e.data === PLAYING
        $('ytToggle').textContent = ytPlaying ? '❚❚ PAUSE' : '▶ PLAY'
        if (ytPlaying) setYtStatus('Now playing from YouTube — the horde approves.')
      },
      onError: () => setYtStatus('That video could not be embedded — try another link.'),
    },
  })
}
window.onYouTubeIframeAPIReady = createYtPlayer
if (window.YT && window.YT.Player) createYtPlayer()

function wireMusic() {
  $('ytToggle').addEventListener('click', () => {
    sfx.init()
    if (ytPlaying && ytPlayer) { ytPlayer.pauseVideo(); return }
    const id = parseYouTubeId($('ytUrl').value)
    if (id) { loadYtVideo(id); return }
    if (ytPlayer && ytPlayer.getVideoData && ytPlayer.getVideoData().video_id) {
      ytPlayer.playVideo()
      return
    }
    loadYtVideo('jfKfPfyJRdk') // default: lofi hip hop radio
  })
  $('ytStop').addEventListener('click', () => {
    if (ytPlayer && ytPlayer.stopVideo) ytPlayer.stopVideo()
    ytPlaying = false
    $('ytToggle').textContent = '▶ PLAY'
    setYtStatus('Stopped.')
  })
  $('ytVol').addEventListener('input', (e) => {
    $('ytVolVal').textContent = e.target.value + '%'
    if (ytPlayer && ytPlayer.setVolume) ytPlayer.setVolume(Number(e.target.value))
  })
  $('ytUrl').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const id = parseYouTubeId(e.target.value)
      if (id) loadYtVideo(id)
    }
  })
  document.querySelectorAll('[data-yt-id]').forEach((btn) => {
    btn.addEventListener('click', () => { sfx.init(); loadYtVideo(btn.dataset.ytId) })
  })
  createYtPlayer()
}

let lastHealthShown = -1
function updateHealthHUD() {
  const P = G.player
  const h = Math.max(0, Math.round(P.health))
  if (h === lastHealthShown) return
  lastHealthShown = h
  $('healthNum').textContent = h
  $('healthBar').style.width = h + '%'
  $('healthGhost').style.width = h + '%'
  $('healthBar').classList.toggle('low', h <= 30)
  $('lowHealth').classList.toggle('on', h <= 30 && G.mode === 'playing')
}
function updateWeaponHUD(force) {
  const w = WEAPONS[G.currentWeapon]
  const a = G.ammo[G.currentWeapon]
  $('ammoMag').textContent = a.mag
  $('ammoMag').classList.toggle('low', a.mag <= Math.ceil(w.magSize * 0.25))
  $('ammoReserve').textContent = `/ ${a.reserve}`
  $('weaponName').textContent = w.name
  const adsDot = $('adsDot')
  if (adsDot) adsDot.dataset.weapon = G.currentWeapon
  document.querySelectorAll('.wslot').forEach((el) => {
    const id = el.dataset.weapon
    el.classList.toggle('active', id === G.currentWeapon)
    el.classList.toggle('empty', G.ammo[id].mag + G.ammo[id].reserve <= 0)
    el.classList.toggle('locked', !isUnlocked(id))
  })
  void force
}

// ------------------------------------------------------------ navigation grid
// Rasterises building/prop colliders into a coarse grid for zombie A*
// pathfinding (see findPath in zombie.js). Attached to the colliders array
// so Zombie.update can reach it via colliders.navGrid.
function buildNavGrid(mapData) {
  const bd = mapData.bounds
  const cell = 1.15
  const cols = Math.ceil((bd.maxX - bd.minX) / cell)
  const rows = Math.ceil((bd.maxZ - bd.minZ) / cell)
  const blocked = new Uint8Array(cols * rows)
  for (const c of mapData.colliders) {
    if (c.top !== undefined && c.top <= 0.65) continue
    const x0 = Math.max(0, Math.floor((c.minX - 0.32 - bd.minX) / cell))
    const x1 = Math.min(cols - 1, Math.floor((c.maxX + 0.32 - bd.minX) / cell))
    const z0 = Math.max(0, Math.floor((c.minZ - 0.32 - bd.minZ) / cell))
    const z1 = Math.min(rows - 1, Math.floor((c.maxZ + 0.32 - bd.minZ) / cell))
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) blocked[z * cols + x] = 1
    }
  }
  const grid = { cell, minX: bd.minX, minZ: bd.minZ, cols, rows, blocked }
  mapData.navGrid = grid
  mapData.colliders.navGrid = grid
  return grid
}

// ------------------------------------------------------------ minimap
const mmCtx = $('minimap').getContext('2d')
let mmTimer = 0
function drawMinimap() {
  const S = 168, bd = G.mapData.bounds
  const spanX = bd.maxX - bd.minX, spanZ = bd.maxZ - bd.minZ
  const sx = (x) => ((x - bd.minX) / spanX) * S
  const sz = (z) => ((z - bd.minZ) / spanZ) * S
  mmCtx.fillStyle = 'rgba(10,14,12,0.92)'
  mmCtx.fillRect(0, 0, S, S)
  mmCtx.strokeStyle = 'rgba(200,210,74,0.35)'
  mmCtx.strokeRect(1, 1, S - 2, S - 2)
  // props/buildings (skip only the giant perimeter walls)
  mmCtx.fillStyle = 'rgba(170,175,180,0.5)'
  for (const c of G.mapData.colliders) {
    const w = sx(c.maxX) - sx(c.minX), h = sz(c.maxZ) - sz(c.minZ)
    if (w <= 0 || h <= 0 || w > S * 0.55 || h > S * 0.55) continue
    mmCtx.fillStyle = c.top > 2.4 ? 'rgba(150,155,160,0.65)' : 'rgba(170,175,180,0.45)'
    mmCtx.fillRect(sx(c.minX), sz(c.minZ), Math.max(2, w), Math.max(2, h))
  }
  // pickups
  for (const p of G.pickups) {
    mmCtx.fillStyle = p.type === 'ammo' ? '#9fe870' : '#ff8a7a'
    mmCtx.fillRect(sx(p.mesh.position.x) - 2, sz(p.mesh.position.z) - 2, 4, 4)
  }
  // zombie positions are intentionally never shown on the minimap
  // player arrow
  const px = sx(G.player.pos.x), pz = sz(G.player.pos.z)
  const dirx = -Math.sin(G.player.yaw), dirz = -Math.cos(G.player.yaw)
  const ang = Math.atan2(dirx, -dirz) // canvas angle where -y is forward
  mmCtx.save()
  mmCtx.translate(px, pz)
  mmCtx.rotate(ang)
  mmCtx.fillStyle = '#fff'
  mmCtx.beginPath()
  mmCtx.moveTo(0, -7); mmCtx.lineTo(5, 5); mmCtx.lineTo(-5, 5); mmCtx.closePath()
  mmCtx.fill()
  mmCtx.restore()
  mmCtx.fillStyle = 'rgba(255,255,255,0.65)'
  mmCtx.font = 'bold 9px monospace'
  mmCtx.fillText('N', S / 2 - 3, 11)
}

// ------------------------------------------------------------ scene build / dispose
function disposeMapGroup(group) {
  if (!group) return
  group.traverse((o) => {
    if (o.isMesh) {
      if (o.geometry) o.geometry.dispose()
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of mats) {
        if (!m) continue
        for (const k of ['map', 'roughnessMap', 'normalMap', 'emissiveMap']) {
          if (m[k]) m[k].dispose()
        }
        m.dispose()
      }
    }
  })
}

function enterMenuScene() {
  if (G.menuScene) disposeMapGroup(G.menuMapData?.group)
  for (const z of G.menuZombies) z.dispose()
  G.menuZombies = []
  G.scene = new THREE.Scene()
  G.menuScene = G.scene
  G.mapData = buildMap(G.scene, 'city')
  buildNavGrid(G.mapData)
  G.menuMapData = G.mapData
  renderer.toneMappingExposure = G.mapData.exposure || 1.05
  particlePoints = makeParticles(G.scene)
  for (let i = 0; i < PMAX; i++) { pLife[i] = 0; pPos[i * 3 + 1] = -100 }
  // ambient zombies wandering the backdrop
  const spots = [[-14, -8], [12, -16], [4, 14], [-20, 16], [20, 6], [-6, -24]]
  const types = ['walker', 'walker', 'runner', 'walker', 'crawler', 'walker']
  spots.forEach(([x, z], i) => {
    const zb = new Zombie(types[i], true)
    zb.group.position.set(x, zb.baseY - 1.9, z)
    G.scene.add(zb.group)
    G.menuZombies.push(zb)
  })
  rig.rig.visible = false
  flashlight.intensity = 0
  document.body.style.cursor = ''
}

function startRun(mapId) {
  // tear down whatever scene is currently shown (menu backdrop or prior run)
  if (G.mapData) disposeMapGroup(G.mapData.group)
  for (const z of G.menuZombies) z.dispose()
  for (const z of G.zombies) z.dispose()
  G.menuZombies = []
  for (const p of G.pickups) { /* meshes belonged to old scene */ }
  G.pickups = []
  G.zombies = []

  G.scene = new THREE.Scene()
  G.mapData = buildMap(G.scene, mapId)
  G.mapId = mapId
  renderer.toneMappingExposure = G.mapData.exposure || 1.05
  particlePoints = makeParticles(G.scene)
  for (let i = 0; i < PMAX; i++) { pLife[i] = 0; pPos[i * 3 + 1] = -100 }
  makeTracers(G.scene)
  G.scene.add(interiorLight)
  interiorLight.intensity = 0
  buildNavGrid(G.mapData)

  if (camera.parent !== G.scene) G.scene.add(camera)
  rig.rig.visible = true

  G.player = resetPlayer(G.mapData)
  lastHealthShown = -1
  resetAmmo()
  G.stats = { kills: 0, headshots: 0, score: 0, shotsFired: 0, shotsHit: 0 }
  G.wave = 0
  G.elapsed = 0
  G.intermission = 2.2
  G.spawnQueue = []
  G.trauma = 0; G.kick = 0; G.recoilPitch = 0
  firing = false; adsHeld = false; touchAim = false
  const bf = $('btnAim'); if (bf) bf.style.background = ''

  G.flashlight = !!G.mapData.flashlightDefault
  flashlight.intensity = G.flashlight ? 38 : 0
  $('flashlightHint').classList.toggle('on', G.flashlight)
  $('flashlightHint').classList.remove('hidden')

  showBanner(MAPS[mapId].name.toUpperCase(), 'WAVE 1 INBOUND — GOOD LUCK')
  showBannerTitleOnly()
  $('waveLabel').textContent = 'WAVE 1'
  $('killCount').textContent = '0'
  $('scoreVal').textContent = '0'
  updateHealthHUD()
  updateWeaponHUD(true)
  // position camera immediately
  updatePlayer(0.0001)

  G.mode = 'playing'
  $('menu').classList.add('hidden')
  $('pauseScreen').classList.add('hidden')
  $('gameOverScreen').classList.add('hidden')
  $('hud').classList.remove('hidden')
  if (isTouch) $('touchUI').classList.remove('hidden')
  lockPointer()
}
function showBannerTitleOnly() { /* banner already set; wave label updated in startWave */ }

// ------------------------------------------------------------ per-frame update (playing)
function updateGame(dt) {
  G.elapsed += dt
  const P = G.player

  // fire cooldown / auto fire
  G.fireCd -= dt
  if (firing && WEAPONS[G.currentWeapon].auto) tryShoot()
  // reload progress
  if (G.reloading) {
    G.reloadT += dt
    const pct = clamp(G.reloadT / G.reloadDur, 0, 1)
    $('reloadBar').style.setProperty('--p', pct)
    if (G.reloadT >= G.reloadDur) finishReload()
  }
  // pump timeline: pumpT counts from -pumpDelay up to 0.28 (0 = pump starts)
  if (G.pumpT !== -1) {
    const prev = G.pumpT
    G.pumpT += dt
    if (prev < 0 && G.pumpT >= 0) sfx.pump()
    if (G.pumpT >= 0.28) {
      G.pumpT = -1
      const pump = rig.models.shotgun.group.userData.pump
      if (pump) pump.position.z = G.pumpBaseZ
    }
  }

  updateWaves(dt)
  updateZombies(dt)
  updatePickups(dt)
  updatePlayer(dt)
  updateParticles(dt)
  updateTracers(dt)
  if (G.mapData.update) G.mapData.update(dt, G.elapsed, P.pos)

  // HUD numbers
  $('killCount').textContent = G.stats.kills
  $('scoreVal').textContent = G.stats.score
  const remaining = G.spawnQueue.length + aliveZombieCount()
  $('remainingLabel').textContent = G.intermission > 0
    ? (G.wave === 0 ? 'WAVE 1 INBOUND' : 'SECTOR CLEAR — REARM')
    : `HOSTILES REMAINING ${remaining}`
  updateHealthHUD()
  $('staminaBar').style.width = P.stamina + '%'
  $('healthBar').style.setProperty('--p', 0)
  // crosshair spread indicator
  const w = WEAPONS[G.currentWeapon]
  const spreadPx = 5 + w.spreadHip * 900 * (1 - G.adsAmt * 0.8) + (Math.hypot(P.vel.x, P.vel.z) * 0.7)
  $('crosshair').style.setProperty('--gap', `${spreadPx.toFixed(1)}px`)
  $('crosshair').classList.toggle('ads', G.adsAmt > 0.55)
  // working gunsight: optic fades in as the weapon raises to the eye
  const adsDot = $('adsDot')
  if (adsDot) {
    adsDot.style.opacity = G.adsAmt > 0.45 ? String(Math.min(1, (G.adsAmt - 0.45) / 0.4)) : '0'
  }

  // timed UI effects
  if (G.bannerT > 0) {
    G.bannerT -= dt
    if (G.bannerT <= 0) $('waveBanner').classList.add('hidden')
  }
  if (G.toastT > 0) {
    G.toastT -= dt
    if (G.toastT <= 0) $('toast').classList.remove('show')
  }
  if (G.hitmarkT > 0) {
    G.hitmarkT -= dt
    if (G.hitmarkT <= 0) $('hitmarker').classList.remove('show')
  }

  mmTimer -= dt
  if (mmTimer <= 0) { mmTimer = 0.09; drawMinimap() }
}

function updateGameOver(dt) {
  G.deathT += dt
  const t = clamp(G.deathT / 1.4, 0, 1)
  const P = G.player
  // slump to the ground
  if (P) {
    camera.position.y = lerp(camera.position.y, 0.45, clamp(dt * 2.2, 0, 1))
    camera.rotation.z = lerp(camera.rotation.z, 0.9, clamp(dt * 1.6, 0, 1))
    camera.rotation.x = lerp(camera.rotation.x, P.pitch - 0.5, clamp(dt * 2, 0, 1))
  }
  void t
  // zombies mill around the corpse
  const pp = P ? P.pos.clone() : new THREE.Vector3()
  for (const z of G.zombies) z.update(dt, pp, G.mapData.colliders, G.zombies, null)
  updateParticles(dt)
  updateTracers(dt)
  if (G.mapData.update) G.mapData.update(dt, G.elapsed + G.deathT, pp)
}

// ------------------------------------------------------------ main loop
const clock = new THREE.Clock()
let hudFpsAcc = 0
function animate() {
  requestAnimationFrame(animate)
  const dt = Math.min(clock.getDelta(), 0.05)
  hudFpsAcc += dt

  if (G.mode === 'menu' || G.mode === 'loading') {
    if (G.scene && G.menuMapData) {
      const t = clock.elapsedTime
      camera.position.set(Math.sin(t * 0.055) * 50, 17 + Math.sin(t * 0.1) * 2.5, Math.cos(t * 0.055) * 50)
      camera.lookAt(0, 3, 0)
      // wandering target for backdrop zombies
      const target = new THREE.Vector3(Math.sin(t * 0.07) * 16, 0, Math.cos(t * 0.07) * 16)
      for (const z of G.menuZombies) z.update(dt, target, G.mapData.colliders, G.menuZombies, null)
      if (G.mapData.update) G.mapData.update(dt, t, target)
      updateParticles(dt)
      renderer.render(G.scene, camera)
    }
    return
  }

  if (G.mode === 'playing') updateGame(dt)
  else if (G.mode === 'over') updateGameOver(dt)
  // paused: render frozen frame
  if (G.scene) renderer.render(G.scene, camera)
}

// ------------------------------------------------------------ menu wiring
const MAP_TIPS = {
  city: '<b>FIELD NOTES — DEAD CITY:</b> Shotgun rules the alleys. Wrecked cars make good last-stand corners; headshots pay triple.',
  military: '<b>FIELD NOTES — DUSTFALL:</b> Long lanes favour the rifle. Brutes crossing the helipad make easy targets — use the watchtowers as landmarks, not hiding spots.',
  campus: '<b>FIELD NOTES — WESTFIELD:</b> The quad is open killing ground — use the fountain plaza, library steps and clock-tower forecourt as fallbacks. Watch the south gate arch; they pile in there.',
  graveyard: '<b>FIELD NOTES — HOLLOWCREEK:</b> Fog kills visibility past ~25 m. Flashlight is on by default (F to toggle). Zombies rise from the graves — keep moving.',
}
function refreshBestLabels() {
  for (const id of Object.keys(MAPS)) {
    const best = storeGet(`deadfall_best_${id}`, null)
    const el = document.querySelector(`[data-best="${id}"]`)
    if (el) el.textContent = best && best.score > 0 ? `BEST: ${best.score} PTS · WAVE ${best.wave}` : ''
  }
}
function selectMap(id) {
  G.mapId = id
  document.querySelectorAll('.map-card').forEach((c) => c.classList.toggle('selected', c.dataset.map === id))
  $('playMapName').textContent = MAPS[id].name.toUpperCase()
  $('mapTips').innerHTML = MAP_TIPS[id]
  sfx.uiClick()
}
document.querySelectorAll('.map-card').forEach((c) => c.addEventListener('click', () => selectMap(c.dataset.map)))

// ----- website face uploader -----
// Faces uploaded on the site are centre-cropped to a 512×512 square, applied
// to every zombie immediately, saved in localStorage (so they survive reloads
// on this device), and downloadable as faceN.png to commit into public/faces/
// so the deployed site serves them to everyone.
let pendingFaceSlot = -1
let shippedFaceTextures = []
const customFaceCanvases = {}
const FACE_STORE_PREFIX = 'deadfall_custom_face_'
const FACE_SIZE = 512

function refreshZombieFaces() {
  const fm = getFaceMaterials()
  for (const z of [...G.menuZombies, ...G.zombies]) {
    if (z.parts && z.parts.head && fm[z.faceIndex % fm.length]) {
      z.parts.head.material = fm[z.faceIndex % fm.length]
    }
  }
}

function loadImageEl(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

// Centre-crop any uploaded photo to a square 512×512 face canvas.
async function processFileToFaceCanvas(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImageEl(url)
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const sx = (img.naturalWidth - side) / 2
    const sy = (img.naturalHeight - side) / 2
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = FACE_SIZE
    canvas.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, FACE_SIZE, FACE_SIZE)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

function canvasFaceTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function updateFaceSlotUI(i, isCustom, note) {
  const tag = $(`faceTag${i}`)
  if (tag) tag.textContent = isCustom ? (note || '★ CUSTOM — SAVED') : ''
  document.querySelectorAll(`[data-slot="${i}"][data-action="reset"], [data-slot="${i}"][data-action="save"]`)
    .forEach((b) => b.classList.toggle('hidden', !isCustom))
}

const FACE_SLOT_PREFIX = 'deadfall_custom_slot_'

function applyCustomFace(slot, canvas, dataUrl, opts = {}) {
  if (G.faceTextures[slot] && customFaceCanvases[slot]) G.faceTextures[slot].dispose()
  G.faceTextures[slot] = canvasFaceTexture(canvas)
  customFaceCanvases[slot] = canvas
  // outfit (when generated from a full photo) or clear any previous outfit
  setSlotOutfit(slot, opts.outfit || null)
  setFaceTextures(G.faceTextures)
  refreshZombieFaces()
  const img = $(`faceImg${slot}`)
  if (img) img.src = dataUrl
  const record = {
    face: dataUrl,
    mode: opts.mode || 'face',
    outfitSrc: opts.outfit ? opts.outfit.sourceCanvas.toDataURL('image/jpeg', 0.85) : null,
    colors: opts.outfit ? opts.outfit.colors : null,
    ts: Date.now(),
  }
  try {
    localStorage.setItem(FACE_SLOT_PREFIX + slot, JSON.stringify(record))
    localStorage.removeItem(FACE_STORE_PREFIX + slot)
  } catch {
    try { localStorage.setItem(FACE_STORE_PREFIX + slot, dataUrl) } catch { /* quota: live this session only */ }
  }
  updateFaceSlotUI(slot, true, opts.outfit ? '★ OUTFIT MODEL — SAVED' : undefined)
}

function restoreShippedFace(slot) {
  const shipped = shippedFaceTextures[slot]
  if (!shipped) return
  if (customFaceCanvases[slot]) { G.faceTextures[slot].dispose(); delete customFaceCanvases[slot] }
  G.faceTextures[slot] = shipped
  setSlotOutfit(slot, null)
  try {
    localStorage.removeItem(FACE_STORE_PREFIX + slot)
    localStorage.removeItem('deadfall_custom_slot_' + slot)
  } catch { /* ignore */ }
  setFaceTextures(G.faceTextures)
  refreshZombieFaces()
  const img = $(`faceImg${slot}`)
  if (img) img.src = shipped.image && shipped.image.src ? shipped.image.src : `faces/face${slot + 1}.png`
  updateFaceSlotUI(slot, false)
  if (shipped.isCanvasTexture) { const t = $(`faceTag${slot}`); if (t) t.textContent = 'PLACEHOLDER' }
  $('faceStatus').innerHTML = `Face ${slot + 1} reset to the shipped face.`
}

// Map uploaded files to slots: faceN.* names land in slot N, the rest fill
// the remaining slots in order (starting at preferredStart when given).
function buildAssignments(files, preferredStart = null) {
  const list = [...files].filter((f) => f && f.type.startsWith('image/'))
  const assignments = new Map()
  if (!list.length) return []
  if (preferredStart !== null && list.length === 1) {
    assignments.set(preferredStart, list[0])
  } else {
    const unnamed = []
    for (const f of list) {
      const m = f.name.match(/face(\d)/i)
      const n = m ? Number(m[1]) : 0
      if (n >= 1 && n <= FACE_COUNT) assignments.set(n - 1, f)
      else unnamed.push(f)
    }
    let cursor = preferredStart !== null ? preferredStart : 0
    for (const f of unnamed) {
      while (cursor < FACE_COUNT && assignments.has(cursor)) cursor++
      if (cursor >= FACE_COUNT) break
      assignments.set(cursor, f)
      cursor++
    }
  }
  return [...assignments.entries()].sort((a, b) => a[0] - b[0]).map(([slot, file]) => ({ slot, file }))
}

// Immediate apply (no cropping UI) — used by the debug API / programmatic uploads.
async function assignFaceFiles(files, preferredStart = null) {
  const assignments = buildAssignments(files, preferredStart)
  const done = []
  for (const { slot, file } of assignments) {
    try {
      const canvas = await processFileToFaceCanvas(file)
      applyCustomFace(slot, canvas, canvas.toDataURL('image/jpeg', 0.88), { mode: 'face' })
      done.push({ slot, name: file.name })
    } catch (err) {
      console.error('Face upload failed:', file.name, err)
    }
  }
  if (done.length) {
    const names = done.map((d) => `<code>face${d.slot + 1} ← ${d.name}</code>`).join(' · ')
    $('faceStatus').innerHTML = `Uploaded on this site: ${names}. Applied to all zombies now and saved on this device. Use ▼ FILE to download faceN.png and commit it to <code>public/faces/</code> to ship it to everyone.`
    sfx.init(); sfx.pickup()
  } else {
    $('faceStatus').textContent = 'Could not read those images — try PNG or JPG files.'
  }
}

// ------------------------------------------------------------ crop studio
// Interactive cropping: Face mode crops a square for the spherical head wrap;
// Full Model mode crops a portrait, samples the clothes in the photo, prints
// them onto the torso/legs and also derives the face from the head region.
let studio = null

function studioDrawParams(outW, outH) {
  const img = studio.queue[studio.idx].img
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height
  const base = Math.max(outW / iw, outH / ih) * (studio.zoom / 100)
  const dw = iw * base, dh = ih * base
  return {
    dw, dh,
    dx: (outW - dw) / 2 + studio.panX * (outW / 520),
    dy: (outH - dh) / 2 + studio.panY * (outH / 520),
  }
}
function studioBuildCanvas(outW, outH) {
  const c = document.createElement('canvas')
  c.width = outW; c.height = outH
  const { dw, dh, dx, dy } = studioDrawParams(outW, outH)
  c.getContext('2d').drawImage(studio.queue[studio.idx].img, dx, dy, dw, dh)
  return c
}
// Capture exactly the portrait guide rect shown in the preview (512×802), so
// what the user frames is what gets sampled/printed as the outfit.
function studioBuildOutfitCanvas() {
  const stage = studioBuildCanvas(520, 520)
  const c = document.createElement('canvas')
  c.width = 512; c.height = 802
  c.getContext('2d').drawImage(stage, 110, 25, 300, 470, 0, 0, 512, 802)
  return c
}
function drawStudio() {
  if (!studio) return
  const cv = $('cropCanvas'), ctx = cv.getContext('2d')
  const S = 520
  ctx.fillStyle = '#14161a'; ctx.fillRect(0, 0, S, S)
  const { dw, dh, dx, dy } = studioDrawParams(S, S)
  ctx.drawImage(studio.queue[studio.idx].img, dx, dy, dw, dh)
  const guide = studio.mode === 'outfit'
    ? { x: 110, y: 25, w: 300, h: 470 }
    : { x: 100, y: 100, w: 320, h: 320 }
  // dim everything outside the guide
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, S, S)
  ctx.rect(guide.x, guide.y, guide.w, guide.h)
  ctx.fillStyle = 'rgba(0,0,0,0.48)'
  ctx.fill('evenodd')
  ctx.restore()
  ctx.strokeStyle = '#c8d24a'; ctx.lineWidth = 3
  ctx.strokeRect(guide.x, guide.y, guide.w, guide.h)
  ctx.strokeStyle = 'rgba(200,210,74,0.35)'; ctx.lineWidth = 1
  for (let i = 1; i < 3; i++) {
    ctx.beginPath()
    ctx.moveTo(guide.x + (guide.w / 3) * i, guide.y); ctx.lineTo(guide.x + (guide.w / 3) * i, guide.y + guide.h)
    ctx.moveTo(guide.x, guide.y + (guide.h / 3) * i); ctx.lineTo(guide.x + guide.w, guide.y + (guide.h / 3) * i)
    ctx.stroke()
  }
  if (studio.mode === 'face') {
    ctx.strokeStyle = '#ffb84a'; ctx.lineWidth = 2.5
    ctx.beginPath(); ctx.ellipse(260, 262, 132, 152, 0, 0, Math.PI * 2); ctx.stroke()
  } else {
    ctx.strokeStyle = '#ffb84a'; ctx.lineWidth = 2.5
    ctx.beginPath(); ctx.arc(260, 108, 74, 0, Math.PI * 2); ctx.stroke()
    ctx.setLineDash([9, 6]); ctx.strokeStyle = '#c8d24a'
    ctx.strokeRect(185, 190, 150, 210)
    ctx.setLineDash([])
  }
  // live previews
  const fp = $('cropFacePrev'); if (fp) { const c = fp.getContext('2d'); c.clearRect(0, 0, 96, 96); const p = studioDrawParams(96, 96); c.drawImage(studio.queue[studio.idx].img, p.dx, p.dy, p.dw, p.dh); c.strokeStyle = '#ffb84a'; c.lineWidth = 2; c.beginPath(); c.ellipse(48, 49, 30, 35, 0, 0, Math.PI * 2); c.stroke() }
  const op = $('cropOutfitPrev'); if (op) { const c = op.getContext('2d'); c.clearRect(0, 0, 96, 120); c.drawImage(cv, 110, 25, 300, 470, 0, 0, 96, 120) }
  const item = studio.queue[studio.idx]
  $('cropQueueLabel').textContent = `FACE ${item.slot + 1} · ${item.file.name} · photo ${studio.idx + 1}/${studio.queue.length}`
  $('cropApply').textContent = studio.idx < studio.queue.length - 1 ? 'APPLY & NEXT →' : 'APPLY TO ZOMBIE'
}
function syncStudioSliders() {
  if (!studio) return
  $('cropZoom').value = studio.zoom; $('cropZoomVal').textContent = (studio.zoom / 100).toFixed(1) + '×'
  $('cropPanX').value = studio.panX; $('cropPanXVal').textContent = Math.round(studio.panX)
  $('cropPanY').value = studio.panY; $('cropPanYVal').textContent = Math.round(studio.panY)
  $('cropModeFace').classList.toggle('active', studio.mode === 'face')
  $('cropModeOutfit').classList.toggle('active', studio.mode === 'outfit')
}
function showStudioItem() {
  studio.zoom = 140; studio.panX = 0; studio.panY = 0
  syncStudioSliders(); drawStudio()
}
async function openStudioForFiles(files, preferredStart = null) {
  const assignments = buildAssignments(files, preferredStart)
  if (!assignments.length) {
    $('faceStatus').textContent = 'Could not read those images — try PNG or JPG files.'
    return
  }
  const queue = []
  for (const a of assignments) {
    try {
      const url = URL.createObjectURL(a.file)
      const img = await loadImageEl(url)
      queue.push({ slot: a.slot, file: a.file, img, url })
    } catch (err) { console.error('Studio image load failed:', a.file.name, err) }
  }
  if (!queue.length) return
  studio = { queue, idx: 0, mode: 'face', zoom: 140, panX: 0, panY: 0 }
  $('cropStudio').classList.remove('hidden')
  sfx.init()
  showStudioItem()
}
function closeStudio(cancelled = false) {
  if (!studio) return
  for (let i = studio.idx; i < studio.queue.length; i++) URL.revokeObjectURL(studio.queue[i].url)
  studio = null
  $('cropStudio').classList.add('hidden')
  if (cancelled) $('faceStatus').textContent = 'Crop cancelled — faces unchanged.'
}
function applyStudioItem() {
  if (!studio) return
  const item = studio.queue[studio.idx]
  const slot = item.slot
  if (studio.mode === 'outfit') {
    const srcCanvas = studioBuildOutfitCanvas()
    const colors = analyzeOutfit(srcCanvas)
    const faceCanvas = document.createElement('canvas')
    faceCanvas.width = faceCanvas.height = FACE_SIZE
    faceCanvas.getContext('2d').drawImage(srcCanvas, 86, 0, 340, 340, 0, 0, FACE_SIZE, FACE_SIZE)
    applyCustomFace(slot, faceCanvas, faceCanvas.toDataURL('image/jpeg', 0.88),
      { mode: 'outfit', outfit: { sourceCanvas: srcCanvas, colors } })
    $('faceStatus').innerHTML = `Full model applied to face ${slot + 1}: clothes sampled from the photo (shirt ${colors.shirt.join(',')}) and wrapped onto the zombie. Saved on this device.`
  } else {
    const canvas = studioBuildCanvas(512, 512)
    applyCustomFace(slot, canvas, canvas.toDataURL('image/jpeg', 0.88), { mode: 'face' })
    $('faceStatus').innerHTML = `Face crop applied to slot ${slot + 1} — the photo now wraps the 3D head. Saved on this device.`
  }
  sfx.pickup()
  URL.revokeObjectURL(item.url)
  studio.idx++
  if (studio.idx >= studio.queue.length) {
    studio = null
    $('cropStudio').classList.add('hidden')
  } else {
    showStudioItem()
  }
}
function wireCropStudio() {
  $('cropModeFace').addEventListener('click', () => { if (studio) { studio.mode = 'face'; syncStudioSliders(); drawStudio() } })
  $('cropModeOutfit').addEventListener('click', () => { if (studio) { studio.mode = 'outfit'; syncStudioSliders(); drawStudio() } })
  $('cropZoom').addEventListener('input', (e) => { if (studio) { studio.zoom = Number(e.target.value); $('cropZoomVal').textContent = (studio.zoom / 100).toFixed(1) + '×'; drawStudio() } })
  $('cropPanX').addEventListener('input', (e) => { if (studio) { studio.panX = Number(e.target.value); $('cropPanXVal').textContent = Math.round(studio.panX); drawStudio() } })
  $('cropPanY').addEventListener('input', (e) => { if (studio) { studio.panY = Number(e.target.value); $('cropPanYVal').textContent = Math.round(studio.panY); drawStudio() } })
  const cv = $('cropCanvas')
  let dragging = false, lx = 0, ly = 0
  cv.addEventListener('pointerdown', (e) => { if (!studio) return; dragging = true; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId) })
  cv.addEventListener('pointermove', (e) => {
    if (!dragging || !studio) return
    const scale = 520 / cv.getBoundingClientRect().width
    studio.panX = clamp(studio.panX + (e.clientX - lx) * scale, -160, 160)
    studio.panY = clamp(studio.panY + (e.clientY - ly) * scale, -160, 160)
    lx = e.clientX; ly = e.clientY
    syncStudioSliders(); drawStudio()
  })
  const endDrag = () => { dragging = false }
  cv.addEventListener('pointerup', endDrag)
  cv.addEventListener('pointercancel', endDrag)
  $('cropApply').addEventListener('click', applyStudioItem)
  $('cropCancel').addEventListener('click', () => closeStudio(true))
}

// Re-apply faces/outfits saved from earlier visits on this device.
// New format (deadfall_custom_slot_N): {face, outfitSrc, colors, mode}.
// Falls back to the legacy plain-face key for uploads from older builds.
async function loadStoredCustomFaces() {
  let restored = 0
  for (let i = 0; i < FACE_COUNT; i++) {
    try {
      let record = null
      try {
        const raw = localStorage.getItem(FACE_SLOT_PREFIX + i)
        if (raw) record = JSON.parse(raw)
      } catch { /* ignore */ }
      if (!record || !record.face) {
        let legacy = null
        try { legacy = localStorage.getItem(FACE_STORE_PREFIX + i) } catch { /* ignore */ }
        if (legacy) record = { face: legacy, mode: 'face' }
      }
      if (!record || !record.face) continue
      const img = await loadImageEl(record.face)
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = FACE_SIZE
      const side = Math.min(img.naturalWidth, img.naturalHeight)
      canvas.getContext('2d').drawImage(img,
        (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side,
        0, 0, FACE_SIZE, FACE_SIZE)
      G.faceTextures[i] = canvasFaceTexture(canvas)
      customFaceCanvases[i] = canvas
      const el = $(`faceImg${i}`)
      if (el) el.src = record.face
      if (record.outfitSrc) {
        try {
          const oimg = await loadImageEl(record.outfitSrc)
          const oc = document.createElement('canvas')
          oc.width = oimg.naturalWidth; oc.height = oimg.naturalHeight
          oc.getContext('2d').drawImage(oimg, 0, 0)
          const colors = (record.colors && record.colors.shirt) ? record.colors : analyzeOutfit(oc)
          setSlotOutfit(i, { sourceCanvas: oc, colors })
          updateFaceSlotUI(i, true, '★ OUTFIT MODEL — SAVED')
        } catch (err) {
          console.error('Stored outfit failed to load:', err)
          updateFaceSlotUI(i, true)
        }
      } else {
        updateFaceSlotUI(i, true)
      }
      restored++
    } catch (err) { console.error('Stored face failed to load:', err) }
  }
  if (restored) setFaceTextures(G.faceTextures)
  return restored
}

function buildFaceGrid() {
  const grid = $('faceGrid')
  grid.innerHTML = ''
  for (let i = 0; i < FACE_COUNT; i++) {
    const slot = document.createElement('div')
    slot.className = 'face-slot'
    slot.dataset.slot = String(i)
    slot.innerHTML = `
      <img id="faceImg${i}" alt="Zombie face ${i + 1}" />
      <span class="fname">FACE ${i + 1} · face${i + 1}</span>
      <span class="custom-tag" id="faceTag${i}"></span>
      <div class="face-btn-row">
        <button class="face-up-btn" data-slot="${i}" data-action="upload">▲ UPLOAD</button>
        <button class="face-up-btn danger hidden" data-slot="${i}" data-action="reset">RESET</button>
        <button class="face-up-btn hidden" data-slot="${i}" data-action="save" style="grid-column:1/-1">▼ SAVE face${i + 1}.png FILE</button>
      </div>`
    grid.appendChild(slot)
    // drag & drop onto this slot
    slot.addEventListener('dragover', (e) => { e.preventDefault(); slot.classList.add('dragover') })
    slot.addEventListener('dragleave', () => slot.classList.remove('dragover'))
    slot.addEventListener('drop', (e) => {
      e.preventDefault(); slot.classList.remove('dragover')
      if (e.dataTransfer.files.length) openStudioForFiles(e.dataTransfer.files, i)
    })
  }
  grid.querySelectorAll('[data-action="upload"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      pendingFaceSlot = Number(btn.dataset.slot)
      $('faceUpload').click()
    })
  })
  grid.querySelectorAll('[data-action="reset"]').forEach((btn) => {
    btn.addEventListener('click', () => restoreShippedFace(Number(btn.dataset.slot)))
  })
  grid.querySelectorAll('[data-action="save"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.slot)
      const canvas = customFaceCanvases[i]
      if (!canvas) return
      const a = document.createElement('a')
      a.download = `face${i + 1}.png`
      a.href = canvas.toDataURL('image/png')
      a.click()
      $('faceStatus').innerHTML = `Downloaded <code>face${i + 1}.png</code> — put it in <code>public/faces/</code> in the repo, push to GitHub, and Vercel will serve it to every visitor.`
    })
  })
  // dropping images anywhere on the panel assigns them in order
  const panel = $('facePanel')
  panel.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() })
  panel.addEventListener('drop', (e) => {
    if (e.dataTransfer.files.length && !e.target.closest('.face-slot')) {
      e.preventDefault()
      openStudioForFiles(e.dataTransfer.files, null)
    }
  })
  $('btnUploadAll').addEventListener('click', () => {
    pendingFaceSlot = -1
    $('faceUpload').click()
  })
}
$('faceUpload').addEventListener('change', async (e) => {
  const files = [...e.target.files]
  e.target.value = ''
  if (!files.length) { pendingFaceSlot = -1; return }
  const preferred = pendingFaceSlot >= 0 ? pendingFaceSlot : null
  pendingFaceSlot = -1
  await openStudioForFiles(files, preferred)
})
function wireSettings() {
  const sens = $('sensSlider'), vol = $('volSlider'), qual = $('qualitySelect')
  sens.value = settings.sens; $('sensVal').textContent = Number(settings.sens).toFixed(2)
  vol.value = settings.volume; $('volVal').textContent = Math.round(settings.volume * 100) + '%'
  qual.value = settings.quality
  $('btnMute').textContent = settings.muted ? 'SOUND OFF' : 'SOUND ON'
  sens.addEventListener('input', () => {
    settings.sens = Number(sens.value)
    $('sensVal').textContent = settings.sens.toFixed(2)
    saveSettings()
  })
  vol.addEventListener('input', () => {
    settings.volume = Number(vol.value)
    $('volVal').textContent = Math.round(settings.volume * 100) + '%'
    sfx.setVolume(settings.volume)
    saveSettings()
  })
  qual.addEventListener('change', () => {
    settings.quality = qual.value
    applyQuality()
    saveSettings()
  })
  $('btnMute').addEventListener('click', () => { sfx.init(); toggleMute() })
  $('btnHelp').addEventListener('click', () => { sfx.init(); $('helpModal').classList.remove('hidden') })
  $('btnCloseHelp').addEventListener('click', () => $('helpModal').classList.add('hidden'))
}

function quitToMenu() {
  G.mode = 'menu'
  if (document.pointerLockElement) document.exitPointerLock()
  $('pauseScreen').classList.add('hidden')
  $('gameOverScreen').classList.add('hidden')
  $('hud').classList.add('hidden')
  $('touchUI').classList.add('hidden')
  $('lowHealth').classList.remove('on')
  $('damageFlash').style.opacity = '0'
  $('menu').classList.remove('hidden')
  // tear down run scene, build backdrop
  if (G.mapData && G.scene !== G.menuScene) disposeMapGroup(G.mapData.group)
  for (const z of G.zombies) z.dispose()
  G.zombies = []
  for (const p of G.pickups) p.mesh.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => m.dispose()) } })
  G.pickups = []
  enterMenuScene()
  refreshBestLabels()
}

$('btnPlay').addEventListener('click', () => { sfx.init(); sfx.uiClick(); startRun(G.mapId) })
$('btnResume').addEventListener('click', () => {
  sfx.init()
  $('pauseScreen').classList.add('hidden')
  $('hud').classList.remove('hidden')
  G.mode = 'playing'
  lockPointer()
})
$('btnRestartRun').addEventListener('click', () => { sfx.init(); startRun(G.mapId) })
$('btnQuitMenu').addEventListener('click', () => quitToMenu())
$('btnRetry').addEventListener('click', () => { sfx.init(); startRun(G.mapId) })
$('btnGoMenu').addEventListener('click', () => quitToMenu())

// ------------------------------------------------------------ boot
async function boot() {
  applyQuality()
  wireSettings()
  buildFaceGrid()
  wireCropStudio()
  wireMusic()
  refreshBestLabels()
  refreshArsenalUI()
  $('mapTips').innerHTML = MAP_TIPS.city
  selectMapSilent('city')

  $('btnPlay').disabled = true
  const textures = await loadFaceTextures((slot, total, tex) => {
    $('loadBar').style.width = `${Math.round((slot / total) * 100)}%`
    $('loadText').textContent = `Loading zombie face ${slot} / ${total}…`
    const img = $(`faceImg${slot - 1}`)
    if (img) {
      const src = tex.image && tex.image.src ? tex.image.src : `faces/face${slot}.png`
      img.src = src
      // remember whether it came from a real file or the fallback canvas
      const tag = $(`faceTag${slot - 1}`)
      if (tag && tex.isCanvasTexture) tag.textContent = 'PLACEHOLDER'
    }
  })
  G.faceTextures = textures
  shippedFaceTextures = [...textures]
  const fileCount = textures.filter((t) => !t.isCanvasTexture).length
  setFaceTextures(textures)
  // Faces previously uploaded on this site (saved on-device) take precedence.
  // (loadStoredCustomFaces mutates G.faceTextures in place, so ship-count
  // must be computed from the pristine list above first.)
  const restored = await loadStoredCustomFaces()
  $('faceStatus').innerHTML =
    (restored > 0 ? `Restored <b>${restored} uploaded face(s)</b> saved on this device. ` : '') +
    (fileCount === FACE_COUNT
      ? `All ${FACE_COUNT} shipped faces loaded from <code>public/faces/</code>.`
      : `<b>${fileCount}/${FACE_COUNT}</b> faces shipped in <code>public/faces/</code> — upload images above to replace any slot on this site.`)
  $('loadText').textContent = 'Ready.'
  $('loadBar').style.width = '100%'

  enterMenuScene()
  // backdrop zombies were built after setFaceTextures(), so their face
  // materials already use the loaded textures.
  G.mode = 'menu'
  $('loading').classList.add('hidden')
  $('btnPlay').disabled = false
}
function selectMapSilent(id) {
  G.mapId = id
  document.querySelectorAll('.map-card').forEach((c) => c.classList.toggle('selected', c.dataset.map === id))
  $('playMapName').textContent = MAPS[id].name.toUpperCase()
}

// Small handle for debugging / modding from the browser console.
window.__deadfall = {
  G, camera, renderer, startRun, spawnZombie, switchWeapon, tryShoot, THREE,
  setAds: (v) => { adsHeld = !!v }, setFiring: (v) => { firing = !!v },
  assignFaceFiles, openStudioForFiles, restoreShippedFace, customFaceCanvases,
  getStudio: () => studio, awardXP, isUnlocked, startWave, progress, getSlotOutfit,
  interiorLight, triggerSurge, parseYouTubeId, getYtPlayer: () => ytPlayer, loadYtVideo, sfx,
}

applyQuality()
animate()
boot()
