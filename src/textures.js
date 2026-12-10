// Procedural canvas textures — asphalt, sand, brick facades, wood, stone, roads.
// Everything is generated at runtime so the game ships with zero texture assets
// (except the zombie faces in public/faces/).
import * as THREE from 'three'

function makeCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  return [c, c.getContext('2d')]
}

function seededRand(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function toTexture(canvas, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(canvas)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(rx, ry)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function noiseOver(ctx, w, h, rnd, alpha, light = 255, dark = 0) {
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * alpha
    d[i] = Math.max(0, Math.min(255, d[i] + n))
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n))
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n))
  }
  ctx.putImageData(img, 0, 0)
}

function speckle(ctx, w, h, rnd, count, colors, rMin = 1, rMax = 4) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[(rnd() * colors.length) | 0]
    const r = rMin + rnd() * (rMax - rMin)
    ctx.beginPath()
    ctx.arc(rnd() * w, rnd() * h, r, 0, Math.PI * 2)
    ctx.fill()
  }
}

function cracks(ctx, w, h, rnd, count, color) {
  ctx.strokeStyle = color
  for (let i = 0; i < count; i++) {
    let x = rnd() * w, y = rnd() * h
    ctx.lineWidth = 1 + rnd() * 1.5
    ctx.beginPath(); ctx.moveTo(x, y)
    const segs = 3 + (rnd() * 5 | 0)
    for (let s = 0; s < segs; s++) {
      x += (rnd() - 0.5) * 70; y += (rnd() - 0.5) * 70
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
}

export function asphaltTexture(rx = 14, ry = 14) {
  const [c, ctx] = makeCanvas(512, 512)
  const rnd = seededRand(101)
  ctx.fillStyle = '#43444a'; ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 40; i++) { // patchy tonal slabs
    ctx.fillStyle = `rgba(${55 + rnd() * 30 | 0},${56 + rnd() * 30 | 0},${60 + rnd() * 30 | 0},0.35)`
    ctx.fillRect(rnd() * 512, rnd() * 512, 60 + rnd() * 180, 60 + rnd() * 180)
  }
  speckle(ctx, 512, 512, rnd, 5200, ['#55565c', '#33343a', '#6a6b72', '#2b2c31'], 1, 3)
  cracks(ctx, 512, 512, rnd, 14, 'rgba(18,18,22,0.55)')
  // expansion joints
  ctx.strokeStyle = 'rgba(20,20,24,0.7)'; ctx.lineWidth = 3
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath(); ctx.moveTo(i * 128, 0); ctx.lineTo(i * 128, 512); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, i * 128); ctx.lineTo(512, i * 128); ctx.stroke()
  }
  // oil stains
  for (let i = 0; i < 6; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = 24 + rnd() * 60
    const g = ctx.createRadialGradient(x, y, 2, x, y, r)
    g.addColorStop(0, 'rgba(12,12,16,0.5)'); g.addColorStop(1, 'rgba(12,12,16,0)')
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
  }
  return toTexture(c, rx, ry)
}

export function roadTexture() {
  const [c, ctx] = makeCanvas(256, 512)
  const rnd = seededRand(202)
  ctx.fillStyle = '#3a3b40'; ctx.fillRect(0, 0, 256, 512)
  speckle(ctx, 256, 512, rnd, 2600, ['#4b4c52', '#2e2f34', '#5b5c62'], 1, 3)
  cracks(ctx, 256, 512, rnd, 8, 'rgba(15,15,18,0.5)')
  // worn centre dashes (drawn vertical, texture repeats along road)
  ctx.fillStyle = 'rgba(214,178,84,0.75)'
  ctx.fillRect(122, 20, 12, 110)
  ctx.fillStyle = 'rgba(220,220,215,0.5)'
  ctx.fillRect(10, 0, 7, 512); ctx.fillRect(239, 0, 7, 512)
  // tyre wear bands
  ctx.fillStyle = 'rgba(20,20,24,0.22)'
  ctx.fillRect(38, 0, 34, 512); ctx.fillRect(184, 0, 34, 512)
  noiseOver(ctx, 256, 512, rnd, 26)
  return toTexture(c, 1, 8)
}

export function sandTexture(rx = 16, ry = 16) {
  const [c, ctx] = makeCanvas(512, 512)
  const rnd = seededRand(303)
  ctx.fillStyle = '#a8875c'; ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(${150 + rnd() * 60 | 0},${118 + rnd() * 44 | 0},${74 + rnd() * 30 | 0},0.3)`
    ctx.beginPath()
    ctx.ellipse(rnd() * 512, rnd() * 512, 30 + rnd() * 120, 16 + rnd() * 60, rnd() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  speckle(ctx, 512, 512, rnd, 7000, ['#c2a273', '#8f7148', '#d3ba8f', '#77613d'], 1, 2.5)
  // wind ripples
  ctx.strokeStyle = 'rgba(120,96,58,0.35)'; ctx.lineWidth = 2
  for (let i = 0; i < 22; i++) {
    const y = rnd() * 512
    ctx.beginPath()
    for (let x = 0; x <= 512; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.05 + i) * 5)
    ctx.stroke()
  }
  // scattered pebbles + dry tufts
  speckle(ctx, 512, 512, rnd, 260, ['#6e5a3c', '#54452d', '#cbb086'], 2, 6)
  ctx.strokeStyle = 'rgba(122,104,58,0.8)'; ctx.lineWidth = 2
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 512, y = rnd() * 512
    for (let b = 0; b < 4; b++) {
      ctx.beginPath(); ctx.moveTo(x, y)
      ctx.lineTo(x + (rnd() - 0.5) * 16, y - 6 - rnd() * 10); ctx.stroke()
    }
  }
  return toTexture(c, rx, ry)
}

export function grassTexture(rx = 16, ry = 16, dark = false) {
  const [c, ctx] = makeCanvas(512, 512)
  const rnd = seededRand(dark ? 707 : 404)
  ctx.fillStyle = dark ? '#2c3524' : '#46503a'; ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 70; i++) {
    const tones = dark ? ['rgba(38,48,30,0.5)', 'rgba(52,60,38,0.45)', 'rgba(30,36,24,0.5)']
                       : ['rgba(82,94,62,0.45)', 'rgba(60,70,46,0.5)', 'rgba(102,110,76,0.4)']
    ctx.fillStyle = tones[(rnd() * tones.length) | 0]
    ctx.beginPath()
    ctx.ellipse(rnd() * 512, rnd() * 512, 24 + rnd() * 110, 14 + rnd() * 60, rnd() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  // dirt patches
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = dark ? 'rgba(56,48,36,0.55)' : 'rgba(96,84,62,0.5)'
    ctx.beginPath()
    ctx.ellipse(rnd() * 512, rnd() * 512, 12 + rnd() * 54, 8 + rnd() * 30, rnd() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  // grass blades
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * 512, y = rnd() * 512
    ctx.strokeStyle = dark ? `rgba(${52 + rnd() * 30 | 0},${66 + rnd() * 30 | 0},38,0.8)`
                           : `rgba(${92 + rnd() * 40 | 0},${104 + rnd() * 36 | 0},58,0.85)`
    ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.moveTo(x, y)
    ctx.lineTo(x + (rnd() - 0.5) * 5, y - 4 - rnd() * 8); ctx.stroke()
  }
  speckle(ctx, 512, 512, rnd, 900, dark ? ['#3d4630', '#242c1e'] : ['#5c6a4a', '#39432e'], 1, 3)
  return toTexture(c, rx, ry)
}

export function dirtTexture(rx = 10, ry = 10) {
  const [c, ctx] = makeCanvas(512, 512)
  const rnd = seededRand(505)
  ctx.fillStyle = '#6b5840'; ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 50; i++) {
    ctx.fillStyle = `rgba(${88 + rnd() * 40 | 0},${70 + rnd() * 30 | 0},${48 + rnd() * 22 | 0},0.4)`
    ctx.beginPath()
    ctx.ellipse(rnd() * 512, rnd() * 512, 20 + rnd() * 90, 12 + rnd() * 50, rnd() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  speckle(ctx, 512, 512, rnd, 4200, ['#7d684c', '#57452f', '#94805f', '#463723'], 1, 3.5)
  cracks(ctx, 512, 512, rnd, 18, 'rgba(40,30,18,0.5)')
  return toTexture(c, rx, ry)
}

export function concreteTexture(rx = 1, ry = 1, tint = '#8d8d89', seed = 606) {
  const [c, ctx] = makeCanvas(512, 512)
  const rnd = seededRand(seed)
  ctx.fillStyle = tint; ctx.fillRect(0, 0, 512, 512)
  speckle(ctx, 512, 512, rnd, 3600, ['rgba(0,0,0,0.10)', 'rgba(255,255,255,0.08)', 'rgba(60,60,58,0.12)'], 1, 3)
  // formwork seams + tie holes
  ctx.strokeStyle = 'rgba(40,40,38,0.45)'; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(0, 170); ctx.lineTo(512, 170); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(0, 341); ctx.lineTo(512, 341); ctx.stroke()
  ctx.fillStyle = 'rgba(40,40,38,0.5)'
  for (const [x, y] of [[128, 85], [384, 85], [128, 256], [384, 256], [128, 426], [384, 426]]) {
    ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill()
  }
  // rain streaks
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 512
    const g = ctx.createLinearGradient(x, 0, x, 512)
    g.addColorStop(0, 'rgba(52,52,50,0.28)'); g.addColorStop(1, 'rgba(52,52,50,0)')
    ctx.fillStyle = g
    ctx.fillRect(x, rnd() * 120, 3 + rnd() * 10, 220 + rnd() * 260)
  }
  cracks(ctx, 512, 512, rnd, 7, 'rgba(45,45,42,0.5)')
  noiseOver(ctx, 512, 512, rnd, 22)
  return toTexture(c, rx, ry)
}

// Building facade with window grid. seed varies lit/broken ratio.
export function facadeTexture(seed = 1, base = '#7a6a58') {
  const [c, ctx] = makeCanvas(512, 512)
  const rnd = seededRand(seed * 7919 + 13)
  ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 512)
  // brick hints
  ctx.strokeStyle = 'rgba(0,0,0,0.14)'; ctx.lineWidth = 2
  for (let y = 0; y < 512; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke() }
  for (let row = 0; row < 32; row++) {
    const off = (row % 2) * 24
    for (let x = off; x < 512; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, row * 16); ctx.lineTo(x, row * 16 + 16); ctx.stroke()
    }
  }
  speckle(ctx, 512, 512, rnd, 2400, ['rgba(0,0,0,0.10)', 'rgba(255,255,255,0.07)'], 1, 3)
  // floors of windows
  const cols = 5, rows = 5
  const cw = 512 / cols, ch = 512 / rows
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cw + cw * 0.24, y = r * ch + ch * 0.18, w = cw * 0.52, h = ch * 0.62
      const roll = rnd()
      ctx.fillStyle = 'rgba(25,24,22,0.95)'; ctx.fillRect(x - 4, y - 4, w + 8, h + 8) // frame shadow
      if (roll < 0.14) { // lit window
        const warm = rnd() > 0.3
        ctx.fillStyle = warm ? '#d8a94e' : '#b9c9c4'
        ctx.fillRect(x, y, w, h)
        ctx.fillStyle = 'rgba(0,0,0,0.35)'
        ctx.fillRect(x, y + h * 0.55, w, 3) // blind line
      } else if (roll < 0.34) { // broken - jagged glass shards
        ctx.fillStyle = '#14181c'; ctx.fillRect(x, y, w, h)
        ctx.fillStyle = 'rgba(150,170,180,0.5)'
        ctx.beginPath()
        ctx.moveTo(x, y); ctx.lineTo(x + w * 0.4, y + h * 0.3); ctx.lineTo(x + w * 0.15, y + h * 0.1); ctx.lineTo(x, y + h * 0.35)
        ctx.closePath(); ctx.fill()
        ctx.beginPath()
        ctx.moveTo(x + w, y + h * 0.7); ctx.lineTo(x + w * 0.55, y + h); ctx.lineTo(x + w, y + h)
        ctx.closePath(); ctx.fill()
      } else { // dark glass with sky smudge
        ctx.fillStyle = '#1a2026'; ctx.fillRect(x, y, w, h)
        const g = ctx.createLinearGradient(x, y, x + w, y + h)
        g.addColorStop(0, 'rgba(140,160,175,0.35)'); g.addColorStop(0.5, 'rgba(140,160,175,0)')
        ctx.fillStyle = g; ctx.fillRect(x, y, w, h)
      }
      // mullion cross
      ctx.fillStyle = 'rgba(15,15,15,0.85)'
      ctx.fillRect(x + w / 2 - 2, y, 4, h)
      ctx.fillRect(x, y + h / 2 - 2, w, 4)
      // sill
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - 6, y + h + 2, w + 12, 5)
    }
  }
  // grime at base + streaks
  const g = ctx.createLinearGradient(0, 400, 0, 512)
  g.addColorStop(0, 'rgba(20,18,14,0)'); g.addColorStop(1, 'rgba(20,18,14,0.55)')
  ctx.fillStyle = g; ctx.fillRect(0, 400, 512, 112)
  for (let i = 0; i < 18; i++) {
    const x = rnd() * 512
    ctx.fillStyle = 'rgba(30,28,24,0.18)'
    ctx.fillRect(x, rnd() * 200, 4 + rnd() * 12, 160 + rnd() * 220)
  }
  return toTexture(c)
}

export function woodTexture(rx = 1, ry = 1, seed = 808) {
  const [c, ctx] = makeCanvas(512, 512)
  const rnd = seededRand(seed)
  ctx.fillStyle = '#8a6b48'; ctx.fillRect(0, 0, 512, 512)
  const planks = 4
  for (let p = 0; p < planks; p++) {
    const y0 = p * 128
    ctx.fillStyle = `rgba(${120 + rnd() * 40 | 0},${92 + rnd() * 28 | 0},${58 + rnd() * 20 | 0},0.55)`
    ctx.fillRect(0, y0, 512, 128)
    // grain lines
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(70,50,28,${0.15 + rnd() * 0.3})`
      ctx.lineWidth = 1 + rnd() * 2
      const y = y0 + rnd() * 128
      ctx.beginPath(); ctx.moveTo(0, y)
      for (let x = 0; x <= 512; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 3)
      ctx.stroke()
    }
    // knots
    for (let i = 0; i < 3; i++) {
      const x = rnd() * 512, y = y0 + 20 + rnd() * 88
      ctx.strokeStyle = 'rgba(60,42,22,0.7)'; ctx.lineWidth = 3
      ctx.beginPath(); ctx.ellipse(x, y, 7 + rnd() * 6, 4 + rnd() * 4, 0, 0, Math.PI * 2); ctx.stroke()
    }
    ctx.fillStyle = 'rgba(25,18,10,0.8)'; ctx.fillRect(0, y0, 512, 4)
    ctx.fillStyle = 'rgba(255,230,190,0.12)'; ctx.fillRect(0, y0 + 4, 512, 3)
  }
  speckle(ctx, 512, 512, rnd, 1400, ['rgba(40,28,14,0.25)', 'rgba(220,190,140,0.15)'], 1, 3)
  // stencilled marking
  ctx.font = 'bold 44px monospace'; ctx.fillStyle = 'rgba(30,26,20,0.55)'
  ctx.fillText('SUPPLY', 30, 268)
  return toTexture(c, rx, ry)
}

export function corrugatedTexture(rx = 3, ry = 1, tint = '#7d8480', seed = 909) {
  const [c, ctx] = makeCanvas(512, 512)
  const rnd = seededRand(seed)
  ctx.fillStyle = tint; ctx.fillRect(0, 0, 512, 512)
  for (let x = 0; x < 512; x += 32) {
    const g = ctx.createLinearGradient(x, 0, x + 32, 0)
    g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(0.5, 'rgba(255,255,255,0.13)'); g.addColorStop(1, 'rgba(0,0,0,0.28)')
    ctx.fillStyle = g; ctx.fillRect(x, 0, 32, 512)
  }
  // rust blooms
  for (let i = 0; i < 22; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = 12 + rnd() * 55
    const g = ctx.createRadialGradient(x, y, 2, x, y, r)
    g.addColorStop(0, 'rgba(138,74,38,0.55)'); g.addColorStop(1, 'rgba(138,74,38,0)')
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
  }
  // rust streaks from top bolts
  for (let i = 0; i < 14; i++) {
    const x = rnd() * 512
    ctx.fillStyle = 'rgba(120,64,32,0.4)'
    ctx.fillRect(x, 0, 3 + rnd() * 5, 80 + rnd() * 240)
  }
  noiseOver(ctx, 512, 512, rnd, 20)
  return toTexture(c, rx, ry)
}

export function stoneTexture(rx = 1, ry = 1, seed = 111) {
  const [c, ctx] = makeCanvas(512, 512)
  const rnd = seededRand(seed)
  ctx.fillStyle = '#6e6e68'; ctx.fillRect(0, 0, 512, 512)
  // ashlar blocks
  const bh = 64
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * 64
    for (let x = -64 + off; x < 512; x += 128) {
      ctx.fillStyle = `rgba(${96 + rnd() * 30 | 0},${96 + rnd() * 28 | 0},${88 + rnd() * 24 | 0},0.6)`
      ctx.fillRect(x + 3, row * bh + 3, 122, bh - 6)
    }
  }
  ctx.strokeStyle = 'rgba(30,30,28,0.6)'; ctx.lineWidth = 4
  for (let y = 0; y <= 512; y += bh) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke() }
  speckle(ctx, 512, 512, rnd, 3200, ['rgba(0,0,0,0.14)', 'rgba(255,255,255,0.09)', 'rgba(70,80,50,0.16)'], 1, 4)
  cracks(ctx, 512, 512, rnd, 9, 'rgba(35,35,32,0.55)')
  // moss
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = 'rgba(74,92,52,0.3)'
    ctx.beginPath()
    ctx.ellipse(rnd() * 512, 380 + rnd() * 132, 14 + rnd() * 50, 8 + rnd() * 24, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  return toTexture(c, rx, ry)
}

export function signTexture(text, sub, bg = '#23282c', fg = '#d8c890', seed = 5) {
  const [c, ctx] = makeCanvas(512, 160)
  const rnd = seededRand(seed)
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 160)
  speckle(ctx, 512, 160, rnd, 500, ['rgba(0,0,0,0.25)', 'rgba(255,255,255,0.06)'], 1, 3)
  ctx.strokeStyle = fg; ctx.globalAlpha = 0.75; ctx.lineWidth = 4
  ctx.strokeRect(10, 10, 492, 140); ctx.globalAlpha = 1
  ctx.fillStyle = fg
  ctx.font = 'bold 62px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.fillText(text, 256, sub ? 78 : 102)
  if (sub) { ctx.font = '26px Georgia, serif'; ctx.fillText(sub, 256, 122) }
  // peeling paint
  ctx.fillStyle = bg
  for (let i = 0; i < 24; i++) {
    ctx.beginPath()
    ctx.arc(rnd() * 512, rnd() * 160, 2 + rnd() * 9, 0, Math.PI * 2)
    ctx.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// Soft radial sprite (muzzle flash star, particle puff, cloud blob...)
export function glowTexture(inner = 'rgba(255,220,150,1)', outer = 'rgba(255,120,20,0)') {
  const [c, ctx] = makeCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62)
  g.addColorStop(0, inner); g.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.55)')); g.addColorStop(1, outer)
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function flashTexture() {
  const [c, ctx] = makeCanvas(256, 256)
  ctx.clearRect(0, 0, 256, 256)
  ctx.translate(128, 128)
  const rnd = seededRand(42)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rnd() * 0.5
    const len = 70 + rnd() * 50
    ctx.save(); ctx.rotate(a)
    const g = ctx.createLinearGradient(0, 0, len, 0)
    g.addColorStop(0, 'rgba(255,230,160,0.95)')
    g.addColorStop(0.5, 'rgba(255,160,50,0.7)')
    g.addColorStop(1, 'rgba(255,90,10,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(0, -13); ctx.lineTo(len, 0); ctx.lineTo(0, 13)
    ctx.closePath(); ctx.fill()
    ctx.restore()
  }
  const g2 = ctx.createRadialGradient(0, 0, 1, 0, 0, 44)
  g2.addColorStop(0, 'rgba(255,246,200,1)')
  g2.addColorStop(0.5, 'rgba(255,190,80,0.8)')
  g2.addColorStop(1, 'rgba(255,120,20,0)')
  ctx.fillStyle = g2
  ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// Clock face for the university clock tower (static time ~4:20).
export function clockTexture() {
  const [c, ctx] = makeCanvas(256, 256)
  ctx.clearRect(0, 0, 256, 256)
  ctx.fillStyle = '#ece5d2'
  ctx.beginPath(); ctx.arc(128, 128, 124, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = '#2b2b2e'; ctx.lineWidth = 10
  ctx.beginPath(); ctx.arc(128, 128, 118, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = '#8a6f3c'; ctx.lineWidth = 3
  ctx.beginPath(); ctx.arc(128, 128, 106, 0, Math.PI * 2); ctx.stroke()
  // ticks + numerals
  ctx.fillStyle = '#232326'
  ctx.font = 'bold 26px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  const numerals = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2
    ctx.font = i % 3 === 0 ? 'bold 27px Georgia, serif' : 'bold 20px Georgia, serif'
    ctx.fillText(numerals[i], 128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84)
    const x1 = 128 + Math.cos(a) * 103, y1 = 128 + Math.sin(a) * 103
    const x2 = 128 + Math.cos(a) * 112, y2 = 128 + Math.sin(a) * 112
    ctx.strokeStyle = '#232326'; ctx.lineWidth = 4
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
  }
  const hand = (angleH, len, wdt, col) => {
    const a = angleH * Math.PI * 2 - Math.PI / 2
    ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(128, 128)
    ctx.lineTo(128 + Math.cos(a) * len, 128 + Math.sin(a) * len); ctx.stroke()
  }
  hand((4.33 / 12), 58, 11, '#1c1c1f') // hour ~4:20
  hand((20 / 60), 86, 8, '#1c1c1f')    // minute
  hand((32 / 60), 94, 3, '#a32a1e')    // second hand (static)
  ctx.fillStyle = '#8a6f3c'
  ctx.beginPath(); ctx.arc(128, 128, 9, 0, Math.PI * 2); ctx.fill()
  // weathering
  const rnd = seededRand(99)
  speckle(ctx, 256, 256, rnd, 260, ['rgba(90,80,60,0.18)', 'rgba(255,255,255,0.25)'], 1, 3)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function brickTexture(seed = 31) {
  const [c, ctx] = makeCanvas(512, 512)
  const rnd = seededRand(seed)
  ctx.fillStyle = '#5d4f42'; ctx.fillRect(0, 0, 512, 512)
  const bh = 26, bw = 74
  for (let row = 0; row < 512 / bh; row++) {
    const off = (row % 2) * (bw / 2)
    for (let x = -bw + off; x < 512; x += bw) {
      ctx.fillStyle = `rgb(${118 + rnd() * 36 | 0},${72 + rnd() * 24 | 0},${54 + rnd() * 18 | 0})`
      ctx.fillRect(x + 3, row * bh + 3, bw - 6, bh - 6)
      ctx.fillStyle = 'rgba(255,220,180,0.10)'
      ctx.fillRect(x + 3, row * bh + 3, bw - 6, 5)
    }
  }
  speckle(ctx, 512, 512, rnd, 2200, ['rgba(0,0,0,0.16)', 'rgba(255,255,255,0.07)'], 1, 3)
  const g = ctx.createLinearGradient(0, 380, 0, 512)
  g.addColorStop(0, 'rgba(18,16,12,0)'); g.addColorStop(1, 'rgba(18,16,12,0.5)')
  ctx.fillStyle = g; ctx.fillRect(0, 380, 512, 132)
  return toTexture(c)
}
