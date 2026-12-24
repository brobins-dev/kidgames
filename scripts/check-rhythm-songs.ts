// Checks the Rhythm Road songs: every bar adds up, the tune fits its chords, and the squares can be played.
//   node scripts/check-rhythm-songs.ts
import { chart, chord, LEVELS, perform, read } from '../src/games/rhythm-core.ts';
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
    const { tiles } = chart(song, level);
    let gap = 9;
    let run = 1;
    let longest = 1;
    const share = [0, 0, 0];
    tiles.forEach((t, i) => {
      share[t.lane]++;
      const before = tiles[i - 1];
      if (!before) return;
      if (before.time === t.time && before.lane === t.lane) fail(`${song.name} ${level.name} has two squares in one place`);
      if (before.time !== t.time) gap = Math.min(gap, t.time - before.time);
      run = before.lane === t.lane ? run + 1 : 1;
      longest = Math.max(longest, run);
      const same = tiles.slice(0, i).findLast((b) => b.lane === t.lane);
      if (same && same.hold && same.time + same.hold > t.time) fail(`${song.name} ${level.name} has a square on top of a long one`);
    });
    if (gap < level.gap - 0.01) fail(`${song.name} ${level.name} has squares ${gap.toFixed(3)}s apart`);
    if (longest > 5) fail(`${song.name} ${level.name} has ${longest} in a row in one lane`);
    if (Math.min(...share) < tiles.length * 0.15) fail(`${song.name} ${level.name} hardly uses one lane: ${share}`);
    return `${level.name} ${tiles.length} (${(tiles.length / length).toFixed(1)}/s, closest ${gap.toFixed(2)}s, lanes ${share})`;
  });
  console.log(`${song.name}: ${Math.round(length)}s, notes ${low}-${high}, ${fits}/${strong} strong notes in the chord. ${counts.join(' | ')}`);
}
console.log(bad ? `${bad} problems` : 'All the songs add up');
process.exit(bad ? 1 : 0);
