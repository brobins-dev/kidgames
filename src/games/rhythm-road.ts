import { chart, LEVELS, PERFECT, squares, starsFor, type Chart, type Tile } from './rhythm-core';
import { drawRoad, laneAt, LANES, padAt, place, type Place } from './rhythm-art';
import { listen } from './rhythm-listen';
import { shelf, type Own } from './rhythm-shelf';
import { songs, type Song } from './rhythm-songs';
import { Band } from './rhythm-sound';
import { $, circle, drawingLoop, el, hud, plural, popup, popupOpen, say, shape, soundIsOn, speaker, store } from './shared';

const LANE_KEYS: Record<string, number> = {
  ArrowLeft: 0, ArrowDown: 1, ArrowUp: 1, ArrowRight: 2, KeyA: 0, KeyS: 1, KeyD: 2, KeyJ: 0, KeyK: 1, KeyL: 2, Digit1: 0, Digit2: 1, Digit3: 2, Space: 1,
};
const HOW = 'Tap each square as it slides over its button. Hold the long ones.';
const MAX_MINUTES = 10;

type Track = { id: string; name: string; sky: [string, string]; song?: Song; own?: Own };
interface Best { stars: number; score: number }

export default function start(root: HTMLElement) {
  const best = store.get<Record<string, Best>>('rhythm:best', {});
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  let level = Math.min(2, Math.max(0, Math.floor(store.get('rhythm:level', 0)) || 0));
  let mine: Own[] = [];

  // ---- the song being played
  let track: Track | undefined;
  let chartNow: Chart = { tiles: [], band: [], beats: [], length: 0 };
  let going: 'no' | 'yes' | 'paused' = 'no';
  let began = 0; // the moment, on the page's clock, when the song's time was 0
  let next = 0; // the next sound to line up
  let first = 0; // the first square not yet dealt with
  let band: Band | undefined;
  let recording: AudioBuffer | undefined;
  let player: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
  let offset: number | undefined; // the sound clock when the song's time was 0
  let lag = 0; // how long sound takes to reach the ears
  let score = 0;
  let streak = 0;
  let longest = 0;
  let hits = 0;
  let count = '';
  const down = [new Set<string>(), new Set<string>(), new Set<string>()];
  const glow = [0, 0, 0];
  const sing = [0, 0, 0];
  let sparks: { x: number; y: number; vx: number; vy: number; age: number; fill: string }[] = [];
  let words: { text: string; lane: number; age: number; fill: string }[] = [];
  let where: Place = place(1, 1);

  // ---- the page
  const canvas = el('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A road with three lanes of squares coming towards you');
  const pauseButton = el('button', 'pause');
  pauseButton.setAttribute('aria-label', 'Pause');
  pauseButton.append(shape('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, shape('path', { d: 'M8 5v14M16 5v14' })));
  pauseButton.addEventListener('click', () => pause());
  const list = el('div', 'songs');
  const picker = el('input');
  picker.type = 'file';
  picker.accept = 'audio/*,.mp3,.m4a,.wav,.ogg,.flac';
  picker.hidden = true;
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (file) void bring(file);
  });
  root.append(canvas, pauseButton, list, picker);

  // ---- choosing a song
  const bestKey = (id: string) => `${id}:${level}`;
  function showSongs() {
    halt();
    going = 'no';
    track = undefined;
    root.classList.remove('playing');
    list.hidden = false;
    $('#howto').textContent = mouse.matches ? `${HOW} Or use the arrow keys: left, down and right.` : HOW;
    const total = Object.values(best).reduce((sum, b) => sum + b.stars, 0);
    hud(`★ ${total}`);
    const speeds = el('div', 'swap');
    speeds.setAttribute('role', 'group');
    speeds.setAttribute('aria-label', 'How hard?');
    LEVELS.forEach((l, i) => {
      const b = el('button', '', l.name);
      b.setAttribute('aria-pressed', String(i === level));
      b.addEventListener('click', () => {
        store.set('rhythm:level', (level = i));
        const top = list.scrollTop;
        showSongs();
        list.scrollTop = top;
        $<HTMLButtonElement>('[aria-pressed="true"]', list).focus();
      });
      speeds.append(b);
    });
    const card = (t: Track, about: string) => {
      const b = el('button', 'song');
      const got = best[bestKey(t.id)];
      b.style.setProperty('--to', t.sky[1]);
      b.append(el('strong', '', t.name), el('span', '', about), el('small', '', '★'.repeat(got?.stars ?? 0) + '☆'.repeat(3 - (got?.stars ?? 0))));
      b.setAttribute('aria-label', `${t.name}. ${about}. ${plural(got?.stars ?? 0, 'star')}`);
      b.addEventListener('click', () => void load(t));
      return b;
    };
    const group = (title: string, cards: HTMLElement[]) => {
      const box = el('div', 'shelf');
      box.append(...cards);
      return [el('h2', '', title), box];
    };
    const built = songs.map((s) => card({ id: s.id, name: s.name, sky: s.sky, song: s }, s.about));
    const add = el('button', 'song add');
    add.append(el('strong', '', '+ Play your own song'), el('span', '', 'Choose a music file you own, such as an MP3'));
    add.addEventListener('click', () => picker.click());
    const own = mine.map((o) => {
      const row = el('div', 'own');
      const bin = el('button', 'bin', '×');
      bin.setAttribute('aria-label', `Remove ${o.name}`);
      bin.addEventListener('click', () => popup(`Remove ${o.name}?`, ['It will be taken off this list. The file you chose it from isn’t touched.'], [
        { label: 'Keep it', run: () => {} },
        { label: 'Remove it', run: () => void drop(o) },
      ]));
      row.append(card({ id: o.id, name: o.name, sky: ['#3a1450', '#ff6f91'], own: o }, `${Math.floor(o.heard.length / 60)}:${String(Math.floor(o.heard.length % 60)).padStart(2, '0')}`), bin);
      return row;
    });
    list.replaceChildren(speeds, ...group('Tunes everyone knows', built.slice(0, 5)), ...group('New songs', built.slice(5)), ...group('Your own songs', [add, ...own]),
      el('p', '', 'Your own songs stay on this device. They are never sent anywhere.'));
  }

  async function drop(own: Own) {
    await shelf.remove(own.id);
    mine = mine.filter((o) => o !== own);
    showSongs();
  }

  const decode = async (file: Blob) => {
    const sound = speaker();
    if (!sound) throw new Error('no sound');
    return sound.decodeAudioData(await file.arrayBuffer());
  };
  const trouble = (title: string, text: string) => popup(title, [text], [{ label: 'OK', run: showSongs }]);

  /** Turn a music file into a song to play. */
  async function bring(file: File) {
    const name = file.name.replace(/\.[^.]+$/, '').replace(/[_\s]+/g, ' ').trim().slice(0, 60) || 'My song';
    const progress = el('progress');
    progress.max = 1;
    progress.setAttribute('aria-label', 'Listening');
    let stopped = false;
    popup('Listening to your song…', [name, progress], [{ label: 'Stop', run: () => (stopped = true) }]);
    try {
      const music = await decode(file);
      if (stopped) return;
      if (music.duration > MAX_MINUTES * 60) return trouble('That one is too long', `Songs can be up to ${MAX_MINUTES} minutes.`);
      // One channel at half the detail is plenty for finding the beat.
      const left = music.getChannelData(0);
      const right = music.getChannelData(music.numberOfChannels > 1 ? 1 : 0);
      const mono = Float32Array.from({ length: left.length >> 1 }, (_, i) => (left[2 * i] + left[2 * i + 1] + right[2 * i] + right[2 * i + 1]) / 4);
      const heard = await listen(mono, music.sampleRate / 2, (done) => (progress.value = done));
      if (stopped) return;
      if (heard.notes.length < 16) return trouble('No beat to be found', 'This one is too short or too quiet to play along to. Try another song.');
      const own: Own = { id: `own-${Date.now()}`, name, file, heard };
      const kept = await shelf.add(own);
      mine.push(own);
      showSongs();
      popup(name, [kept ? 'It’s ready, and it’s saved in your list on this device.' : 'It’s ready. There wasn’t room to save it, so you’ll need to choose it again next time.'], [
        { label: 'Play it', run: () => void load({ id: own.id, name, sky: ['#3a1450', '#ff6f91'], own }, music) },
        { label: 'Back to the songs', run: () => {} },
      ]);
    } catch {
      if (!stopped) trouble('That file didn’t work', 'Try an MP3 file you own. Songs from streaming apps are locked and can’t be used.');
    }
  }

  async function load(t: Track, music?: AudioBuffer) {
    speaker(); // must happen during the tap
    track = t;
    recording = music;
    if (t.own && !music) {
      try {
        recording = await decode(t.own.file);
      } catch {
        return trouble('That song won’t open', 'The saved copy can’t be read any more. Remove it and choose the file again.');
      }
      if (track !== t) return;
    }
    begin();
  }

  // ---- playing
  const beatLength = () => (track?.song ? 60 / track.song.bpm : 0.5);
  function begin() {
    const t = track!;
    const rules = LEVELS[level];
    chartNow = t.song ? chart(t.song, rules) : { tiles: squares(t.own!.heard.notes, rules), band: [], beats: t.own!.heard.beats, length: t.own!.heard.length };
    score = streak = longest = hits = first = 0;
    sparks = [];
    words = [];
    list.hidden = true;
    root.classList.add('playing');
    canvas.setAttribute('aria-label', `${t.name}. A road with three lanes of squares coming towards you`);
    say(`${t.name}. Get ready`);
    run(-Math.max(beatLength() * 4, rules.ahead) - 0.3);
  }
  /** Start, or carry on, from a moment in the song. */
  function run(from: number) {
    halt();
    going = 'yes';
    offset = undefined;
    began = performance.now() - from * 1000;
    next = chartNow.band.findIndex((s) => s.time >= from);
    if (next < 0) next = chartNow.band.length;
    const sound = speaker();
    if (sound) band = new Band(sound, beatLength());
    showScore();
    // The keys go to the game, not to whichever button was pressed last.
    (document.activeElement as HTMLElement | null)?.blur();
  }
  function halt() {
    band?.stop();
    band = undefined;
    if (player) player.source.stop(player.source.context.currentTime + 0.1);
    player = undefined;
    down.forEach((d) => d.clear());
  }
  const songTime = () => (performance.now() - began) / 1000;

  /** Keep the page's clock and the sound clock together, and line up the next few sounds. */
  function keepTime() {
    const sound = speaker2();
    if (!sound || !band) return;
    const now = songTime();
    if (offset === undefined) {
      offset = sound.currentTime - now;
      if (recording && track?.own) {
        const source = sound.createBufferSource();
        source.buffer = recording;
        const gain = sound.createGain();
        gain.gain.value = 0.9;
        source.connect(gain).connect(band.plain);
        const soon = Math.max(now + 0.05, 0);
        source.start(offset + soon, soon);
        player = { source, gain };
      }
    }
    const off = sound.currentTime - offset - now;
    if (Math.abs(off) > 0.25) began -= off * 1000;
    else began -= off * 1000 * 0.08;
    const late = Math.min(0.3, sound.outputLatency || sound.baseLatency || 0);
    lag += (late - lag) * 0.05;
    band.volume(soundIsOn());
    for (; next < chartNow.band.length && chartNow.band[next].time < now + 0.2; next++) {
      const s = chartNow.band[next];
      if (s.time > now - 0.05) band.play(s, Math.max(sound.currentTime, offset + s.time), track!.song!.voice);
    }
  }
  const speaker2 = () => {
    const sound = speaker();
    return sound?.state === 'running' ? sound : undefined;
  };
  /** The moment being heard right now, which is what the squares should match. */
  const heardTime = () => songTime() - lag;

  const power = () => Math.min(3, Math.floor(streak / 10));
  const showScore = () => hud(`Score ${Math.round(score)}`, `Streak ${streak}`);
  function breakStreak() {
    streak = 0;
    showScore();
  }

  function press(lane: number, finger: string) {
    if (going !== 'yes' || popupOpen()) return;
    down[lane].add(finger);
    const rules = LEVELS[level];
    const now = heardTime();
    const tile = chartNow.tiles.find((t, i) => i >= first && t.state === 'coming' && t.lane === lane && Math.abs(t.time - now) <= rules.late);
    if (!tile) {
      const soon = chartNow.tiles.find((t, i) => i >= first && t.state === 'coming' && t.lane === lane && t.time > now);
      if (soon && soon.time - now < rules.late + 0.35) words.push({ text: 'Too soon', lane, age: 0, fill: '#fff' });
      if (level && now > 0) breakStreak();
      return;
    }
    tile.state = 'hit';
    hits++;
    streak++;
    longest = Math.max(longest, streak);
    const perfect = Math.abs(tile.time - now) <= PERFECT;
    score += (perfect ? 100 : 60) * (1 + power());
    glow[lane] = sing[lane] = 1;
    words = words.filter((w) => w.lane !== lane);
    words.push({ text: perfect ? 'Perfect!' : 'Good!', lane, age: 0, fill: perfect ? '#ffe37a' : '#fff' });
    if (streak % 25 === 0) say(`${streak} in a row`);
    const sound = speaker2();
    if (sound && band && offset !== undefined && track?.song) band.lead(track.song.voice, tile.midi, Math.max(sound.currentTime, offset + tile.time), tile.len);
    player?.gain.gain.setTargetAtTime(0.9, sound?.currentTime ?? 0, 0.03);
    if (!calm.matches) {
      const { x, y, r } = padAt(where, lane);
      for (let k = 0; k < (perfect ? 14 : 8); k++) {
        const a = Math.PI * (1 + Math.random());
        const fast = 120 + Math.random() * 260;
        sparks.push({ x: x + (Math.random() - 0.5) * r, y, vx: Math.cos(a) * fast, vy: Math.sin(a) * fast, age: 0, fill: k % 3 ? LANES[lane].light : '#fff' });
      }
    }
    showScore();
  }
  const lift = (finger: string) => down.forEach((d) => d.delete(finger));

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    const box = canvas.getBoundingClientRect();
    press(laneAt(where, e.clientX - box.x, e.clientY - box.y), `finger ${e.pointerId}`);
  });
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => lift(`finger ${(e as PointerEvent).pointerId}`));
  addEventListener('keydown', (e) => {
    if (going !== 'yes' || popupOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault(); // or the same press would close the pop-up again
      return pause();
    }
    const lane = LANE_KEYS[e.code];
    if (lane === undefined || (e.code === 'Space' && (e.target as Element).closest?.('button, a'))) return;
    e.preventDefault();
    if (!e.repeat) press(lane, e.code);
  });
  addEventListener('keyup', (e) => lift(e.code));
  addEventListener('blur', () => down.forEach((d) => d.clear()));

  function pause() {
    if (going !== 'yes') return;
    going = 'paused';
    const at = songTime();
    halt();
    popup('Paused', [track!.name], [
      // Go back a little, so there is time to get ready.
      { label: 'Keep going', run: () => run(Math.max(at - 2, -LEVELS[level].ahead - 0.3)) },
      { label: 'Start again', run: begin },
      { label: 'Pick another song', run: showSongs },
    ]);
  }
  document.addEventListener('visibilitychange', () => document.hidden && pause());

  function finish() {
    going = 'no';
    const all = chartNow.tiles.length;
    const stars = starsFor(hits / all);
    const t = track!;
    const key = bestKey(t.id);
    const before = best[key];
    const points = Math.round(score);
    const record = !!before && points > before.score;
    best[key] = { stars: Math.max(stars, before?.stars ?? 0), score: Math.max(points, before?.score ?? 0) };
    store.set('rhythm:best', best);
    const row = el('p', 'stars', '★'.repeat(stars) + '☆'.repeat(3 - stars));
    row.setAttribute('aria-label', `${stars} of 3 stars`);
    const at = songs.findIndex((s) => s.id === t.id);
    const following = at >= 0 ? songs[(at + 1) % songs.length] : undefined;
    popup(['Good try!', 'Nice playing!', 'Great playing!', 'Superstar!'][stars], [
      row,
      `You hit ${hits} of ${plural(all, 'square')}. Your longest streak was ${longest}.`,
      `Score ${points}. ${record ? 'That’s your best yet!' : `Your best is ${best[key].score}.`}`,
    ], [
      { label: 'Play it again', run: begin },
      ...(following ? [{ label: `Next: ${following.name}`, run: () => void load({ id: following.id, name: following.name, sky: following.sky, song: following }) }] : []),
      { label: 'Pick a song', run: showSongs },
    ]);
  }

  // ---- every frame
  drawingLoop(canvas, (c, w, h, dt) => {
    if (!track) return;
    where = place(w, h);
    if (going === 'yes') keepTime();
    const now = heardTime();
    const rules = LEVELS[level];
    if (going === 'yes') {
      for (let i = first; i < chartNow.tiles.length; i++) {
        const t: Tile = chartNow.tiles[i];
        if (t.time > now + rules.late) break;
        if (t.state === 'coming' && now > t.time + rules.late) {
          t.state = 'missed';
          breakStreak();
          words = words.filter((x) => x.lane !== t.lane);
          words.push({ text: 'Missed', lane: t.lane, age: 0, fill: '#cfc8e6' });
          const sound = speaker2();
          if (sound) player?.gain.gain.setTargetAtTime(0.4, sound.currentTime, 0.05); // the song dips until the next hit
        }
        if (t.state === 'hit' && t.hold && down[t.lane].size && now > t.time && now < t.time + t.hold) {
          score += dt * 120 * (1 + power());
          glow[t.lane] = sing[t.lane] = 1;
          showScore();
        }
      }
      while (first < chartNow.tiles.length && chartNow.tiles[first].state !== 'coming' && now > chartNow.tiles[first].time + chartNow.tiles[first].hold + rules.ahead) first++;
      if (now >= chartNow.length) finish();
    }
    const at = chartNow.beats.findLastIndex((b) => b <= now);
    const from = at < 0 ? chartNow.beats[0] - Math.ceil((chartNow.beats[0] - now) / beatLength()) * beatLength() : chartNow.beats[at];
    const to = at < 0 ? from + beatLength() : (chartNow.beats[at + 1] ?? from + beatLength());
    const ticks = track.song && now < 0 && now > -4 * beatLength() ? Math.ceil(-now / beatLength()) : 0;
    count = ticks ? ['', '1', '2', '3', 'Ready?'][ticks] : '';
    if (going !== 'paused') for (const set of [glow, sing]) set.forEach((g, i) => (set[i] = Math.max(0, g - dt * (set === glow ? 4 : 3))));
    drawRoad(c, where, {
      time: now, ahead: rules.ahead, tiles: chartNow.tiles, beats: chartNow.beats, down: down.map((d) => d.size > 0), glow, sing,
      beat: Math.min(1, Math.max(0, (now - from) / (to - from || 1))), power: power(), calm: calm.matches, keys: mouse.matches, sky: track.sky,
    });

    sparks = sparks.filter((s) => (s.age += dt) < 0.6);
    for (const s of sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 700 * dt;
      circle(c, s.x, s.y, 5 * (1 - s.age / 0.6), s.fill);
    }
    c.textAlign = 'center';
    c.lineJoin = 'round';
    const write = (text: string, x: number, y: number, size: number, fill: string) => {
      c.font = `800 ${size}px Grandstander, sans-serif`;
      c.lineWidth = size * 0.22;
      c.strokeStyle = '#1b1030';
      c.strokeText(text, x, y);
      c.fillStyle = fill;
      c.fillText(text, x, y);
    };
    words = words.filter((x) => (x.age += dt) < 0.45);
    for (const x of words) {
      const { x: at, y, r } = padAt(where, x.lane);
      c.globalAlpha = Math.min(1, (0.45 - x.age) * 6);
      write(x.text, at, y - r * 1.05 - (calm.matches ? 0 : x.age * 40), Math.min(24, r * 0.4), x.fill);
    }
    c.globalAlpha = 1;
    if (count) write(count, w / 2, where.top + (where.hit - where.top) * 0.45, Math.min(90, h * 0.15), '#fff');
    // How far through the song we are
    c.fillStyle = 'rgba(0,0,0,.35)';
    c.fillRect(0, 0, w, 6);
    c.fillStyle = '#ffc83d';
    c.fillRect(0, 0, w * Math.min(1, Math.max(0, now / chartNow.length)), 6);
  });

  showSongs();
  void shelf.all().then((kept) => {
    mine = kept;
    if (kept.length && going === 'no' && !track && !popupOpen()) showSongs();
  });
}
