import { chart, fullLives, judge, LEVELS, onBar, SLACK, squares, starsFor, type Chart, type Tile } from './rhythm-core';
import { drawLives, drawRoad, LANES, lifeAt, place, spot, under, yOf, type Place } from './rhythm-art';
import { listen } from './rhythm-listen';
import { shelf, type Own } from './rhythm-shelf';
import { songs, type Song } from './rhythm-songs';
import { Band } from './rhythm-sound';
import { $, circle, drawingLoop, el, hud, plural, popup, popupOpen, say, shape, soundIsOn, speaker, store } from './shared';

/** The keys for each lane, when there are three lanes and when there are four. */
const KEYS: Record<number, Record<string, number>> = {
  3: { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 1, ArrowRight: 2, KeyA: 0, KeyS: 1, KeyD: 2, KeyJ: 0, KeyK: 1, KeyL: 2, Digit1: 0, Digit2: 1, Digit3: 2, Space: 1 },
  4: { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3, KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3, Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 },
};
const HOW = 'Tap the bars before they get away. Hold the long ones. Slide where they bend.';
const MAX_MINUTES = 10;

type Track = { id: string; name: string; sky: [string, string]; song?: Song; own?: Own };
interface Best { stars: number; score: number } // `stars` is the rating out of three, shown as music notes. The stars in the game are lives.

/** A song's rating: up to three music notes. */
function rating(tag: 'small' | 'p', got: number) {
  const row = el(tag, 'notes', '♪'.repeat(got));
  row.append(el('i', '', '♪'.repeat(3 - got)));
  return row;
}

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
  let band: Band | undefined;
  let recording: AudioBuffer | undefined;
  let player: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
  let offset: number | undefined; // the sound clock when the song's time was 0
  let lag = 0; // how long sound takes to reach the ears
  /** Where each finger or key is: its lane, and how far along it. */
  const fingers = new Map<string, { lane: number; z: number }>();
  let score = 0;
  let streak = 0;
  let longest = 0;
  let hits = 0;
  let lives = fullLives();
  let lifeChange = 0; // fades from -1 after losing a star, or from 1 after winning one back
  let count = '';
  const glow = [0, 0, 0, 0];
  const sing = [0, 0, 0, 0];
  let sparks: { x: number; y: number; vx: number; vy: number; age: number; fill: string }[] = [];
  let words: { text: string; lane: number; z: number; age: number; fill: string }[] = [];
  let where: Place = place(1, 1, LEVELS[level]);

  // ---- the page
  const canvas = el('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A road with three lanes of bars coming towards you');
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
    $('#howto').textContent = mouse.matches ? `${HOW} The arrow keys work too.` : HOW;
    const total = Object.values(best).reduce((sum, b) => sum + b.stars, 0);
    hud(`♪ ${total}`);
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
      b.append(el('strong', '', t.name), el('span', '', about), rating('small', got?.stars ?? 0));
      b.setAttribute('aria-label', `${t.name}. ${about}. ${got?.stars ?? 0} of 3 music notes`);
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
    speeds.after(el('p', '', 'You get five stars for each song. Miss two bars in a row and you lose one. Hit ten in a row to win one back.'));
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
  const beatLength = () => (track?.song ? 60 / track.song.bpm / LEVELS[level].tempo : 0.5);
  function begin() {
    const t = track!;
    const rules = LEVELS[level];
    chartNow = t.song ? chart(t.song, rules) : { tiles: squares(t.own!.heard.notes, rules), band: [], beats: t.own!.heard.beats, length: t.own!.heard.length };
    score = streak = longest = hits = lifeChange = 0;
    lives = fullLives();
    sparks = [];
    words = [];
    list.hidden = true;
    root.classList.add('playing');
    canvas.setAttribute('aria-label', `${t.name}. ${rules.lanes} lanes of bars coming down the screen`);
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
    letGo();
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
    // The notes inside a long bar only sound while it's held.
    for (const t of chartNow.tiles) while (t.inside.length && t.inside[0].time < now + 0.1) {
      const n = t.inside.shift()!;
      if (t.state === 'hit' && ((t.by && !t.off) || t.done) && n.time > now - 0.05) band.lead(track!.song!.voice, n.midi, Math.max(sound.currentTime, offset + n.time), n.len);
    }
  }
  const speaker2 = () => {
    const sound = speaker();
    return sound?.state === 'running' ? sound : undefined;
  };
  /** The moment being heard right now, which is what the bars should match. */
  const heardTime = () => songTime() - lag;

  const power = () => Math.min(3, Math.floor(streak / 10));
  const showScore = () => hud(`Score ${Math.round(score)}`, `Streak ${streak}`);
  function breakStreak() {
    streak = 0;
    showScore();
  }

  /** How long after its note was due a bar has slid right off the bottom of the screen. */
  const over = () => (-where.end + where.tall / 2 / (where.due - where.top)) * LEVELS[level].ahead;
  const cheer = (text: string, lane: number, z: number, fill = '#fff') => {
    if (words.some((w) => w.text === text && w.text === 'Great hold!' && w.age < 0.1)) return; // once is enough for a pair
    words = words.filter((w) => w.lane !== lane);
    words.push({ text, lane, z, age: 0, fill });
  };
  function burst(lane: number, z: number, many: number) {
    if (calm.matches) return;
    const { x, y, r } = spot(where, lane, z);
    for (let k = 0; k < many; k++) {
      const a = Math.PI * (1 + Math.random());
      const fast = 120 + Math.random() * 260;
      sparks.push({ x: x + (Math.random() - 0.5) * r, y, vx: Math.cos(a) * fast, vy: Math.sin(a) * fast, age: 0, fill: k % 3 ? LANES[lane].light : '#fff' });
    }
  }

  /** The bar a finger means: the one it's touching, or only just missed. For a key, which has no `y`, it's the lowest one in the lane. */
  function meant(lane: number, now: number, z: number, y?: number) {
    const { ahead } = LEVELS[level];
    const free = chartNow.tiles.filter((t) => {
      if (t.by || t.done || t.time - now > ahead || now > t.time + t.hold + over()) return false;
      if (t.state === 'coming') return t.lane === lane;
      // A long one that was let go can be picked up again.
      return t.state === 'hit' && t.hold > 0 && onBar(t, lane, now + (y === undefined ? t.grip! : z) * ahead) && now < t.time + t.hold - (y === undefined ? t.grip! * ahead : -over());
    });
    if (y === undefined) return free[0];
    const half = where.tall / 2;
    let pick: Tile | undefined;
    let least = Math.max(36, ((where.due - where.top) / ahead) * 0.14); // a bar moves on a little while a finger comes down
    for (const t of free) {
      const far = Math.max(0, yOf(where, (t.time + t.hold - now) / ahead) - half - y, y - yOf(where, (t.time - now) / ahead) - half);
      if (far < least || (!far && !pick)) [pick, least] = [t, far];
    }
    return pick;
  }

  function press(lane: number, finger: string, z = 0, y?: number) {
    if (going !== 'yes' || popupOpen()) return;
    const now = heardTime();
    const { ahead } = LEVELS[level];
    const put = (at: number) => fingers.set(finger, { lane, z: (z = at) });
    put(z);
    // Following a slide with another finger, or the next key along
    const slide = chartNow.tiles.find((t) => t.by && t.turn && lane === t.to && Math.abs(now + (y === undefined ? t.grip! : z) * ahead - t.time - t.turn) < SLACK + 0.2);
    if (slide) {
      if (y === undefined) put(slide.grip!);
      slide.by = finger;
      slide.until = Math.max(slide.time + slide.hold - z * ahead, now + 0.1);
      return;
    }
    const tile = meant(lane, now, z, y);
    if (!tile) {
      if (level === 2 && now > 0) breakStreak(); // no tapping everywhere at once on Hard
      return;
    }
    const at = Math.min(1, Math.max(where.end, (tile.time - now) / ahead));
    if (y === undefined) put(tile.grip ?? at); // a key holds from wherever the bar is
    if (tile.hold) {
      // Hold until the end of the bar reaches the finger, wherever on the screen that is.
      tile.by = finger;
      tile.grip = z;
      tile.until = Math.max(tile.time + tile.hold - z * ahead, now + 0.1);
    }
    if (tile.state === 'hit') return; // picking a long one up again
    tile.state = 'hit';
    tile.at = now;
    hits++;
    streak++;
    longest = Math.max(longest, streak);
    score += 100 * (1 + power());
    glow[lane] = sing[lane] = 1;
    if (streak % 10 === 0) cheer(`${streak} in a row!`, lane, at, '#ffe37a');
    burst(lane, at, 10);
    if (streak % 25 === 0) say(`${streak} in a row`);
    const sound = speaker2();
    // Tapped early, the note waits until it's due, so the tune always stays in time. The pop comes straight away.
    if (sound) band?.pop();
    if (sound && band && offset !== undefined && track?.song) band.lead(track.song.voice, tile.midi, Math.max(sound.currentTime, offset + tile.time), tile.len);
    player?.gain.gain.setTargetAtTime(0.9, sound?.currentTime ?? 0, 0.03);
    showScore();
  }
  function heldToTheEnd(t: Tile) {
    t.by = undefined;
    if (t.off) return; // the finger didn't follow the slide
    t.done = true;
    score += 100 * (1 + power());
    const at = Math.min(1, Math.max(where.end, (t.time + t.hold - heardTime()) / LEVELS[level].ahead));
    cheer('Great hold!', t.to, at, '#ffe37a');
    burst(t.to, at, 14);
    showScore();
  }
  /** A finger or key has been lifted, or all of them. */
  function letGo(finger?: string) {
    const now = heardTime();
    if (finger) fingers.delete(finger);
    else fingers.clear();
    for (const t of chartNow.tiles) if (t.by && (!finger || t.by === finger)) {
      if (going === 'yes' && now > Math.min(t.until!, t.time + t.hold) - 0.25) heldToTheEnd(t);
      else t.by = undefined;
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    const box = canvas.getBoundingClientRect();
    const y = e.clientY - box.y;
    const { lane, z } = under(where, e.clientX - box.x, y);
    press(lane, `finger ${e.pointerId}`, z, y);
  });
  addEventListener('pointermove', (e) => {
    const finger = fingers.get(`finger ${e.pointerId}`);
    if (!finger) return;
    const box = canvas.getBoundingClientRect();
    Object.assign(finger, under(where, e.clientX - box.x, e.clientY - box.y));
  });
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => letGo(`finger ${(e as PointerEvent).pointerId}`));
  addEventListener('keydown', (e) => {
    if (going !== 'yes' || popupOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault(); // or the same press would close the pop-up again
      return pause();
    }
    const lane = KEYS[LEVELS[level].lanes][e.code];
    if (lane === undefined || (e.code === 'Space' && (e.target as Element).closest?.('button, a'))) return;
    e.preventDefault();
    if (!e.repeat) press(lane, e.code);
  });
  addEventListener('keyup', (e) => letGo(e.code));
  addEventListener('blur', () => letGo());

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

  /** Stars lost and won back. When the last one goes, the song stops. */
  function countLives() {
    for (let change = judge(lives, chartNow.tiles); change !== undefined; change = judge(lives, chartNow.tiles)) {
      if (!change) continue;
      lifeChange = change;
      if (change > 0 && !calm.matches) {
        const { x, y } = lifeAt(where, lives.stars - 1);
        for (let k = 0; k < 12; k++) sparks.push({ x, y, vx: Math.cos(k / 1.9) * 130, vy: Math.sin(k / 1.9) * 130, age: 0, fill: k % 3 ? '#ffc83d' : '#fff' });
      }
      say(`${change > 0 ? 'You won a star back' : 'You lost a star'}. ${plural(lives.stars, 'star')} left`);
      if (!lives.stars) return outOfStars();
    }
  }
  function outOfStars() {
    const through = Math.min(99, Math.max(0, Math.round((heardTime() / chartNow.length) * 100)));
    going = 'no';
    halt();
    popup('Out of stars!', [`You got ${through}% of the way through ${track!.name}.`, `Score ${Math.round(score)}. Your longest streak was ${longest}.`], [
      { label: 'Try again', run: begin },
      { label: 'Pick a song', run: showSongs },
    ]);
  }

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
    const row = rating('p', stars);
    row.setAttribute('role', 'img');
    row.setAttribute('aria-label', `${stars} of 3 music notes`);
    const at = songs.findIndex((s) => s.id === t.id);
    const following = at >= 0 ? songs[(at + 1) % songs.length] : undefined;
    popup(['Good try!', 'Nice playing!', 'Great playing!', 'Superstar!'][stars], [
      row,
      `You hit ${hits} of ${plural(all, 'bar')}. Your longest streak was ${longest}.`,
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
    const rules = LEVELS[level];
    where = place(w, h, rules);
    if (going === 'yes') keepTime();
    const now = heardTime();
    if (going === 'yes') {
      let left = 0;
      for (const t of chartNow.tiles) {
        if (t.time - now > rules.ahead) break;
        if (t.state === 'coming') {
          left++;
          if (now < t.time + t.hold + over()) continue;
          t.state = 'missed';
          breakStreak();
          cheer('Missed', t.lane, where.end * 0.7, '#cfc8e6');
          const sound = speaker2();
          if (sound) player?.gain.gain.setTargetAtTime(0.4, sound.currentTime, 0.05); // the song dips until the next hit
        } else if (t.by) {
          left++;
          const { lane, z } = fingers.get(t.by) ?? { lane: t.lane, z: 0 };
          const at = now + z * rules.ahead; // the part of the bar under the finger
          t.until = t.time + t.hold - z * rules.ahead;
          if (t.turn) {
            t.off = !onBar(t, lane, at);
            if (lane === t.to && !t.off && !t.slid) {
              t.slid = true;
              score += 100 * (1 + power());
              cheer('Slide!', t.to, z, '#ffe37a');
              burst(t.to, z, 10);
            }
          }
          if (!t.off) {
            score += dt * 120 * (1 + power());
            glow[lane] = sing[lane] = 1;
            showScore();
          }
          if (now >= t.until!) heldToTheEnd(t);
        } else if (t.state === 'hit' && !t.hold && t.time <= now && t.time > now - dt) sing[t.lane] = 1; // tapped early, and now it's sung
      }
      countLives();
      if (going === 'yes' && now >= chartNow.length && (!left || now > chartNow.length + 2)) finish();
    }
    const at = chartNow.beats.findLastIndex((b) => b <= now);
    const from = at < 0 ? chartNow.beats[0] - Math.ceil((chartNow.beats[0] - now) / beatLength()) * beatLength() : chartNow.beats[at];
    const to = at < 0 ? from + beatLength() : (chartNow.beats[at + 1] ?? from + beatLength());
    const ticks = track.song && now < 0 && now > -4 * beatLength() ? Math.ceil(-now / beatLength()) : 0;
    count = ticks ? ['', '1', '2', '3', 'Ready?'][ticks] : '';
    if (going !== 'paused') for (const set of [glow, sing]) set.forEach((g, i) => (set[i] = Math.max(0, g - dt * (set === glow ? 4 : 3))));
    drawRoad(c, where, {
      time: now, ahead: rules.ahead, tiles: chartNow.tiles, glow, sing, grips: chartNow.tiles.flatMap((t) => (t.by && !t.off && fingers.get(t.by)) || []),
      beat: Math.min(1, Math.max(0, (now - from) / (to - from || 1))), power: power(), calm: calm.matches, keys: mouse.matches, sky: track.sky,
    });

    if (going !== 'paused') lifeChange = Math.sign(lifeChange) * Math.max(0, Math.abs(lifeChange) - dt * 1.4);
    drawLives(c, where, lives, lifeChange, calm.matches ? 0 : 1 - Math.min(1, Math.max(0, (now - from) / (to - from || 1))));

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
      const { x: at, y, r } = spot(where, x.lane, x.z);
      c.globalAlpha = Math.min(1, (0.45 - x.age) * 6);
      c.font = `800 ${Math.min(26, Math.max(17, r * 0.4))}px Grandstander, sans-serif`;
      const half = c.measureText(x.text).width / 2 + 6;
      write(x.text, Math.min(w - half, Math.max(half, at)), y - r * 0.9 - (calm.matches ? 0 : x.age * 40), Math.min(26, Math.max(17, r * 0.4)), x.fill);
    }
    c.globalAlpha = 1;
    if (count) write(count, w / 2, where.top + (h - where.top) * 0.45, Math.min(90, h * 0.15), '#fff');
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
