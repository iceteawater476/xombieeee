// Procedural WebAudio SFX — gunshots, reloads, zombie groans, wind ambience.
// No audio assets needed; everything is synthesized.
export class Sfx {
  constructor() {
    this.ctx = null
    this.master = null
    this.volume = 0.8
    this.muted = false
    this.noiseBuf = null
    this.windGain = null
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return }
    try {
      const AC = window.AudioContext || window.webkitAudioContext
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.muted ? 0 : this.volume
      this.master.connect(this.ctx.destination)
      // shared noise buffer (2s white noise)
      const len = this.ctx.sampleRate * 2
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
      const d = this.noiseBuf.getChannelData(0)
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
      this.startWind()
    } catch { /* audio unavailable — game still runs */ }
  }

  setVolume(v) {
    this.volume = v
    if (this.master) this.master.gain.value = this.muted ? 0 : v
  }

  setMuted(m) {
    this.muted = m
    if (this.master) this.master.gain.value = m ? 0 : this.volume
  }

  startWind() {
    if (!this.ctx) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf; src.loop = true
    const filt = this.ctx.createBiquadFilter()
    filt.type = 'bandpass'; filt.frequency.value = 420; filt.Q.value = 0.6
    this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0.035
    src.connect(filt).connect(this.windGain).connect(this.master)
    src.start()
    // slow LFO on wind filter for gusts
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.07
    const lg = this.ctx.createGain(); lg.gain.value = 160
    lfo.connect(lg).connect(filt.frequency); lfo.start()
  }

  noise(dur, { freq = 1800, type = 'lowpass', gain = 0.5, decay = null, when = 0 } = {}) {
    if (!this.ctx) return
    const t = this.ctx.currentTime + when
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf
    src.playbackRate.value = 0.8 + Math.random() * 0.4
    const filt = this.ctx.createBiquadFilter()
    filt.type = type; filt.frequency.value = freq
    const g = this.ctx.createGain()
    const peak = gain
    g.gain.setValueAtTime(peak, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + (decay ?? dur))
    src.connect(filt).connect(g).connect(this.master)
    src.start(t, Math.random() * 1.2)
    src.stop(t + dur + 0.05)
  }

  tone(freqA, freqB, dur, { type = 'sine', gain = 0.2, when = 0 } = {}) {
    if (!this.ctx) return
    const t = this.ctx.currentTime + when
    const osc = this.ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freqA, t)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t + dur)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    osc.connect(g).connect(this.master)
    osc.start(t); osc.stop(t + dur + 0.05)
  }

  shot(kind) {
    if (!this.ctx) return
    if (kind === 'rifle') {
      this.noise(0.16, { freq: 2600, gain: 0.55, decay: 0.13 })
      this.noise(0.08, { freq: 7000, type: 'highpass', gain: 0.25, decay: 0.05 })
      this.tone(170, 45, 0.12, { type: 'triangle', gain: 0.5 })
    } else if (kind === 'shotgun') {
      this.noise(0.32, { freq: 1500, gain: 0.85, decay: 0.3 })
      this.noise(0.12, { freq: 5000, type: 'highpass', gain: 0.3, decay: 0.08 })
      this.tone(120, 32, 0.25, { type: 'triangle', gain: 0.7 })
    } else { // pistol
      this.noise(0.12, { freq: 3200, gain: 0.45, decay: 0.1 })
      this.tone(200, 55, 0.09, { type: 'triangle', gain: 0.4 })
    }
  }

  pump() {
    this.noise(0.06, { freq: 2400, type: 'bandpass', gain: 0.3, decay: 0.05 })
    this.noise(0.06, { freq: 1600, type: 'bandpass', gain: 0.3, decay: 0.05, when: 0.14 })
    this.noise(0.05, { freq: 3000, type: 'bandpass', gain: 0.25, decay: 0.05, when: 0.3 })
  }

  reload(kind) {
    if (kind === 'shotgun') {
      for (let i = 0; i < 5; i++) {
        this.noise(0.05, { freq: 2000 + i * 300, type: 'bandpass', gain: 0.22, decay: 0.04, when: i * 0.28 })
      }
      return
    }
    this.noise(0.05, { freq: 2200, type: 'bandpass', gain: 0.3, decay: 0.045 })           // mag out
    this.noise(0.05, { freq: 1500, type: 'bandpass', gain: 0.3, decay: 0.045, when: kind === 'rifle' ? 0.55 : 0.4 }) // mag in
    this.noise(0.06, { freq: 3200, type: 'bandpass', gain: 0.35, decay: 0.05, when: kind === 'rifle' ? 1.05 : 0.7 }) // rack
  }

  dryFire() { this.noise(0.04, { freq: 2600, type: 'bandpass', gain: 0.25, decay: 0.04 }) }
  switchWeapon() {
    this.noise(0.05, { freq: 1800, type: 'bandpass', gain: 0.2, decay: 0.05 })
    this.noise(0.05, { freq: 2800, type: 'bandpass', gain: 0.2, decay: 0.05, when: 0.09 })
  }

  hitmarker(headshot) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    osc.type = 'square'
    osc.frequency.value = headshot ? 1900 : 1300
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(headshot ? 0.16 : 0.1, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07)
    osc.connect(g).connect(this.master)
    osc.start(t); osc.stop(t + 0.09)
  }

  hurt() {
    this.tone(110, 40, 0.22, { type: 'sawtooth', gain: 0.35 })
    this.noise(0.15, { freq: 700, gain: 0.2, decay: 0.14 })
  }

  zombieHit() { this.noise(0.08, { freq: 500, gain: 0.18, decay: 0.07 }) }
  zombieDie() { this.tone(160, 30, 0.5, { type: 'sawtooth', gain: 0.18 }) }

  groan(intensity = 0.5) {
    if (!this.ctx || !intensity) return
    const t = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    osc.type = 'sawtooth'
    const base = 70 + Math.random() * 55
    osc.frequency.setValueAtTime(base, t)
    osc.frequency.linearRampToValueAtTime(base * (0.65 + Math.random() * 0.2), t + 0.9)
    const vib = this.ctx.createOscillator(); vib.frequency.value = 9 + Math.random() * 6
    const vg = this.ctx.createGain(); vg.gain.value = 7
    vib.connect(vg).connect(osc.frequency)
    const filt = this.ctx.createBiquadFilter()
    filt.type = 'lowpass'; filt.frequency.value = 520
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.14 * intensity, t + 0.18)
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.05)
    osc.connect(filt).connect(g).connect(this.master)
    osc.start(t); vib.start(t)
    osc.stop(t + 1.1); vib.stop(t + 1.1)
  }

  waveHorn() {
    if (!this.ctx) return
    for (const [f, g0] of [[110, 0.16], [165, 0.1], [220, 0.07]]) {
      const t = this.ctx.currentTime
      const osc = this.ctx.createOscillator()
      osc.type = 'sawtooth'; osc.frequency.value = f
      const filt = this.ctx.createBiquadFilter()
      filt.type = 'lowpass'; filt.frequency.setValueAtTime(300, t)
      filt.frequency.linearRampToValueAtTime(900, t + 0.5)
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(g0, t + 0.35)
      g.gain.setValueAtTime(g0, t + 1.1)
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.7)
      osc.connect(filt).connect(g).connect(this.master)
      osc.start(t); osc.stop(t + 1.8)
    }
  }

  pickup() {
    this.tone(660, 880, 0.12, { gain: 0.12 })
    this.tone(990, 990, 0.1, { gain: 0.08, when: 0.08 })
  }

  footstep() {
    this.noise(0.07, { freq: 380 + Math.random() * 200, gain: 0.05, decay: 0.06 })
  }

  uiClick() { this.tone(1200, 1200, 0.05, { type: 'square', gain: 0.05 }) }
}
