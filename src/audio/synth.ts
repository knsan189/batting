// Every sound is synthesized, so the single-file build needs no audio assets.
// The functions only depend on BaseAudioContext and can be rendered offline.
type Audio = { ctx: BaseAudioContext; out: AudioNode; noise: AudioBuffer }

export function whiteNoise(ctx: BaseAudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

// Gain that rises to a peak and decays to silence.
function envelope({ ctx, out }: Audio, at: number, peak: number, attack: number, decay: number) {
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(peak, at + attack)
  gain.gain.exponentialRampToValueAtTime(peak * 0.01, at + attack + decay * 0.95)
  gain.gain.linearRampToValueAtTime(0, at + attack + decay)
  gain.connect(out)
  return gain
}
function burst(
  audio: Audio,
  at: number,
  type: BiquadFilterType,
  frequency: number,
  q: number,
  peak: number,
  attack: number,
  decay: number,
) {
  const { ctx, noise } = audio
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.frequency.setValueAtTime(frequency, at)
  filter.Q.value = q
  source.connect(filter).connect(envelope(audio, at, peak, attack, decay))
  source.start(at, Math.random() * 2)
  source.stop(at + attack + decay)
  return filter.frequency
}
function tone(audio: Audio, at: number, from: number, to: number, peak: number, decay: number) {
  const osc = audio.ctx.createOscillator()
  osc.frequency.setValueAtTime(from, at)
  osc.frequency.exponentialRampToValueAtTime(to, at + decay)
  osc.connect(envelope(audio, at, peak, 0.001, decay))
  osc.start(at)
  osc.stop(at + decay + 0.001)
}

// Power runs from 0 for a tip to 1 for the hardest contact. Clean hits ring, mishits thud.
export function crack(audio: Audio, at: number, power: number, clean: boolean) {
  const level = 0.25 + 0.75 * power
  burst(audio, at, 'highpass', clean ? 1700 : 900, 0.7, 0.4 * level, 0.001, clean ? 0.045 : 0.03)
  tone(audio, at, clean ? 1150 : 620, clean ? 980 : 480, 0.34 * level, clean ? 0.13 : 0.06)
  if (clean) tone(audio, at, 2350, 2100, 0.16 * level, 0.07)
  tone(audio, at, 210, 90, 0.4 * level, 0.09)
}
export function whoosh(audio: Audio, at: number) {
  const frequency = burst(audio, at, 'bandpass', 350, 1.4, 0.9, 0.07, 0.13)
  frequency.exponentialRampToValueAtTime(1500, at + 0.08)
  frequency.exponentialRampToValueAtTime(450, at + 0.2)
}
export function mitt(audio: Audio, at: number) {
  burst(audio, at, 'lowpass', 1500, 0.8, 0.6, 0.001, 0.06)
  tone(audio, at, 170, 75, 0.6, 0.1)
}
export function cheer(audio: Audio, at: number, strength: number) {
  const hold = 1.4 + 2.4 * strength
  for (const [frequency, level] of [
    [520, 0.5],
    [1150, 0.42],
    [2300, 0.16],
  ])
    burst(audio, at, 'bandpass', frequency, 0.9, level * (0.5 + 1.1 * strength), 0.35, hold)
}
export function ambience({ ctx, out, noise }: Audio) {
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 480
  filter.Q.value = 0.6
  const gain = ctx.createGain()
  gain.gain.value = 0.09
  // Slow swell, so the crowd does not sound like static.
  const swell = ctx.createOscillator()
  const depth = ctx.createGain()
  swell.frequency.value = 0.13
  depth.gain.value = 0.03
  swell.connect(depth).connect(gain.gain)
  source.connect(filter).connect(gain).connect(out)
  source.start()
  swell.start()
}
