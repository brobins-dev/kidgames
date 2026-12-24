// Listens to a music file and works out where its beats are, so it can be turned into bars to tap.
// It all happens on this device: the song is never sent anywhere.
import type { Note } from './rhythm-core';

export interface Heard { notes: Note[]; beats: number[]; length: number }

const SIZE = 1024;
const HOP = 256;
const BANDS = 28;

/** A fast Fourier transform, in place. */
function transform(re: Float32Array, im: Float32Array, cos: Float32Array, sin: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const step = n / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
      const a = i + k;
      const b = a + half;
      const c = cos[k * step];
      const s = sin[k * step];
      const x = re[b] * c - im[b] * s;
      const y = re[b] * s + im[b] * c;
      re[b] = re[a] - x;
      im[b] = im[a] - y;
      re[a] += x;
      im[a] += y;
    }
  }
}

/** `rate` samples a second in `sound`, one channel. `tell` hears how far along we are, from 0 to 1. */
export async function listen(sound: Float32Array, rate: number, tell: (done: number) => void = () => {}): Promise<Heard> {
  const frames = Math.max(0, Math.floor((sound.length - SIZE) / HOP));
  const fps = rate / HOP;
  const cos = Float32Array.from({ length: SIZE / 2 }, (_, k) => Math.cos((-2 * Math.PI * k) / SIZE));
  const sin = Float32Array.from({ length: SIZE / 2 }, (_, k) => Math.sin((-2 * Math.PI * k) / SIZE));
  const soft = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  const edges = Array.from({ length: BANDS + 1 }, (_, b) => Math.max(b + 1, Math.round((60 * (9000 / 60) ** (b / BANDS) * SIZE) / rate)));
  const low = Math.ceil((220 * SIZE) / rate);
  const high = Math.floor((1400 * SIZE) / rate);
  const rise = new Float32Array(frames); // how much louder each moment is than the one before
  const tune = new Float32Array(frames); // the strongest note in the singing range, roughly
  let before = new Float32Array(BANDS);
  let now = new Float32Array(BANDS);
  const re = new Float32Array(SIZE);
  const im = new Float32Array(SIZE);
  let breath = performance.now();
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < SIZE; i++) re[i] = sound[f * HOP + i] * soft[i];
    im.fill(0);
    transform(re, im, cos, sin);
    let sum = 0;
    for (let b = 0; b < BANDS; b++) {
      let power = 0;
      for (let k = edges[b]; k < Math.max(edges[b + 1], edges[b] + 1); k++) power += re[k] * re[k] + im[k] * im[k];
      now[b] = Math.log(1 + 20 * Math.sqrt(power));
      if (f && now[b] > before[b]) sum += now[b] - before[b];
    }
    rise[f] = sum;
    let top = 0;
    for (let k = low; k <= high; k++) {
      const power = re[k] * re[k] + im[k] * im[k];
      if (power > top) {
        top = power;
        tune[f] = 69 + 12 * Math.log2((k * rate) / SIZE / 440);
      }
    }
    [before, now] = [now, before];
    if (performance.now() - breath > 30) {
      // Let the screen catch up, so the page never looks frozen.
      tell(f / frames);
      await new Promise((go) => setTimeout(go));
      breath = performance.now();
    }
  }

  // Keep only what stands out from its surroundings.
  const wide = Math.round(fps * 0.5);
  const sums = new Float64Array(frames + 1);
  for (let f = 0; f < frames; f++) sums[f + 1] = sums[f] + rise[f];
  const hit = new Float32Array(frames);
  let square = 0;
  for (let f = 0; f < frames; f++) {
    const a = Math.max(0, f - wide);
    const b = Math.min(frames, f + wide);
    hit[f] = Math.max(0, rise[f] - (sums[b] - sums[a]) / (b - a));
    square += hit[f] * hit[f];
  }
  const size = Math.sqrt(square / Math.max(1, frames)) || 1;
  for (let f = 0; f < frames; f++) hit[f] /= size;

  // How fast is it? Slide the song along itself and see which gap between beats fits best.
  const alike = (lag: number) => {
    let sum = 0;
    for (let f = lag; f < frames; f++) sum += hit[f] * hit[f - lag];
    return sum / Math.max(1, frames - lag);
  };
  const least = Math.round((fps * 60) / 200);
  const most = Math.round((fps * 60) / 60);
  const fit = Array.from({ length: most * 2 + 2 }, (_, lag) => (lag >= least - 1 ? alike(lag) : 0));
  let gap = Math.round(fps / 2);
  let bestFit = -1;
  for (let lag = least; lag <= most; lag++) {
    const speed = Math.log2((60 * fps) / lag / 118);
    const score = (fit[lag] + 0.5 * Math.max(fit[2 * lag - 1], fit[2 * lag], fit[2 * lag + 1])) * Math.exp(-0.5 * (speed / 0.75) ** 2);
    if (score > bestFit) {
      bestFit = score;
      gap = lag;
    }
  }

  // Follow the beat through the song: each beat should be loud, and about one gap after the last.
  const total = new Float32Array(frames);
  const from = new Int32Array(frames).fill(-1);
  for (let f = 0; f < frames; f++) {
    let best = -1e9;
    for (let p = Math.max(0, f - 2 * gap); p <= f - Math.floor(gap / 2); p++) {
      const score = total[p] - 100 * Math.log((f - p) / gap) ** 2;
      if (score > best) {
        best = score;
        from[f] = p;
      }
    }
    total[f] = hit[f] + (from[f] >= 0 && best > 0 ? best : 0);
    if (best <= 0) from[f] = -1;
  }
  let at = -1;
  for (let f = Math.max(0, frames - gap); f < frames; f++) if (at < 0 || total[f] > total[at]) at = f;
  const spots: number[] = [];
  for (; at >= 0; at = from[at]) spots.unshift(at);

  // A bar goes on each beat, and between beats, wherever the music really does something.
  const middle = SIZE / 2 / rate;
  const near = Math.max(1, Math.round(fps * 0.045));
  const notes: Note[] = [];
  const consider = (spot: number, weight: number, needs: number, extra: boolean) => {
    const f = Math.round(spot);
    let peak = 0;
    for (let k = Math.max(0, f - near); k <= Math.min(frames - 1, f + near); k++) peak = Math.max(peak, hit[k]);
    if (peak < needs) return;
    const pitch = tune[Math.min(frames - 1, f + near * 2)] || 60;
    notes.push({ time: spot / fps + middle, midi: Math.round(pitch), len: gap / fps / 2, weight: weight + Math.min(0.9, peak / 8), extra });
  };
  spots.forEach((spot, i) => {
    const next = spots[i + 1] ?? spot + gap;
    consider(spot, i % 2 ? 3 : 4, 0.35, false);
    consider((spot + next) / 2, 2, 1, false);
    consider(spot + (next - spot) / 4, 1, 1.6, true);
    consider(spot + ((next - spot) * 3) / 4, 1, 1.6, true);
  });
  tell(1);
  return { notes: notes.sort((a, b) => a.time - b.time), beats: spots.map((s) => s / fps + middle), length: sound.length / rate };
}
