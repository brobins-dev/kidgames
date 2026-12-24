// The rules of Rhythm Road, with no drawing or sound: turning a song into squares and a backing band.
import type { Beat, Song } from './rhythm-songs';

export const LEVELS = [
  { name: 'Easy', gap: 0.55, ahead: 2.5, late: 0.26, doubles: false, holds: false },
  { name: 'Medium', gap: 0.3, ahead: 2, late: 0.2, doubles: false, holds: true },
  { name: 'Hard', gap: 0.17, ahead: 1.5, late: 0.15, doubles: true, holds: true },
] as const;
export type Level = (typeof LEVELS)[number];
export const PERFECT = 0.08;

export type Kind = 'kick' | 'snare' | 'hat' | 'crash' | 'click' | 'bass' | 'chord' | 'pick' | 'lead';
export interface Sound { time: number; kind: Kind; midi: number; len: number; loud: number }
export interface Tile { time: number; lane: number; midi: number; len: number; hold: number; state: 'coming' | 'hit' | 'missed' }
export interface Chart { tiles: Tile[]; band: Sound[]; beats: number[]; length: number }
/** `extra` notes only turn up on Hard, to fill in the long notes. */
export interface Note { time: number; midi: number; len: number; weight: number; extra?: boolean }

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Reads one part of a tune. `at` and `len` are in eighths of a bar. */
export function read(tune: string) {
  const notes: { at: number; len: number; midi: number }[] = [];
  const bars = tune.split('|').map((bar, b) => {
    let at = 0;
    for (const [, bend, name, drop, count] of bar.matchAll(/([_^]?)([A-Ga-gz])(,?)(\d*)/g)) {
      const len = Number(count || 1);
      if (name !== 'z') notes.push({ at: b * 8 + at, len, midi: 60 + STEP[name.toUpperCase()] + (name > 'Z' ? 12 : 0) + (bend === '^' ? 1 : bend ? -1 : 0) - (drop ? 12 : 0) });
      at += len;
    }
    return at;
  });
  return { notes, bars };
}
/** The three notes of a chord such as Am, starting from the C below middle C. */
export function chord(name: string) {
  const root = 48 + STEP[name[0]] - (name[1] === 'b' ? 1 : 0);
  return [root, root + (name.endsWith('m') ? 3 : 4), root + 7];
}

// Which eighths of a bar each part of the band plays on.
const GROOVES: Record<Beat, { kick: number[]; snare: number[]; hat: number[]; bass: [number, number][]; chord: number[]; pick: boolean }> = {
  pop: { kick: [0, 3, 4], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7], bass: [[0, 0], [3, 0], [4, 0], [6, 7]], chord: [0, 4], pick: true },
  disco: { kick: [0, 2, 4, 6], snare: [2, 6], hat: [1, 3, 5, 7], bass: [[0, 0], [1, 12], [2, 0], [3, 12], [4, 0], [5, 12], [6, 0], [7, 12]], chord: [1, 3, 5, 7], pick: false },
  swing: { kick: [0, 4], snare: [2, 6], hat: [0, 2, 3, 4, 6, 7], bass: [[0, 0], [4, 7]], chord: [2, 6], pick: false },
  rock: { kick: [0, 4, 5], snare: [2, 6], hat: [0, 2, 4, 6], bass: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0]], chord: [0, 3, 6], pick: false },
  sneaky: { kick: [0, 4], snare: [2, 6], hat: [1, 3, 5, 7], bass: [[0, 0], [2, 7], [4, 0], [6, 7]], chord: [2, 6], pick: false },
  dreamy: { kick: [0, 3], snare: [4], hat: [0, 2, 4, 6], bass: [[0, 0], [5, 7]], chord: [0], pick: true },
};

/** Everything the band and the tune play, in order, with the tune kept apart. */
export function perform(song: Song) {
  const tune: Note[] = [];
  const band: Sound[] = [];
  const beats: number[] = [];
  const groove = GROOVES[song.beat];
  // In swing, the notes between the beats come a little late.
  const swing = (u: number) => (song.beat === 'swing' && u % 2 === 1 ? u + 1 / 3 : u);
  let start = 0;
  let eighth = 30 / song.bpm;
  let shift = song.up;
  for (let k = 4; k; k--) band.push({ time: -k * eighth * 2, kind: 'click', midi: 0, len: 0.1, loud: k === 4 ? 1 : 0.7 });
  for (const { part, up = 0, power, bpm = song.bpm } of song.order) {
    eighth = 30 / bpm;
    shift = song.up + up;
    const { notes } = read(song.parts[part].tune);
    const bars = song.parts[part].chords.split('|');
    const when = (u: number) => start + swing(u) * eighth;
    for (const [i, n] of notes.entries()) {
      const on = n.at % 8;
      if (n.len >= 4 && i % 2) for (let u = 2; u < n.len; u += 2) {
        const pair = bars[Math.floor((n.at + u) / 8)].split(',');
        const tones = chord(pair[(n.at + u) % 8 >= 4 ? pair.length - 1 : 0]).map((m) => m + 12 + shift);
        tune.push({ time: when(n.at + u), midi: tones[(u / 2 + i) % 3], len: eighth * 2, weight: 1, extra: true });
      }
      tune.push({ time: when(n.at), midi: n.midi + shift, len: when(n.at + n.len) - when(n.at), weight: (on === 0 ? 4 : on === 4 ? 3 : on % 2 === 0 ? 2 : 1) + (n.len > 2 ? 0.5 : 0) });
    }
    bars.forEach((names, b) => {
      const pair = names.split(',');
      const at = (u: number) => when(b * 8 + u);
      const tones = (u: number) => chord(pair[u >= 4 ? pair.length - 1 : 0]).map((m) => m + shift);
      const add = (kind: Kind, u: number, midi: number, len: number, loud: number) => band.push({ time: at(u), kind, midi, len: len * eighth, loud });
      for (let k = 0; k < 8; k += 2) beats.push(at(k));
      if (!b && power) add('crash', 0, 0, 8, power / 2);
      const last = b === bars.length - 1;
      if (power) for (const u of groove.kick) add('kick', u, 0, 1, 1);
      for (const u of groove.snare) if (power || u === 6) add('snare', u, 0, 1, power ? 1 : 0.5);
      if (last) for (const u of [5, 7]) add('snare', u, 0, 1, 0.6); // a little fill into the next part
      for (const u of groove.hat) add('hat', u, 0, 1, u % 2 ? 0.7 : 1);
      if (power === 2) for (const u of [0, 2, 4, 6]) add('hat', u + 0.5, 0, 1, 0.4);
      groove.bass.forEach(([u, over], i) => add('bass', u, tones(u)[0] - 12 + over, (groove.bass[i + 1]?.[0] ?? 8) - u, 1));
      for (const u of pair.length > 1 && groove.chord.length === 1 ? [0, 4] : groove.chord) for (const m of tones(u)) add('chord', u, m + 12, groove.chord.length > 2 ? 0.8 : groove.chord.length === 2 && !groove.pick ? 1 : 3.6 / (pair.length > 1 ? 1 : groove.chord.length === 1 ? 0.5 : 1), 1);
      if (groove.pick && power) for (let u = 0; u < 8; u++) add('pick', u, tones(u)[[0, 1, 2, 1][u % 4]] + 24, 1, u % 2 ? 0.6 : 0.8);
    });
    start += bars.length * 8 * eighth;
  }
  tune.sort((a, b) => a.time - b.time);
  // One last "ta-da!"
  const home = tune.findLast((n) => !n.extra)!.midi;
  tune.push({ time: start, midi: home, len: eighth * 8, weight: 5 });
  beats.push(start);
  const minor = /m$/.test(song.parts[song.order.at(-1)!.part].chords.split(/[|,]/).at(-1)!) || song.beat === 'sneaky';
  const root = 48 + (((home % 12) + 12) % 12);
  for (const kind of ['kick', 'crash'] as const) band.push({ time: start, kind, midi: 0, len: 2, loud: 1 });
  band.push({ time: start, kind: 'bass', midi: root - 12, len: eighth * 7, loud: 1 });
  for (const m of [root, root + (minor ? 3 : 4), root + 7]) band.push({ time: start, kind: 'chord', midi: m + 12, len: eighth * 7, loud: 1 });
  return { tune, band, beats, length: start + Math.max(2, eighth * 9) };
}

/** Keeps the notes that matter most, never closer together than `gap` seconds. */
export function thin<T extends { time: number; weight: number }>(notes: T[], gap: number) {
  const kept: T[] = [];
  for (const n of [...notes].sort((a, b) => b.weight - a.weight || a.time - b.time)) if (kept.every((k) => Math.abs(k.time - n.time) >= gap - 0.002)) kept.push(n);
  return kept.sort((a, b) => a.time - b.time);
}

/** Gives each note a lane: up the scale steps right, down steps left. The same song always comes out the same. */
export function lanes(notes: { midi: number }[]) {
  const out: number[] = [];
  let run = 1;
  notes.forEach((n, i) => {
    if (!i) return out.push(1);
    const was = out[i - 1];
    const step = n.midi - notes[i - 1].midi;
    let lane = was + Math.sign(step) * (Math.abs(step) >= 7 ? 2 : 1);
    if (step && (lane < 0 || lane > 2)) lane = was === 1 ? (step > 0 ? 2 : 0) : i % 2 ? 1 : 2 - was; // off the edge: carry on from another lane
    if (lane === was && run >= 4) lane = was === 1 ? (i % 2 ? 0 : 2) : 1;
    run = lane === was ? run + 1 : 1;
    out.push(lane);
  });
  return out;
}

export function squares(notes: Note[], level: Level): Tile[] {
  const picked = thin(notes.filter((n) => level.doubles || !n.extra), level.gap);
  const where = lanes(picked);
  const tiles = picked.map((n, i): Tile => {
    const hold = Math.min(n.len, (picked[i + 1]?.time ?? 1e9) - n.time) - 0.25;
    return { time: n.time, lane: where[i], midi: n.midi, len: n.len, hold: level.holds && hold > 0.4 ? hold : 0, state: 'coming' };
  });
  if (level.doubles) for (const [i, n] of picked.entries()) {
    // Two at once on the big notes
    if (n.weight < 4.5 || (tiles[i + 1]?.time ?? 1e9) - n.time < 0.4) continue;
    tiles.push({ ...tiles[i], lane: (where[i] + 1 + (i % 2)) % 3, midi: n.midi - 12, hold: 0 });
  }
  return tiles.sort((a, b) => a.time - b.time || a.lane - b.lane);
}

export function chart(song: Song, level: Level): Chart {
  const { tune, band, beats, length } = perform(song);
  const tiles = squares(tune, level);
  const taken = new Set(tiles.map((t) => t.time));
  // Notes too quick for this level play themselves.
  for (const n of tune) if (!n.extra && !taken.has(n.time)) band.push({ time: n.time, kind: 'lead', midi: n.midi, len: n.len, loud: 0.7 });
  return { tiles, band: band.sort((a, b) => a.time - b.time), beats, length };
}

export const starsFor = (share: number) => (share >= 0.92 ? 3 : share >= 0.75 ? 2 : share >= 0.45 ? 1 : 0);
