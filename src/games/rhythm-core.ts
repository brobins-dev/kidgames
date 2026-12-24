// The rules of Rhythm Road, with no drawing or sound: turning a song into bars to tap and a backing band.
import type { Beat, Song } from './rhythm-songs';

/** `lanes`: how many. `tempo`: how much faster than usual the song is played. `gap`: the least time between bars.
 * `ahead`: how long a bar takes to come down to where its note is due (see `place`).
 * `clear`: nothing else comes this close to a long bar, before or after, in any lane.
 * `rest`: how many short bars come between long ones. `pairs`: every how many long bars there are two together.
 * `slides`: every how many of the other long bars bend into the next lane. */
export const LEVELS = [
  { name: 'Easy', lanes: 3, tempo: 1.06, gap: 0.42, ahead: 1.65, clear: 0.4, rest: 2, pairs: 0, slides: 3, doubles: false },
  { name: 'Medium', lanes: 3, tempo: 1.14, gap: 0.24, ahead: 1.2, clear: 0.27, rest: 3, pairs: 4, slides: 2, doubles: false },
  { name: 'Hard', lanes: 4, tempo: 1.3, gap: 0.14, ahead: 0.8, clear: 0.22, rest: 5, pairs: 3, slides: 1, doubles: true },
] as const;
export type Level = (typeof LEVELS)[number];
/** How long the bend of a slide lasts, and how early or late a finger may follow it. */
export const BEND = 0.6;
export const SLACK = 0.34;
/** Whether a finger in this lane is on the bar at this moment of the song. */
export const onBar = (t: Tile, lane: number, time: number) =>
  !t.turn ? lane === t.lane : (lane === t.lane && time < t.time + t.turn + SLACK) || (lane === t.to && time > t.time + t.turn - SLACK);

export type Kind = 'kick' | 'snare' | 'hat' | 'crash' | 'click' | 'bass' | 'chord' | 'pick' | 'lead';
export interface Sound { time: number; kind: Kind; midi: number; len: number; loud: number }
export interface Tile {
  time: number; lane: number; midi: number; len: number;
  /** How long to keep holding, or 0 for a quick tap. */
  hold: number;
  /** For a slide: how long after the start it bends, and the lane it bends into. Otherwise 0 and the same lane. */
  turn: number; to: number;
  /** Notes of the tune that sound only while the bar is held. */
  inside: Note[];
  state: 'coming' | 'hit' | 'missed';
  /** The moment it was caught. */
  at?: number;
  /** Which finger or key is holding it, when that finger will have reached its end, and whether it has. */
  by?: string; until?: number; done?: boolean;
  /** How far along the lane it was last held. */
  grip?: number;
  /** For a slide: whether the finger has followed the bend, and whether it is in the wrong lane just now. */
  slid?: boolean; off?: boolean;
}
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
export function perform(song: Song, tempo = 1) {
  const tune: Note[] = [];
  const band: Sound[] = [];
  const beats: number[] = [];
  const groove = GROOVES[song.beat];
  // In swing, the notes between the beats come a little late.
  const swing = (u: number) => (song.beat === 'swing' && u % 2 === 1 ? u + 1 / 3 : u);
  let start = 0;
  let eighth = 30 / song.bpm / tempo;
  let shift = song.up;
  for (let k = 4; k; k--) band.push({ time: -k * eighth * 2, kind: 'click', midi: 0, len: 0.1, loud: k === 4 ? 1 : 0.7 });
  for (const { part, up = 0, power, bpm = song.bpm } of song.order) {
    eighth = 30 / bpm / tempo;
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
export function lanes(notes: { midi: number }[], count: number) {
  const out: number[] = [];
  const used: number[] = Array(count).fill(0);
  /** The least used lane that isn't this one. */
  const other = (lane: number) => used.reduce((least, n, k) => (k !== lane && (least === lane || n < used[least]) ? k : least), lane ? 0 : 1);
  let run = 0;
  notes.forEach((n, i) => {
    const was = out[i - 1] ?? 1;
    const step = i ? n.midi - notes[i - 1].midi : 0;
    let lane = was + Math.sign(step) * (Math.abs(step) >= 7 ? 2 : 1);
    if (lane < 0 || lane >= count) {
      const edge = step > 0 ? count - 1 : 0;
      lane = was === edge ? other(was) : edge; // off the edge: carry on from another lane
    }
    if (lane === was && run >= 4) lane = other(was);
    run = lane === was ? run + 1 : 1;
    used[lane]++;
    out.push(lane);
  });
  return out;
}

export function squares(notes: Note[], level: Level): Tile[] {
  const picked = thin(notes.filter((n) => level.doubles || !n.extra), level.gap);
  const kept: { note: Note; hold: number }[] = [];
  let since = 0; // short bars since the last long one
  let longs = 0;
  for (let i = 0; i < picked.length; ) {
    const note = picked[i];
    const until = (k: number) => (k < picked.length ? picked[k].time - note.time : Math.max(note.len, 1.2));
    let end = i + 1;
    let hold = 0;
    if (since >= level.rest) {
      // Time for a long one: it takes the place of the next few short ones.
      const want = [1.2, 1.7, 1][longs % 3];
      while (end < picked.length && until(end) < want) end++;
      hold = Math.min(until(end) - level.clear, 2.4);
    } else if (note.len >= 0.7) hold = Math.min(note.len, until(end) - level.clear); // the tune has a long note here anyway
    if (hold < 0.5) {
      kept.push({ note, hold: 0 });
      since++;
      i++;
      continue;
    }
    while (kept.length && !kept.at(-1)!.hold && note.time - kept.at(-1)!.note.time < level.clear) kept.pop();
    kept.push({ note, hold });
    since = 0;
    longs++;
    i = end;
  }
  const where = lanes(kept.map((k) => k.note), level.lanes);
  const tiles = kept.map(({ note, hold }, i): Tile => ({ time: note.time, lane: where[i], midi: note.midi, len: note.len, hold, turn: 0, to: where[i], inside: [], state: 'coming' }));
  let long = 0;
  let single = 0;
  let short = 0;
  tiles.slice().forEach((t, i) => {
    // Two at once are always the same: both quick, or both held for just as long.
    const alone = Math.min(t.time - (tiles[i - 1]?.time ?? -9), (kept[i + 1]?.note.time ?? 1e9) - t.time) >= 0.4;
    const pair = t.hold ? level.pairs > 0 && ++long % level.pairs === 0 : level.doubles && alone && kept[i].note.weight >= 4 && ++short % 3 === 0;
    if (t.hold >= 1 && !pair && ++single % level.slides === 0) {
      // Bend where the tune moves, as near the middle as possible.
      const middle = t.time + t.hold / 2;
      const inside = notes.filter((n) => !n.extra && n.time > t.time + 0.4 && n.time < t.time + t.hold - 0.4);
      const move = inside.sort((a, b) => Math.abs(a.time - middle) - Math.abs(b.time - middle))[0];
      t.turn = (move?.time ?? middle) - t.time;
      t.to = t.lane === 0 ? 1 : t.lane === level.lanes - 1 ? t.lane - 1 : t.lane + ((move?.midi ?? 0) >= t.midi ? 1 : -1);
    }
    if (pair) tiles.push({ ...t, lane: (t.lane + 1 + (i % (level.lanes - 1))) % level.lanes, midi: t.midi - 12, inside: [] });
  });
  return tiles.sort((a, b) => a.time - b.time || a.lane - b.lane);
}

export function chart(song: Song, level: Level): Chart {
  const { tune, band, beats, length } = perform(song, level.tempo);
  const tiles = squares(tune, level);
  for (const n of tune) {
    if (n.extra || tiles.some((t) => t.time === n.time)) continue;
    const holder = tiles.find((t) => t.hold && n.time > t.time && n.time < t.time + t.hold);
    if (holder) holder.inside.push(n);
    else band.push({ time: n.time, kind: 'lead', midi: n.midi, len: n.len, loud: 0.7 }); // too quick for this level, so it plays itself
  }
  return { tiles, band: band.sort((a, b) => a.time - b.time), beats, length };
}

/** Lives: five stars a song. Two misses in a row lose one, and ten hits in a row win one back. */
export const LIVES = { most: 5, misses: 2, hits: 10 };
export interface Lives { stars: number; missed: number; run: number; judged: number }
export const fullLives = (): Lives => ({ stars: LIVES.most, missed: 0, run: 0, judged: 0 });
/** Looks at the next bar, in the order of the song, once it has been hit or missed. Says how many stars that changed. */
export function judge(l: Lives, tiles: Tile[]): -1 | 0 | 1 | undefined {
  const t = tiles[l.judged];
  if (!t || t.state === 'coming') return undefined;
  l.judged++;
  if (t.state === 'missed') {
    l.run = 0;
    if (++l.missed < LIVES.misses) return 0;
    l.missed = 0;
    l.stars--;
    return -1;
  }
  l.missed = 0;
  if (l.stars === LIVES.most || ++l.run < LIVES.hits) return 0;
  l.run = 0;
  l.stars++;
  return 1;
}

export const starsFor = (share: number) => (share >= 0.92 ? 3 : share >= 0.75 ? 2 : share >= 0.45 ? 1 : 0);
