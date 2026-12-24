// Checks the Rhythm Road songs: the music adds up, the tune fits its chords, and the bars can be played.
//   node scripts/check-rhythm-songs.ts
import { chart, chord, fullLives, judge, LEVELS, perform, read, type Tile } from '../src/games/rhythm-core.ts';
import { songs } from '../src/games/rhythm-songs.ts';

let bad = 0;
const fail = (text: string) => {
  bad++;
  console.log('PROBLEM', text);
};
for (const song of songs) {
  let strong = 0;
  let fits = 0;
  for (const [name, part] of Object.entries(song.parts)) {
    const { notes, bars } = read(part.tune);
    const chords = part.chords.split('|');
    bars.forEach((n, i) => n !== 8 && fail(`${song.name} ${name} bar ${i + 1} adds up to ${n}`));
    if (chords.length !== bars.length) fail(`${song.name} ${name} has ${bars.length} bars and ${chords.length} chords`);
    for (const n of notes) {
      const on = n.at % 8;
      if (on !== 0 && on !== 4) continue;
      const pair = chords[Math.floor(n.at / 8)].split(',');
      const tones = chord(pair[on >= 4 ? pair.length - 1 : 0]).map((m) => m % 12);
      strong++;
      if (tones.includes(n.midi % 12)) fits++;
      else console.log(`  ${song.name} ${name} bar ${Math.floor(n.at / 8) + 1} beat ${on / 2 + 1}: the note is outside the chord ${pair}`);
    }
  }
  const { tune, length } = perform(song);
  const low = Math.min(...tune.map((n) => n.midi));
  const high = Math.max(...tune.map((n) => n.midi));
  if (low < 52 || high > 86) fail(`${song.name} goes from ${low} to ${high}`);
  const counts = LEVELS.map((level) => {
    const { tiles, length } = chart(song, level);
    let gap = 9;
    let run = 1;
    let longest = 1;
    const share: number[] = Array(level.lanes).fill(0);
    tiles.forEach((t, i) => {
      share[t.lane]++;
      const before = tiles[i - 1];
      if (!before) return;
      if (before.time === t.time && before.lane === t.lane) fail(`${song.name} ${level.name} has two bars in one place`);
      if (before.time !== t.time) gap = Math.min(gap, t.time - before.time);
      run = before.lane === t.lane ? run + 1 : 1;
      longest = Math.max(longest, run);
    });
    // Nothing may sit beside a long bar, except another long bar that matches it exactly.
    for (const long of tiles) if (long.hold) for (const t of tiles) {
      if (t === long || (t.time === long.time && t.hold === long.hold && t.lane !== long.lane)) continue;
      if (t.time + t.hold > long.time - level.clear + 0.01 && t.time < long.time + long.hold + level.clear - 0.01) fail(`${song.name} ${level.name} has something beside the long bar at ${long.time.toFixed(2)}s`);
    }
    const holds = tiles.filter((t) => t.hold);
    const slides = holds.filter((t) => t.turn);
    for (const t of slides) {
      if (Math.abs(t.to - t.lane) !== 1) fail(`${song.name} ${level.name} has a slide from lane ${t.lane} to ${t.to}`);
      if (t.turn < 0.35 || t.turn > t.hold - 0.35) fail(`${song.name} ${level.name} has a slide that bends too close to its end`);
      if (tiles.some((o) => o !== t && o.time === t.time)) fail(`${song.name} ${level.name} has something beside a slide`);
    }
    if (slides.length < 2) fail(`${song.name} ${level.name} has only ${slides.length} slides`);
    const pairs = holds.filter((t) => tiles.some((o) => o !== t && o.time === t.time)).length / 2;
    if (holds.length < tiles.length * 0.2) fail(`${song.name} ${level.name} has only ${holds.length} long bars of ${tiles.length}`);
    if (gap < level.gap - 0.01) fail(`${song.name} ${level.name} has bars ${gap.toFixed(3)}s apart`);
    if (longest > 5) fail(`${song.name} ${level.name} has ${longest} in a row in one lane`);
    if (Math.min(...share) < (tiles.length / level.lanes) * 0.45) fail(`${song.name} ${level.name} hardly uses one lane: ${share}`);
    return `${level.name} ${tiles.length} (${(tiles.length / length).toFixed(1)}/s, ${holds.length} long, ${pairs} pairs, ${slides.length} slides, lanes ${share})`;
  });
  console.log(`${song.name}: ${Math.round(length)}s, notes ${low}-${high}, ${fits}/${strong} strong notes in the chord. ${counts.join(' | ')}`);
}
// Lives: x is a miss, o is a hit, and the number is how many stars should be left.
const o10 = 'o'.repeat(10);
for (const [play, left] of [['x', 5], ['xx', 4], ['xox', 5], ['xoxoxoxoxo', 5], ['xxx', 4], ['xxxx', 3], [`xx${o10.slice(1)}`, 4], [`xx${o10}`, 5], [`xxxx${o10}`, 4], [`xxxx${o10}${o10}`, 5],
  [`xxoooooxooooo`, 4], [`xxoooooxooooooooo`, 4], [`xxoooooxoooooooooo`, 5], [`${o10}${o10}xx`, 4], [`${o10}xx${o10}xx`, 4], ['x'.repeat(10), 0]] as const) {
  const lives = fullLives();
  const tiles = [...play].map((k) => ({ state: k === 'x' ? 'missed' : 'hit' }) as Tile);
  while (judge(lives, [...tiles, { state: 'coming' } as Tile]) !== undefined);
  if (lives.stars !== left) fail(`${play} leaves ${lives.stars} stars, not ${left}`);
}
console.log(bad ? `${bad} problems` : 'All the songs add up');
process.exit(bad ? 1 : 0);
