// The Rhythm Road band. Every instrument is made from scratch here, so there are no sound files to download.
import type { Sound } from './rhythm-core';
import type { Voice } from './rhythm-songs';

const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
// For each voice: the waves it is made of (shape, pitch, share), its brightness, how it fades,
// and how loud to play it so that the tune stands out from the band by about the same amount in every song.
const VOICES: Record<Voice, { waves: [OscillatorType, number, number][]; bright: number; fade: number; attack: number; loud: number }> = {
  bell: { waves: [['sine', 1, 0.8], ['sine', 2, 0.35], ['sine', 4.02, 0.12]], bright: 9000, fade: 1.1, attack: 0.004, loud: 0.31 },
  synth: { waves: [['sawtooth', 0.996, 0.32], ['sawtooth', 1.004, 0.32], ['square', 0.5, 0.12]], bright: 3200, fade: 0.9, attack: 0.012, loud: 0.72 },
  pluck: { waves: [['triangle', 1, 0.8], ['square', 1, 0.16], ['sine', 2, 0.2]], bright: 4200, fade: 0.42, attack: 0.004, loud: 0.32 },
  brass: { waves: [['sawtooth', 1, 0.4], ['sawtooth', 1.005, 0.25], ['sine', 1, 0.3]], bright: 2300, fade: 0.8, attack: 0.03, loud: 0.5 },
  chip: { waves: [['square', 1, 0.3], ['square', 1.003, 0.16], ['triangle', 2, 0.2]], bright: 5000, fade: 0.8, attack: 0.005, loud: 0.43 },
};

export class Band {
  /** The instruments. */
  out: GainNode;
  /** A recording, which is left just as it is. */
  plain: GainNode;
  private ctx: BaseAudioContext;
  private echo: GainNode;
  private hiss: AudioBuffer;

  constructor(ctx: BaseAudioContext, beat: number) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    const squash = ctx.createDynamicsCompressor(); // keeps loud moments from crackling
    squash.threshold.value = -14;
    squash.ratio.value = 5;
    squash.attack.value = 0.004;
    squash.release.value = 0.18;
    const last = ctx.createGain();
    last.gain.value = 0.72;
    this.out.connect(squash).connect(last).connect(ctx.destination);
    this.plain = ctx.createGain();
    this.plain.connect(ctx.destination);
    this.echo = ctx.createGain();
    this.echo.gain.value = 0.22;
    const delay = ctx.createDelay(1);
    delay.delayTime.value = Math.min(0.9, beat * 0.75);
    const again = ctx.createGain();
    again.gain.value = 0.32;
    this.echo.connect(delay);
    delay.connect(again).connect(delay);
    delay.connect(this.out);
    this.hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  volume(on: boolean) {
    this.out.gain.value = on ? 0.8 : 0;
    this.plain.gain.value = on ? 1 : 0;
  }
  /** Fades out and lets go of everything, including notes that haven't started. */
  stop() {
    const { currentTime } = this.ctx;
    for (const node of [this.out, this.plain]) {
      node.gain.cancelScheduledValues(currentTime);
      node.gain.setTargetAtTime(0, currentTime, 0.02);
      setTimeout(() => node.disconnect(), 150);
    }
  }

  private shape(at: number, attack: number, loud: number, fade: number, end: number) {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + attack);
    gain.gain.setTargetAtTime(loud * 0.35, at + attack, fade / 2.5);
    gain.gain.setTargetAtTime(0, Math.max(at + attack, end - 0.03), 0.035);
    gain.connect(this.out);
    return gain;
  }
  private wave(type: OscillatorType, freq: number, at: number, end: number, into: AudioNode) {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.connect(into);
    osc.start(at);
    osc.stop(end + 0.2);
    return osc;
  }
  private filter(type: BiquadFilterType, freq: number, into: AudioNode, q = 0.7) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(into);
    return f;
  }
  private noise(at: number, fade: number, loud: number, type: BiquadFilterType, freq: number, q?: number) {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(loud, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + fade);
    gain.connect(this.out);
    const source = this.ctx.createBufferSource();
    source.buffer = this.hiss;
    source.connect(this.filter(type, freq, gain, q));
    source.start(at, Math.random() * 0.4, fade + 0.05);
  }

  /** A soft pop, straight away, for every bar that's tapped. */
  pop() {
    const at = this.ctx.currentTime;
    const osc = this.wave('sine', 520, at, at + 0.05, this.shape(at, 0.002, 0.09, 0.03, at + 0.05));
    osc.frequency.exponentialRampToValueAtTime(260, at + 0.05);
  }
  /** One note of the tune. */
  lead(voice: Voice, midi: number, at: number, len: number, share = 1) {
    const { waves, bright, fade, attack, loud } = VOICES[voice];
    const end = at + Math.max(len * 0.95, 0.16);
    const gain = this.shape(at, attack, loud * share, fade, end);
    gain.connect(this.echo);
    const tone = this.filter('lowpass', bright, gain);
    tone.frequency.setValueAtTime(bright, at);
    tone.frequency.setTargetAtTime(bright * 0.55, at + attack, fade / 2);
    for (const [type, times, part] of waves) {
      const level = this.ctx.createGain();
      level.gain.value = part;
      level.connect(tone);
      this.wave(type, pitch(midi) * times, at, end, level);
    }
  }

  play({ kind, midi, len, loud }: Sound, at: number, voice: Voice) {
    if (kind === 'lead') return this.lead(voice, midi, at, len, loud);
    if (kind === 'kick') {
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.75 * loud, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.26);
      gain.connect(this.out);
      const osc = this.wave('sine', 150, at, at + 0.2, gain);
      osc.frequency.setValueAtTime(150, at);
      osc.frequency.exponentialRampToValueAtTime(44, at + 0.11);
    } else if (kind === 'snare') {
      this.noise(at, 0.16, 0.34 * loud, 'bandpass', 1900, 0.6);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.16 * loud, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.09);
      gain.connect(this.out);
      this.wave('triangle', 190, at, at + 0.1, gain);
    } else if (kind === 'hat') this.noise(at, 0.05, 0.1 * loud, 'highpass', 7500);
    else if (kind === 'crash') this.noise(at, 1.1, 0.13 * loud, 'highpass', 5200);
    else if (kind === 'click') this.wave('square', loud === 1 ? 1320 : 990, at, at + 0.04, this.shape(at, 0.002, 0.12, 0.02, at + 0.04));
    else if (kind === 'bass') {
      const tone = this.filter('lowpass', 620, this.shape(at, 0.008, 0.36 * loud, 0.5, at + len * 0.9));
      this.wave('sawtooth', pitch(midi), at, at + len, tone);
      this.wave('sine', pitch(midi), at, at + len, tone);
    } else if (kind === 'chord') this.wave('sawtooth', pitch(midi), at, at + len, this.filter('lowpass', 1500, this.shape(at, 0.015, 0.07 * loud, 0.6, at + len * 0.9)));
    else this.wave('triangle', pitch(midi), at, at + len, this.shape(at, 0.004, 0.055 * loud, 0.16, at + len));
  }
}
