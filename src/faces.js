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

// ============================================================================
// Spherical head texture: the uploaded face photo is warped around a sphere
// head (equirectangular 1024×512). Canvas centre (u=0.5) maps to the FRONT of
// the sphere via texture offset, the seam lands at the back of the head, and
// the remaining surface is filled with blended skin, ears, hair cap + back
// hair, grime and jaw shadow so the photo wraps convincingly around the model.
// ============================================================================
const HEAD_PALETTES = [
  { skin: '#9aa37e', hair: '#241d16', hairLight: '#4a3b2a' },
  { skin: '#96916f', hair: '#16161a', hairLight: '#33333a' },
  { skin: '#b09a7a', hair: '#8a8578', hairLight: '#b3aea0' },
  { skin: '#8a9aa0', hair: '#201a14', hairLight: '#42362a' },
  { skin: '#baa888', hair: '#2e2a24', hairLight: '#554c40' },
  { skin: '#92826e', hair: '#6e6a62', hairLight: '#98948a' },
]

export function makeHeadTexture(source, slotIndex = 0) {
  const W = 1024, H = 512
  const c = makeCanvas(W) // square helper makes W×W; fix height below
  c.height = H
  const ctx = c.getContext('2d')
  const pal = HEAD_PALETTES[slotIndex % HEAD_PALETTES.length]
  const hairY = (x) => 96 + 79 * Math.pow(Math.abs(x - W / 2) / (W / 2), 1.6)

  // skin base (vertical gradient + mottling)
  const base = ctx.createLinearGradient(0, 0, 0, H)
  base.addColorStop(0, pal.skin); base.addColorStop(0.55, pal.skin); base.addColorStop(1, '#6b6a58')
  ctx.fillStyle = base; ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 200; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.07})`
    ctx.beginPath()
    ctx.ellipse(Math.random() * W, Math.random() * H, 6 + Math.random() * 36, 4 + Math.random() * 22, Math.random() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = `rgba(235,235,215,${0.03 + Math.random() * 0.05})`
    ctx.beginPath()
    ctx.arc(Math.random() * W, Math.random() * H, 4 + Math.random() * 18, 0, Math.PI * 2)
    ctx.fill()
  }

  // the face photo at the centre-front, top corners rounded into the skin
  if (source && (source.width || source.naturalWidth)) {
    // Photo-dominant: fills most of the front hemisphere. Wider + vertically
    // squashed to compensate sphere pole compression so eyes/mouth land on
    // the front at a natural, readable size.
    const fw = 492, fh = 392, fx = W / 2 - fw / 2, fy = 66
    ctx.save()
    ctx.beginPath()
    if (ctx.roundRect) ctx.roundRect(fx, fy, fw, fh, 80)
    else ctx.rect(fx, fy, fw, fh)
    ctx.clip()
    ctx.drawImage(source, fx, fy, fw, fh)
    // cheek shading blends the photo edges into the surrounding skin
    for (const [gx, dir] of [[fx, 1], [fx + fw, -1]]) {
      const gr = ctx.createLinearGradient(gx, 0, gx + dir * 46, 0)
      gr.addColorStop(0, 'rgba(0,0,0,0.34)'); gr.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = gr; ctx.fillRect(Math.min(gx, gx + dir * 46), fy, 46, fh)
    }
    ctx.restore()
  }

  // ears at the anatomical sides (±90° from the front)
  for (const ex of [256, 768]) {
    ctx.fillStyle = pal.skin
    ctx.beginPath(); ctx.ellipse(ex, 272, 27, 42, 0, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 4
    ctx.beginPath(); ctx.ellipse(ex, 272, 27, 42, 0, 0, Math.PI * 2); ctx.stroke()
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 3
    ctx.beginPath(); ctx.ellipse(ex, 274, 13, 24, 0, 0, Math.PI * 2); ctx.stroke()
  }

  // hair cap: top band with a curved hairline (higher at front, lower at back)
  const hairGrad = ctx.createLinearGradient(0, 0, 0, 200)
  hairGrad.addColorStop(0, pal.hairLight); hairGrad.addColorStop(1, pal.hair)
  ctx.fillStyle = hairGrad
  ctx.beginPath()
  ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 175)
  ctx.quadraticCurveTo(W * 0.75, 118, W / 2, 96)
  ctx.quadraticCurveTo(W * 0.25, 118, 0, 175)
  ctx.closePath(); ctx.fill()
  // back-of-head hair panel (wraps the seam at both canvas edges)
  ctx.fillStyle = pal.hair
  ctx.fillRect(0, 168, 74, 138); ctx.fillRect(W - 74, 168, 74, 138)
  // strands
  for (let i = 0; i < 110; i++) {
    const x = Math.random() * W
    const len = hairY(x) + Math.random() * 22
    ctx.strokeStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.4)' : 'rgba(255,244,220,0.16)'
    ctx.lineWidth = 1.5 + Math.random() * 2.5
    ctx.beginPath(); ctx.moveTo(x, 0)
    ctx.lineTo(x + (Math.random() - 0.5) * 16, len); ctx.stroke()
  }
  // sideburns
  for (const sx of [306, 718]) {
    ctx.fillStyle = pal.hair
    ctx.beginPath()
    ctx.moveTo(sx, 150); ctx.lineTo(sx + 26, 158); ctx.lineTo(sx + 20, 252); ctx.lineTo(sx + 2, 246)
    ctx.closePath(); ctx.fill()
  }
  // grime streaks running down from the hairline
  for (let i = 0; i < 14; i++) {
    const x = 340 + Math.random() * 344
    const y0 = hairY(x)
    const gr = ctx.createLinearGradient(0, y0, 0, y0 + 90)
    gr.addColorStop(0, 'rgba(30,26,18,0.22)'); gr.addColorStop(1, 'rgba(30,26,18,0)')
    ctx.fillStyle = gr
    ctx.fillRect(x, y0, 3 + Math.random() * 5, 50 + Math.random() * 60)
  }
  // jaw / neck shadow at the bottom pole
  const neck = ctx.createLinearGradient(0, H - 70, 0, H)
  neck.addColorStop(0, 'rgba(10,10,8,0)'); neck.addColorStop(1, 'rgba(10,10,8,0.5)')
  ctx.fillStyle = neck; ctx.fillRect(0, H - 70, W, 70)
  // subtle side vignette
  for (const [gx, dir] of [[0, 1], [W, -1]]) {
    const gr = ctx.createLinearGradient(gx, 0, gx + dir * 120, 0)
    gr.addColorStop(0, 'rgba(0,0,0,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = gr; ctx.fillRect(Math.min(gx, gx + dir * 120), 0, 120, H)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.offset.x = 0.25 // canvas centre -> front of the sphere (+Z)
  tex.anisotropy = 4
  return tex
}

// ============================================================================
// Outfit analysis: sample dominant colours from a full photo (shirt / pants /
// skin / hair regions) and build wrap-around clothing textures with the
// photo's own garments printed at the front of the torso and legs.
// ============================================================================
function avgRegion(ctx, w, h, rx, ry, rw, rh) {
  const x0 = Math.floor(rx * w), y0 = Math.floor(ry * h)
  const x1 = Math.floor((rx + rw) * w), y1 = Math.floor((ry + rh) * h)
  const step = Math.max(3, Math.floor(w / 110))
  let r = 0, g = 0, b = 0, n = 0
  const img = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data
  const iw = x1 - x0
  for (let y = 0; y < y1 - y0; y += step) {
    for (let x = 0; x < iw; x += step) {
      const i = (y * iw + x) * 4
      r += img[i]; g += img[i + 1]; b += img[i + 2]; n++
    }
  }
  if (!n) return [128, 128, 128]
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)]
}

function fixBrightness(rgb, minLum, maxLum) {
  const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
  if (lum <= 0.5) return [Math.round(minLum), Math.round(minLum), Math.round(minLum)]
  let f = 1
  if (lum < minLum) f = Math.min(3, minLum / lum)
  else if (lum > maxLum) f = maxLum / lum
  return rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * f))))
}

export function analyzeOutfit(canvas) {
  // Regions are fractions of the studio's portrait-guide capture (512×802):
  // head circle at top-centre, dashed torso box in the middle, legs below it.
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const w = canvas.width, h = canvas.height
  return {
    shirt: fixBrightness(avgRegion(ctx, w, h, 0.30, 0.38, 0.40, 0.34), 48, 205),
    pants: fixBrightness(avgRegion(ctx, w, h, 0.36, 0.82, 0.28, 0.15), 26, 175),
    skin: fixBrightness(avgRegion(ctx, w, h, 0.37, 0.07, 0.26, 0.20), 75, 215),
    hair: fixBrightness(avgRegion(ctx, w, h, 0.35, 0.005, 0.30, 0.06), 14, 145),
  }
}

const rgbStr = ([r, g, b], a = 1) => `rgba(${r},${g},${b},${a})`

function fabricNoise(ctx, w, h, seed) {
  let s = seed * 9301 + 49297
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.06)'
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2)
  }
  // woven hints
  ctx.strokeStyle = 'rgba(0,0,0,0.05)'; ctx.lineWidth = 1
  for (let y = 0; y < h; y += 5) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
}

export function makeOutfitTextures(sourceCanvas, colors) {
  // Shirt wrap (1024×256): photo torso printed at canvas centre = model front
  const sc = makeCanvas(1024); sc.height = 256
  const sctx = sc.getContext('2d')
  sctx.fillStyle = rgbStr(colors.shirt); sctx.fillRect(0, 0, 1024, 256)
  const sg = sctx.createLinearGradient(0, 0, 0, 256)
  sg.addColorStop(0, 'rgba(255,255,255,0.13)'); sg.addColorStop(0.8, 'rgba(0,0,0,0.10)'); sg.addColorStop(1, 'rgba(0,0,0,0.3)')
  sctx.fillStyle = sg; sctx.fillRect(0, 0, 1024, 256)
  if (sourceCanvas) {
    const sw = sourceCanvas.width, sh = sourceCanvas.height
    sctx.globalAlpha = 0.78
    sctx.drawImage(sourceCanvas, sw * 0.18, sh * 0.33, sw * 0.64, sh * 0.47, 252, 6, 520, 244)
    sctx.globalAlpha = 1
    sctx.fillStyle = rgbStr(colors.shirt, 0.30); sctx.fillRect(252, 6, 520, 244)
  }
  // cloth folds
  for (let i = 0; i < 30; i++) {
    const x = Math.random() * 1024
    const gr = sctx.createLinearGradient(x, 0, x + 14, 0)
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)')
    sctx.fillStyle = gr; sctx.fillRect(x, 0, 14, 256)
  }
  fabricNoise(sctx, 1024, 256, 7)
  // collar + hem
  sctx.fillStyle = 'rgba(0,0,0,0.3)'; sctx.fillRect(442, 0, 140, 16)
  sctx.fillStyle = 'rgba(0,0,0,0.28)'; sctx.fillRect(0, 238, 1024, 18)

  // Pants wrap (1024×256)
  const pc = makeCanvas(1024); pc.height = 256
  const pctx = pc.getContext('2d')
  pctx.fillStyle = rgbStr(colors.pants); pctx.fillRect(0, 0, 1024, 256)
  const pg = pctx.createLinearGradient(0, 0, 0, 256)
  pg.addColorStop(0, 'rgba(255,255,255,0.08)'); pg.addColorStop(1, 'rgba(0,0,0,0.32)')
  pctx.fillStyle = pg; pctx.fillRect(0, 0, 1024, 256)
  if (sourceCanvas) {
    const sw = sourceCanvas.width, sh = sourceCanvas.height
    pctx.globalAlpha = 0.62
    pctx.drawImage(sourceCanvas, sw * 0.24, sh * 0.76, sw * 0.52, sh * 0.22, 252, 6, 520, 244)
    pctx.globalAlpha = 1
    pctx.fillStyle = rgbStr(colors.pants, 0.35); pctx.fillRect(252, 6, 520, 244)
  }
  fabricNoise(pctx, 1024, 256, 13)
  pctx.fillStyle = 'rgba(0,0,0,0.3)'; pctx.fillRect(0, 236, 1024, 20) // cuffs
  pctx.fillStyle = 'rgba(0,0,0,0.22)'; pctx.fillRect(0, 0, 1024, 12)  // waistband

  const shirtTexture = new THREE.CanvasTexture(sc)
  shirtTexture.colorSpace = THREE.SRGBColorSpace
  shirtTexture.wrapS = THREE.RepeatWrapping
  shirtTexture.offset.x = 0.5 // canvas centre -> cylinder front
  shirtTexture.anisotropy = 4
  const pantsTexture = new THREE.CanvasTexture(pc)
  pantsTexture.colorSpace = THREE.SRGBColorSpace
  pantsTexture.wrapS = THREE.RepeatWrapping
  pantsTexture.offset.x = 0.5
  pantsTexture.anisotropy = 4
  return { shirtTexture, pantsTexture }
}
