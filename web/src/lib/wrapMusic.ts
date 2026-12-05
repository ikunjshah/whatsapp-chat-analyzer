/**
 * Background music for Wrap, synthesized live with the Web Audio API: an upbeat
 * pop loop (I–V–vi–IV in C, 108 BPM) with pads, a plucked arpeggio, bass and
 * drums that come in after a one-bar intro. No audio files, nothing fetched.
 */

const BPM = 108
const STEP = 60 / BPM / 4 // sixteenth notes
const LOOKAHEAD = 0.15 // seconds scheduled ahead of the clock
const VOLUME = 0.5

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12)

// One bar per chord: C, G, Am, F. Close voicings so the pad stays smooth.
const CHORDS = [
  { pad: [60, 64, 67], arp: [72, 76, 79, 84], bass: 36 },
  { pad: [59, 62, 67], arp: [71, 74, 79, 83], bass: 43 },
  { pad: [60, 64, 69], arp: [72, 76, 81, 84], bass: 45 },
  { pad: [60, 65, 69], arp: [72, 77, 81, 84], bass: 41 },
]
const ARP = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 1, 2]
const BASS_STEPS = new Set([0, 3, 6, 8, 11, 14])
const KICK_STEPS = new Set([0, 8, 10])
const SNARE_STEPS = new Set([4, 12])

export interface WrapMusic {
  setMuted: (muted: boolean) => void
  /** Pausing suspends the audio clock, so the loop resumes on the very next beat. */
  setPaused: (paused: boolean) => void
  stop: () => void
}

export function startWrapMusic(muted = false): WrapMusic | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  const ctx = new Ctx()
  void ctx.resume()

  const master = ctx.createGain()
  master.gain.value = 0
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -14
  comp.ratio.value = 3
  master.connect(comp).connect(ctx.destination)

  // A soft echo for the pluck, so it feels wide without a reverb file.
  const echo = ctx.createDelay(1)
  echo.delayTime.value = STEP * 3
  const feedback = ctx.createGain()
  feedback.gain.value = 0.3
  const wet = ctx.createGain()
  wet.gain.value = 0.25
  echo.connect(feedback).connect(echo)
  echo.connect(wet).connect(master)

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

  const env = (g: GainNode, t: number, peak: number, attack: number, decay: number) => {
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(peak, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  }

  const pad = (notes: number[], t: number) => {
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1100
    filter.connect(master)
    const len = STEP * 16
    for (const n of notes) {
      for (const detune of [-7, 7]) {
        const o = ctx.createOscillator()
        o.type = 'sawtooth'
        o.frequency.value = midi(n)
        o.detune.value = detune
        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0001, t)
        g.gain.linearRampToValueAtTime(0.022, t + 0.35)
        g.gain.setValueAtTime(0.022, t + len - 0.25)
        g.gain.linearRampToValueAtTime(0.0001, t + len + 0.05)
        o.connect(g).connect(filter)
        o.start(t)
        o.stop(t + len + 0.1)
      }
    }
  }

  const pluck = (n: number, t: number) => {
    const o = ctx.createOscillator()
    o.type = 'triangle'
    o.frequency.value = midi(n)
    const g = ctx.createGain()
    env(g, t, 0.09, 0.005, 0.28)
    o.connect(g)
    g.connect(master)
    g.connect(echo)
    o.start(t)
    o.stop(t + 0.35)
  }

  const bass = (n: number, t: number) => {
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.value = midi(n)
    const sub = ctx.createOscillator()
    sub.type = 'square'
    sub.frequency.value = midi(n)
    const subGain = ctx.createGain()
    subGain.gain.value = 0.12
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 420
    const g = ctx.createGain()
    env(g, t, 0.32, 0.01, 0.3)
    o.connect(g)
    sub.connect(subGain).connect(lp).connect(g)
    g.connect(master)
    o.start(t)
    sub.start(t)
    o.stop(t + 0.4)
    sub.stop(t + 0.4)
  }

  const kick = (t: number) => {
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(140, t)
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14)
    const g = ctx.createGain()
    env(g, t, 0.85, 0.003, 0.32)
    o.connect(g).connect(master)
    o.start(t)
    o.stop(t + 0.4)
  }

  const hiss = (t: number, type: BiquadFilterType, freq: number, peak: number, decay: number) => {
    const src = ctx.createBufferSource()
    src.buffer = noise
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    const g = ctx.createGain()
    env(g, t, peak, 0.002, decay)
    src.connect(f).connect(g).connect(master)
    src.start(t)
    src.stop(t + decay + 0.05)
  }

  let step = 0
  let next = ctx.currentTime + 0.08
  const schedule = () => {
    while (next < ctx.currentTime + LOOKAHEAD) {
      const bar = Math.floor(step / 16)
      const s = step % 16
      const chord = CHORDS[bar % CHORDS.length]
      if (s === 0) pad(chord.pad, next)
      if (s % 2 === 0 || bar > 0) pluck(chord.arp[ARP[s]], next)
      // Bar one is the intro: pads and pluck only. Then the band comes in.
      if (bar > 0) {
        if (BASS_STEPS.has(s)) bass(chord.bass, next)
        if (KICK_STEPS.has(s)) kick(next)
        if (SNARE_STEPS.has(s)) {
          hiss(next, 'bandpass', 1900, 0.32, 0.17)
          hiss(next + 0.012, 'bandpass', 1400, 0.18, 0.12)
        }
        if (s % 2 === 0) hiss(next, 'highpass', 7500, s === 14 ? 0.09 : 0.06, s === 14 ? 0.22 : 0.045)
      }
      step++
      next += STEP
    }
  }
  schedule()
  const timer = window.setInterval(schedule, 25)

  const fade = (to: number, secs: number) => {
    const now = ctx.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setValueAtTime(master.gain.value, now)
    master.gain.linearRampToValueAtTime(to, now + secs)
  }
  let isMuted = muted
  let isPaused = false
  let suspendTimer = 0
  if (!muted) fade(VOLUME, 1.4)

  let stopped = false
  return {
    setMuted: (m) => {
      isMuted = m
      if (!stopped && !isPaused) fade(m ? 0 : VOLUME, 0.25)
    },
    setPaused: (p) => {
      if (stopped || p === isPaused) return
      isPaused = p
      window.clearTimeout(suspendTimer)
      if (p) {
        // A short fade avoids a click, then the clock stops.
        fade(0, 0.12)
        suspendTimer = window.setTimeout(() => isPaused && void ctx.suspend(), 140)
      } else {
        void ctx.resume().then(() => !stopped && !isPaused && fade(isMuted ? 0 : VOLUME, 0.2))
      }
    },
    stop: () => {
      if (stopped) return
      stopped = true
      window.clearTimeout(suspendTimer)
      void ctx.resume()
      fade(0, 0.5)
      window.setTimeout(() => {
        window.clearInterval(timer)
        void ctx.close()
      }, 600)
    },
  }
}
