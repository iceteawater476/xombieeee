// Zombie face textures.
//
// Drop your own images into  public/faces/  named  face1.png … face6.png
// (or face1.jpg / .jpeg / .webp — any of these extensions are tried in order).
// Whatever you put there is what the zombies wear. If a file is missing, a
// procedurally-drawn fallback face is generated so the game always runs.
//
// You can also replace a face live from the main menu (upload button per slot).
import * as THREE from 'three'

export const FACE_COUNT = 6
const EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp']

function makeCanvas(size = 512) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return c
}

// Draws a grotesque front-facing zombie face on a 2D canvas (fallback only).
export function drawFallbackFace(slot) {
  const S = 512
  const c = makeCanvas(S)
  const ctx = c.getContext('2d')
  const palettes = [
    { skin: '#9aa37e', dark: '#5d6647', iris: '#d8c33c' },
    { skin: '#96916f', dark: '#565441', iris: '#c02818' },
    { skin: '#b09a7a', dark: '#6d5a40', iris: '#e4e4dc' },
    { skin: '#8a9aa0', dark: '#46525c', iris: '#46c8a0' },
    { skin: '#baa888', dark: '#776a54', iris: '#f08c1e' },
    { skin: '#92826e', dark: '#514335', iris: '#a03cc8' },
  ]
  const p = palettes[(slot - 1) % palettes.length]
  ctx.fillStyle = p.skin; ctx.fillRect(0, 0, S, S)
  // mottling
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.08})`
    ctx.beginPath()
    ctx.arc(Math.random() * S, Math.random() * S, 6 + Math.random() * 38, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(232,232,208,${0.03 + Math.random() * 0.06})`
    ctx.beginPath()
    ctx.arc(Math.random() * S, Math.random() * S, 5 + Math.random() * 20, 0, Math.PI * 2)
    ctx.fill()
  }
  // forehead wrinkles
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 5
  for (let i = 0; i < 3; i++) {
    const y = 116 + i * 22
    ctx.beginPath(); ctx.moveTo(122, y); ctx.lineTo(256, y + 4); ctx.lineTo(390, y); ctx.stroke()
  }
  // sunken sockets + eyes
  for (const cx of [172, 340]) {
    ctx.fillStyle = p.dark
    ctx.beginPath(); ctx.ellipse(cx, 214, 72, 40, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#e8e2c6'
    ctx.beginPath(); ctx.ellipse(cx, 214, 45, 27, 0, 0, Math.PI * 2); ctx.fill()
    const off = (Math.random() - 0.5) * 22
    ctx.fillStyle = p.iris
    ctx.beginPath(); ctx.ellipse(cx + off, 214, 20, 20, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#0a0808'
    ctx.beginPath(); ctx.ellipse(cx + off, 214, 8, 12, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.beginPath(); ctx.arc(cx + off - 3, 208, 3, 0, Math.PI * 2); ctx.fill()
    // veins
    ctx.strokeStyle = 'rgba(170,30,26,0.6)'; ctx.lineWidth = 3
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2
      ctx.beginPath(); ctx.moveTo(cx, 214)
      ctx.lineTo(cx + Math.cos(a) * 38, 214 + Math.sin(a) * 22); ctx.stroke()
    }
  }
  // angry brows
  ctx.fillStyle = 'rgba(26,20,14,0.92)'
  ctx.beginPath(); ctx.moveTo(102, 190); ctx.lineTo(238, 208); ctx.lineTo(236, 226); ctx.lineTo(108, 212); ctx.closePath(); ctx.fill()
  ctx.beginPath(); ctx.moveTo(274, 208); ctx.lineTo(410, 186); ctx.lineTo(404, 210); ctx.lineTo(276, 226); ctx.closePath(); ctx.fill()
  // nose
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.beginPath(); ctx.moveTo(256, 250); ctx.lineTo(232, 322); ctx.lineTo(252, 132 * 0 + 332); ctx.closePath(); ctx.fill()
  ctx.beginPath(); ctx.moveTo(256, 250); ctx.lineTo(280, 322); ctx.lineTo(260, 332); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#141210'
  ctx.beginPath(); ctx.ellipse(237, 326, 11, 9, 0, 0, Math.PI * 2); ctx.fill()
  ctx.beginPath(); ctx.ellipse(275, 326, 11, 9, 0, 0, Math.PI * 2); ctx.fill()
  // scar
  ctx.strokeStyle = 'rgba(140,22,18,0.85)'; ctx.lineWidth = 8
  ctx.beginPath(); const sx = slot % 2 ? 118 : 388
  ctx.moveTo(sx, 296); ctx.lineTo(sx + (slot % 2 ? 62 : -44), 382); ctx.stroke()
  ctx.strokeStyle = 'rgba(215,205,185,0.8)'; ctx.lineWidth = 4
  for (let i = 1; i < 5; i++) {
    const tx = sx + (slot % 2 ? 62 : -44) * (i / 5), ty = 296 + 86 * (i / 5)
    ctx.beginPath(); ctx.moveTo(tx - 11, ty - 3); ctx.lineTo(tx + 11, ty + 3); ctx.stroke()
  }
  // mouth — open maw with teeth
  ctx.fillStyle = '#180608'
  ctx.beginPath(); ctx.ellipse(256, 406, 82, 44, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = 'rgba(120,26,30,0.9)'
  ctx.beginPath(); ctx.ellipse(256, 428, 56, 20, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#cfc4a4'
  const teeth = 3 + (slot % 4)
  for (let i = 0; i < teeth; i++) {
    const tx = 190 + i * (140 / teeth)
    ctx.beginPath()
    ctx.moveTo(tx, 372); ctx.lineTo(tx + 13, 372); ctx.lineTo(tx + 6, 388 + Math.random() * 10)
    ctx.closePath(); ctx.fill()
  }
  // hair strands
  ctx.strokeStyle = 'rgba(22,18,14,0.9)'
  for (let i = 0; i < 40; i++) {
    const x = 30 + Math.random() * 450
    ctx.lineWidth = 5 + Math.random() * 6
    ctx.beginPath(); ctx.moveTo(x, 4)
    ctx.lineTo(x + (Math.random() - 0.5) * 80, 40 + Math.random() * 90); ctx.stroke()
  }
  // vignette
  const g = ctx.createRadialGradient(256, 256, 180, 256, 256, 380)
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S)
  return c
}

function fallbackTexture(slot) {
  const t = new THREE.CanvasTexture(drawFallbackFace(slot))
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function tryLoad(url) {
  return new Promise((resolve) => {
    new THREE.TextureLoader().load(
      url,
      (tex) => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; resolve(tex) },
      undefined,
      () => resolve(null),
    )
  })
}

// Loads all 6 faces. Tries /faces/faceN.<ext> for each extension in order,
// then falls back to a generated face. Returns Texture[6].
export async function loadFaceTextures(onProgress) {
  const textures = []
  for (let slot = 1; slot <= FACE_COUNT; slot++) {
    let tex = null
    for (const ext of EXTENSIONS) {
      tex = await tryLoad(`faces/face${slot}.${ext}`)
      if (tex) break
    }
    if (!tex) tex = fallbackTexture(slot)
    textures.push(tex)
    onProgress?.(slot, FACE_COUNT, tex)
  }
  return textures
}

// Create a texture from a user-uploaded file (menu upload buttons).
export function textureFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    new THREE.TextureLoader().load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace
        tex.anisotropy = 4
        resolve({ tex, url })
      },
      undefined,
      (err) => { URL.revokeObjectURL(url); reject(err) },
    )
  })
}

// Best-effort URL for the menu thumbnails.
export function defaultFaceUrl(slot) {
  return `faces/face${slot}.png`
}
