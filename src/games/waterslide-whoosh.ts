import { LANE, laneOf, makeLevel, NAMES, Ride, speedAt, TIPS, WORLDS, type Fork, type Happening, type Level, type Thing } from './slide-core';
import { add, apply, camera, clamp, dot, ease, frame, lerp3, mix, move, Painter, rgb, sub, times, unit, type M4, type Pile, type V3 } from './slide-gl';
import { Bendy, buildAll, CELL, drawPictures, HEAD, PLACES } from './slide-models';
import { POOL, Track, type Spot } from './slide-track';
import { $, el, goHome, hearts, hud, levelBook, onKeys, play, plural, popup, popupOpen, say, soundIsOn, speaker, store } from './shared';

const COUNT = NAMES.length;
const FAR = 230;
const { PI, sin, cos, abs, exp } = Math;
const NEW_MOVES = 'New moves! Swipe up to jump and down to spin. Inside a tube, swipe sideways to loop the loop.';

export default function start(root: HTMLElement) {
  const book = levelBook('slide', COUNT, { names: WORLDS, size: 5 });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const sideways = matchMedia('(orientation: landscape)');
  const touch = matchMedia('(pointer: coarse)').matches;
  const canvas = el('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A girl with long blonde hair riding a tube down a waterslide');
  const flash = el('div', 'whoosh');
  const bar = el('div', 'way');
  const done = el('i');
  bar.append(done);
  const clue = el('div', 'whoosh-sign');
  const clueText = el('b');
  const cluePicture = el('canvas');
  cluePicture.width = cluePicture.height = 192;
  clue.append(cluePicture, clueText);
  const shout = el('p', 'shout');
  const card = el('div', 'intro');
  const levelsButton = el('button', 'plain levels-button', 'Levels');
  root.append(canvas, flash, bar, clue, shout, card, levelsButton);

  const pictures = drawPictures();
  const { mesh, parts } = buildAll();
  const bendy = new Bendy();
  let painter: Painter;
  try {
    painter = new Painter(canvas, pictures);
  } catch {
    root.replaceChildren(el('p', 'sorry', 'This game draws in 3D, and this browser can’t do that. Try another browser or a newer device. All the other games will still work here.'));
    return;
  }
  let models!: Pile;
  let body!: Pile;
  let piles: Record<'slide' | 'roof' | 'glass' | 'land' | 'posts', Pile> | undefined;
  function sendModels() {
    models = painter.pile(mesh);
    body = painter.pile(bendy.mesh());
  }
  function sendTrack() {
    if (piles) Object.values(piles).forEach((p) => painter.drop(p));
    piles = { slide: painter.pile(track.slide), roof: painter.pile(track.roof), glass: painter.pile(track.glass), land: painter.pile(track.land), posts: painter.pile(track.posts) };
  }
  const bendyPart = { from: 0, count: bendy.mesh().index.length };

  // ------------------------------------------------ the level being played
  let index = book.first;
  let level!: Level;
  let track!: Track;
  let ride!: Ride;
  let mode: 'ready' | 'riding' | 'ending' | 'done' = 'ready';
  let clock = 0; // seconds since the page opened
  let since = 0; // seconds in this mode
  let goes = 0; // when to set off by itself
  let swing = PI; // where the camera is: 0 behind her, PI in front
  let twist = 0; // how far round she's spun
  let twistTo = 0;
  let spins = 0; // the ones done on purpose
  let inRow = 0; // loops in this tube
  let looped = store.get('slide:looped', false);
  let shown = store.get('slide:moves', false); // have they been told about jumping, spinning and looping?
  let wobble = 0;
  let look = 0; // the camera's place across the slide
  let sway = 0;
  let lift = 0;
  let cheer = 0;
  let fade = 0;
  let shake = 0;
  let squash = 0;
  let wide = 0;
  let inTunnel = 0;
  let inTube = 0;
  let right = true; // was it the correct tunnel?
  let entered = -99; // where the last tunnel began
  let heard = 0; // shells in a row, for the notes
  let lastShell = 0;
  let wasPlaying = false;
  const drops: { at: V3; go: V3; life: number; fade: number; size: number; paint: V3 }[] = [];

  function showScore() {
    hud(`Level ${index + 1}`, hearts(ride.hearts), `Shells ${ride.shells}`);
  }
  function load(i: number, quick = false) {
    index = i;
    if (!level || level.n !== i) {
      level = makeLevel(i);
      track = new Track(level);
      sendTrack();
    }
    book.open(i);
    ride = new Ride(level);
    mode = 'ready';
    since = 0;
    twist = twistTo = spins = inRow = wobble = look = sway = lift = cheer = fade = shake = squash = heard = inTunnel = inTube = 0;
    entered = -99;
    swing = calm.matches ? 0 : quick ? 0.9 : PI * 0.84;
    drops.length = 0;
    clue.classList.remove('on');
    shout.className = 'shout';
    done.style.transform = 'scaleX(0)';
    showScore();
    // Someone who has played before hears about the new moves once
    const tips = [!shown && i > 1 ? NEW_MOVES : '', TIPS[i] ?? ''].filter(Boolean);
    const tip = tips.join(' ');
    const go = el('button', 'big', 'Go!');
    go.addEventListener('click', set);
    card.replaceChildren(el('small', '', `Level ${i + 1} · ${WORLDS[level.world]}`), el('h2', '', NAMES[i]), ...tips.map((t) => el('p', '', t)), go);
    card.hidden = false;
    // The first time, wait for a tap. After that she just goes
    goes = wasPlaying ? (quick ? 0.9 : tips.length > 1 ? 8 : tip ? 4.2 : 2.2) : Infinity;
    if (!wasPlaying) go.focus({ preventScroll: true });
    say(`Level ${i + 1}, ${NAMES[i]}. ${tip}`);
  }
  function set() {
    if (mode !== 'ready') return;
    wasPlaying = true;
    if (!shown) store.set('slide:moves', (shown = true));
    mode = 'riding';
    since = 0;
    card.hidden = true;
    speaker();
    play([392, 523, 659], 0.1);
  }
  const chooseLevel = () => {
    const got = Object.values(book.done).reduce((sum, n) => sum + n, 0);
    book.pick(index, `You have ${got} of ${COUNT * 3} stars.`, (i) => load(i));
  };
  levelsButton.addEventListener('click', chooseLevel);

  function call(text: string, kind = '') {
    shout.textContent = text;
    shout.className = 'shout';
    void shout.offsetWidth; // start the little pop again
    shout.className = `shout on ${kind}`;
  }
  const where = (way: number) => (way < 0 ? 'left' : way > 0 ? 'right' : 'middle');
  function showClue(f: Fork) {
    const c = cluePicture.getContext('2d')!;
    const stamp = (cell: number) => c.drawImage(pictures, (cell % 4) * 256, Math.floor(cell / 4) * 256, 256, 256, 0, 0, 192, 192);
    c.clearRect(0, 0, 192, 192);
    stamp(signCell(f));
    if (f.clue === 'not') stamp(CELL.slash);
    clueText.textContent = f.clue === 'arrow' ? `Go ${f.right ? where(f.right) : 'straight'}!` : f.clue === 'not' ? 'Not this one!' : f.early ? 'Remember it!' : 'Find this one!';
    clue.classList.add('on');
  }
  /** Said on the way into a tube, until they've got the hang of it. */
  function showLoop() {
    const c = cluePicture.getContext('2d')!;
    c.clearRect(0, 0, 192, 192);
    c.lineWidth = 20;
    c.lineCap = 'round';
    c.strokeStyle = c.fillStyle = '#16884a';
    c.beginPath();
    c.arc(96, 96, 58, 2.1, 7.2);
    c.stroke();
    c.beginPath();
    for (const [x, y] of [[98, 142], [150, 118], [152, 176]]) c.lineTo(x, y);
    c.fill();
    clueText.textContent = touch ? 'Swipe to loop!' : 'Steer to loop!';
    clue.classList.add('on');
  }
  const signCell = (f: Fork) => (f.clue === 'arrow' ? [CELL.left, CELL.up, CELL.right][f.right + 1] : f.shown);

  function happen(h: Happening) {
    if (h.what === 'shell') {
      heard = clock - lastShell < 0.6 ? heard + 1 : 0;
      lastShell = clock;
      play([[523, 587, 659, 784, 880, 1047, 1175, 1319][heard % 8]], 0.09, 'sine');
      sparkle(h.thing, '#ffe27a', 4);
    } else if (h.what === 'bump') {
      play([180, 130], 0.12, 'square');
      if (!calm.matches) twistTo += 2 * PI;
      shake = 1;
      sparkle(h.thing, '#ffffff', 16);
      say(`Bump! ${ride.hearts} hearts left.`);
      if (ride.hearts) call('Bump!', 'no');
    } else if (h.what === 'pop') {
      play([880, 440], 0.07, 'sine');
      sparkle(h.thing, '#c9f4ff', 18);
      call('Saved by the bubble!');
    } else if (h.what === 'bubble') {
      play([440, 660, 880], 0.08, 'sine');
      call('Bubble!');
    } else if (h.what === 'magnet') {
      play([330, 494, 659, 988], 0.07);
      call('Shell magnet!');
    } else if (h.what === 'ramp') {
      play([330, 440, 587, 784], 0.08);
      call('Wheee!');
      splash(16, 5);
    } else if (h.what === 'hop') {
      play([294, 392, 523], 0.07);
      splash(14, 4);
    } else if (h.what === 'tube') {
      inRow = 0;
      play([262, 392, 523], 0.09, 'sine');
      if (!looped || (index < 5 && !ride.loops)) showLoop();
    } else if (h.what === 'open') {
      if (!level.forks.some((f) => ride.s > f.sign && ride.s < f.s)) clue.classList.remove('on');
      inRow = 0;
    } else if (h.what === 'loop') {
      whirl();
    } else if (h.what === 'looped') {
      inRow++;
      if (!looped) store.set('slide:looped', (looped = true));
      squash = 0.6;
      splash(14, 4);
      play([523, 659, 784, 1047].slice(0, 2 + Math.min(2, inRow)), 0.08);
      call(['Loop-de-loop!', 'Double loop!', 'Triple loop!'][inRow - 1] ?? `${inRow} loops!`, 'yes');
    } else if (h.what === 'land') {
      play([200, 150], 0.09, 'sine');
      squash = 1;
      splash(26, 5);
    } else if (h.what === 'sign') {
      const f = h.fork;
      showClue(f);
      play([659, 880], 0.12, 'sine');
      const over = f.clue === 'arrow' ? '' : ` ${f.ways.map((w) => `${where(w)}, ${PICTURE_NAMES[f.pictures[w]]}`).join('. ')}.`;
      say(f.clue === 'arrow' ? `Go ${where(f.right)}.` : `${f.clue === 'not' ? 'Not the' : 'Find the'} ${PICTURE_NAMES[f.shown]}.${over}`);
    } else if (h.what === 'right') {
      right = true;
    } else if (h.what === 'wrong' || h.what === 'missed') {
      right = false;
      shake = 1;
    } else if (h.what === 'enter') {
      entered = h.fork.s;
      look = inRow = 0;
      fade = 1;
      clue.classList.remove('on');
      if (right) {
        play([523, 659, 784, 1047], 0.1);
        call('Right way!', 'yes');
        say('Right way!');
      } else {
        play([220, 165, 123], 0.16, 'sawtooth');
        if (!calm.matches) twistTo += 2 * PI;
        if (ride.hearts) call('Oops, wrong tunnel!', 'no');
        say(`Wrong tunnel. ${ride.hearts} hearts left.`);
      }
    } else if (h.what === 'end') {
      mode = 'ending';
      since = 0;
      clue.classList.remove('on');
      play([523, 659, 784, 1047, 1319], 0.12);
    } else if (h.what === 'out') {
      mode = 'done';
      clue.classList.remove('on');
      play([330, 262, 196], 0.18);
      const part = Math.round((ride.s / level.length) * 100);
      setTimeout(() => popup('Splash!', [`Three bumps, so back to the top. You got ${part}% of the way down.`], [
        { label: 'Try again', run: () => load(index, true) },
        { label: 'Pick a level', run: () => queueMicrotask(chooseLevel) },
        goHome,
      ]), 900);
    }
    showScore();
  }
  function finished() {
    mode = 'done';
    const { stars, needed } = ride;
    const row = el('p', 'three');
    row.setAttribute('role', 'img');
    row.setAttribute('aria-label', `${stars} of 3 stars`);
    for (let i = 0; i < 3; i++) row.append(el('span', i < stars ? 'got' : '', '★'));
    const list = el('ul', 'ticks');
    for (const [ok, text] of [[true, 'Reached the pool'], [!ride.bumps, 'No bumps or wrong tunnels'], [ride.shells >= needed, `${needed} shells (you got ${ride.shells})`]] as const) {
      const item = el('li', ok ? 'yes' : '', text);
      item.prepend(el('span', 'hidden-text', ok ? 'Star: ' : 'Not yet: '));
      list.append(item);
    }
    const tricks = [[ride.loops, 'loop'], [ride.hops, 'jump'], [spins, 'spin']].filter(([n]) => n).map(([n, one]) => plural(n as number, one as string));
    const last = tricks.pop();
    const did = last ? [`Tricks: ${tricks.length ? `${tricks.join(', ')} and ${last}` : last}.`] : [];
    book.solve(index, stars);
    wasPlaying = true;
    book.won(index, stars === 3 ? 'Perfect ride!' : 'You made it!', [row, list, ...did], (i) => load(i, i === index));
  }

  // ------------------------------------------------ steering
  const whirl = () => {
    play([330, 392, 494, 587, 740, 880], 0.09, 'sine');
    clue.classList.remove('on');
  };
  /** Steers, and says whether that was a loop. */
  function steer(by: number) {
    if (popupOpen() || mode !== 'riding') return false;
    const already = ride.looping;
    const did = ride.steer(by);
    if (did === 'lane') play([by < 0 ? 300 : 340], 0.05, 'sine');
    else if (did && !already) whirl();
    return did === 'loop';
  }
  function jump() {
    if (!popupOpen() && mode === 'riding') ride.jump();
  }
  /** Once round on the spot. It changes nothing: it's just for fun. */
  function twirl() {
    if (popupOpen() || mode !== 'riding' || twistTo - twist > 2 * PI) return;
    twistTo += 2 * PI;
    spins++;
    play([587, 698, 880, 698, 587], 0.06, 'sine');
    if (ride.air) call('Air spin!', 'yes');
    else splash(12, 3);
  }
  // `did` is what this swipe has done so far, so one long swipe is only one jump, spin or loop
  let from: { id: number; x: number; y: number; moved: boolean; did: string } | undefined;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || from) return;
    if (mode === 'ready') return void (goes !== Infinity && set());
    from = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, did: '' };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== from?.id) return;
    // A swipe counts as soon as it's clear which way it's going
    const far = e.clientX - from.x;
    const down = e.clientY - from.y;
    if (Math.max(abs(far), abs(down)) < (from.moved ? 60 : 26)) return;
    if (abs(far) >= abs(down)) {
      // Keep going for another lane
      if (from.did !== 'loop') from.did = steer(Math.sign(far)) ? 'loop' : 'lane';
    } else if (down < 0) {
      if (from.did !== 'jump') jump();
      from.did = 'jump';
    } else {
      if (from.did !== 'spin') twirl();
      from.did = 'spin';
    }
    from.x = e.clientX;
    from.y = e.clientY;
    from.moved = true;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== from?.id) return;
    const box = canvas.getBoundingClientRect();
    if (!from.moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 26) steer(e.clientX < box.left + box.width / 2 ? -1 : 1);
    from = undefined;
  });
  canvas.addEventListener('pointercancel', () => (from = undefined));
  onKeys((key, held) => {
    if (held) return;
    if (key === 'left' || key === 'right') steer(key === 'left' ? -1 : 1);
    else if (key === 'go' && mode === 'ready') set();
    else if (key === 'up' || key === 'go') jump();
    else if (key === 'down') twirl();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'riding' && !popupOpen())
      popup('Paused', ['She’s waiting for you.'], [{ label: 'Keep sliding', run: () => void (ride.pace = 0.4) }, { label: 'Start this level again', run: () => load(index, true) }, goHome]);
  });

  // ------------------------------------------------ spray and sparkles
  const near = (n: number) => (Math.random() - 0.5) * n;
  function drop(at: V3, go: V3, size: number, paint: V3, life = 0.7) {
    if (drops.length < 260) drops.push({ at, go, life, fade: life, size, paint });
  }
  const WHITE: V3 = [1, 1, 1];
  function splash(count: number, speed: number, at = her) {
    for (let i = 0; i < (calm.matches ? count / 3 : count); i++) {
      const a = Math.random() * 2 * PI;
      const out = add([at.right[0] * cos(a), at.right[1] * cos(a), at.right[2] * cos(a)], at.back, sin(a));
      drop(add(at.at, out, 0.8), add(add([0, 1.5 + Math.random() * speed, 0], out, speed * 0.5), at.back, mode === 'riding' ? -ride.speed * 0.8 : 0), 0.08 + Math.random() * 0.12, WHITE);
    }
  }
  function sparkle(thing: Thing, paint: string, count: number) {
    const { at, up, back } = track.spot(thing.s, thing.lane, thing.kind === 'block' ? 0.7 : 0.5 + thing.y);
    for (let i = 0; i < (calm.matches ? 3 : count); i++) drop(add(at, [near(0.6), near(0.6), near(0.6)]), add(add([near(5), near(4), near(5)], up, 2.5), back, -ride.speed * 0.75), 0.07 + Math.random() * 0.09, rgb(paint), 0.45);
  }

  // ------------------------------------------------ the sound of rushing water
  let rush: { gain: GainNode; tone: BiquadFilterNode } | undefined;
  function water(loud: number, high: number) {
    const audio = wasPlaying ? speaker() : undefined;
    if (!audio) return;
    if (!rush) {
      const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      const wave = noise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < wave.length; i++) wave[i] = last = last * 0.72 + (Math.random() * 2 - 1) * 0.28;
      const source = new AudioBufferSourceNode(audio, { buffer: noise, loop: true });
      rush = { gain: new GainNode(audio, { gain: 0 }), tone: new BiquadFilterNode(audio, { type: 'bandpass', frequency: 700, Q: 0.5 }) };
      source.connect(rush.tone).connect(rush.gain).connect(audio.destination);
      source.start();
    }
    rush.gain.gain.setTargetAtTime(soundIsOn() ? loud : 0, audio.currentTime, 0.12);
    rush.tone.frequency.setTargetAtTime(high, audio.currentTime, 0.12);
  }

  // ------------------------------------------------ every frame
  let her: Spot = { at: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], back: [0, 0, 1] };
  /** Where she is, whichever part of the level this is. */
  function place(): Spot {
    if (mode === 'riding' || mode === 'ready' || !(ride.s >= level.length)) return track.spot(ride.s, ride.across, ride.y);
    // Off the end, up, and into the pool
    const t = since;
    const far = POOL * (1 - exp(-t * 1.7));
    const spot = track.frame(level.length + far);
    const off = far - 3;
    const y = off < 0 ? 0 : t < 0.95 ? Math.max(-0.5, 0.55 * sin(clamp(off / 9) * PI) * 1.6 - 0.5 * ease(0, 9, off)) : -0.5 + 0.05 * sin(t * 3) * ease(0.95, 1.4, t);
    return { ...spot, at: add(add(spot.at, spot.right, ride.u * 1.75 * exp(-t * 2)), [0, y, 0]) };
  }
  let ended = 0;
  function step(dt: number) {
    clock += dt;
    since += dt;
    const before = ride.u;
    if (mode === 'ready') {
      if (since > goes) set();
    } else if (mode === 'riding') {
      // In small steps, so a slow device plays by the same rules
      const parts = Math.ceil(dt * 90);
      for (let i = 0; i < parts && mode === 'riding'; i++) ride.step(dt / parts, happen);
      const f = level.forks[ride.fork];
      if (f?.early && ride.s > f.sign + 2) clue.classList.remove('on');
      done.style.transform = `scaleX(${(ride.s / level.length).toFixed(5)})`;
    } else if (mode === 'ending') {
      if (ended !== 1 && since > 0.62) {
        ended = 1;
        splash(70, 8);
        play([160, 120, 90], 0.14, 'sine');
      }
      if (since > 0.9 && since < 2.6 && !calm.matches) for (let i = 0; i < 2; i++) drop(add(her.at, [near(9), 6.5, near(9)]), [near(2), -1.2, near(2)], 0.16, rgb(PLACES[level.world].confetti[Math.floor(Math.random() * 4)]), 2.2);
      if (since > (calm.matches ? 1.4 : 2.9)) finished();
    }
    if (mode !== 'ending') ended = 0;
    her = place();

    const drift = (ride.u - before) / dt;
    const turning = twist < twistTo ? clamp((twistTo - twist) * 6, 2.6, 10) : 0;
    twist = Math.min(twistTo, twist + turning * dt);
    if (twist && twist === twistTo) twist = twistTo = 0;
    sway += (clamp(-drift * 0.16 - ride.looping * 0.6 - turning * 0.06, -0.75, 0.75) - sway) * Math.min(1, dt * 9);
    lift += ((ride.air ? clamp((ride.air - 0.3) * 1.3, -0.3, 0.8) : 0) - lift) * Math.min(1, dt * 8);
    cheer += ((ride.air || ride.looping || mode === 'ending' ? 1 : 0) - cheer) * Math.min(1, dt * 9);
    if (mode === 'riding') swing *= exp(-dt * 4.5);
    else if (mode === 'ending' && !calm.matches) swing += (PI * 0.86 - swing) * Math.min(1, dt * 1.9);
    look += (ride.u - look) * Math.min(1, dt * 9);
    wobble += (clamp(drift * 0.09 + ride.looping * 0.4, -0.42, 0.42) - wobble) * Math.min(1, dt * 11);
    inTube += ((mode === 'riding' && level.tubes.some((t) => ride.s > t.s - 3 && ride.s < t.end - 1) ? 1 : 0) - inTube) * Math.min(1, dt * 5);
    shake = Math.max(0, shake - dt * 2.4);
    squash = Math.max(0, squash - dt * 4);
    fade = Math.max(0, fade - dt * (fade > 0.75 ? 2 : 3.2));
    wide += ((mode === 'riding' ? ride.speed / 22.5 : 0) - wide) * Math.min(1, dt * 2.5);
    inTunnel += ((entered > 0 && ride.s >= entered && ride.s < entered + speedAt(level, entered) * 1.9 - 4 ? 1 : 0) - inTunnel) * Math.min(1, dt * 10);
    flash.style.opacity = String(Math.min(1, fade * 1.5));

    for (const d of drops) {
      d.life -= dt;
      d.at = add(d.at, d.go, dt);
      d.go[1] -= (d.fade > 2 ? 0.6 : 11) * dt;
    }
    for (let i = drops.length - 1; i >= 0; i--) if (drops[i].life <= 0) drops.splice(i, 1);
    if (mode === 'riding' && !ride.air) {
      const rate = ride.speed * (1.1 + abs(drift) * 0.5) * (calm.matches ? 0.25 : 1);
      for (let n = rate * dt * 3 + Math.random(); n >= 1; n--) {
        const k = Math.random() < 0.5 ? -1 : 1;
        drop(add(add(add(her.at, her.right, k * (0.7 + Math.random() * 0.2)), her.back, near(1.3)), her.up, 0.12), add(add([near(0.8), near(0.8), near(0.8)], her.up, 1.2 + Math.random() * 2), add([0, 0, 0], her.back, -ride.speed * 0.62), 1).map((v, i) => v + her.right[i] * k * 1.4) as V3, 0.05 + Math.random() * 0.09, WHITE, 0.55);
      }
    }
    water(mode === 'riding' ? (ride.air ? 0.02 : 0.05 + 0.05 * wide) : mode === 'ending' ? 0.03 : 0.012, 420 + wide * 900 + Math.max(inTunnel, inTube) * 500);
  }

  // ------------------------------------------------ drawing
  let w = 0;
  let h = 0;
  let sharp = Math.min(devicePixelRatio || 1, 2);
  let stale = false; // changed size, so what's on screen is gone
  const size = () => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(w * sharp));
    canvas.height = Math.max(1, Math.round(h * sharp));
    stale = true;
  };
  new ResizeObserver(size).observe(canvas);

  const square = (c: string): V3 => rgb(c).map((v) => v * v) as V3;
  const matrix = (s: Spot) => frame(s.right, s.up, s.back, s.at);
  function draw() {
    if (!piles) return;
    const p = PLACES[level.world];
    const s = mode === 'ending' || mode === 'done' ? Math.max(ride.s, ride.s >= level.length ? level.length + POOL * (1 - exp(-since * 1.7)) : 0) : ride.s;
    const tall = h / w;
    const phone = clamp((tall - 0.75) / 1);

    // Behind her and a little above, sliding round to the front to say hello
    const closed = Math.max(inTunnel, inTube); // under a roof, look up a bit more, to see right round it
    const back = 4.5 + phone * 1.7 + wide * 0.7 + closed * (1.3 - phone * 0.8);
    const inside = entered > 0 && ride.s >= entered && mode === 'riding';
    const from = inside && s - back < entered + 0.4 ? entered + 0.4 : s - back;
    const behind = track.spot(from, look * 0.72, 0);
    const high = mix(2.75 + phone * 0.35, 2.15, closed);
    // The camera stays low in the tube while she goes round it
    const base = ride.looping ? track.spot(s, ride.u) : her;
    const chase = sub(add(behind.at, lerp3(behind.up, [0, 1, 0], 0.5), high), base.at);
    const round = mode === 'riding' && swing < 0.004 ? 0 : swing;
    const flat: V3 = add([0, 0, 0], add(base.right, [0, 1, 0], -base.right[1]), 1);
    const [px, pz] = [dot(chase, flat), dot(chase, base.back)];
    const front = (1 - cos(round)) / 2;
    const closer = mix(1, mode === 'ready' ? 0.82 - phone * 0.08 : 0.86 + phone * 0.12, front);
    const turned = add(add([0, chase[1] * mix(1, 0.62, front), 0], flat, (px * cos(round) + pz * sin(round)) * closer), base.back, (pz * cos(round) - px * sin(round)) * closer);
    let eye = add(base.at, round ? turned : chase);
    const ahead = track.spot(Math.min(s + 8, level.length + POOL + 8), look * 0.45, 0.7 + closed * (1.7 - phone * 0.5) + ride.y * 0.25);
    let hello = add(her.at, [0, 0.85, 0]);
    if (mode === 'ready') hello = sideways.matches ? add(hello, her.right, -0.95) : add(hello, [0, -0.8, 0]); // clear of the card
    const target = lerp3(ahead.at, hello, ease(0, 0.6, front));
    if (shake && !calm.matches) eye = add(eye, [near(0.16) * shake, near(0.16) * shake, 0]);
    const shape = w / h;
    // Tall phones need a wider view to see all three lanes
    const angle = 2 * Math.atan(Math.max(Math.tan(0.46 + (calm.matches ? 0 : wide * 0.07)), 0.47 / shape));
    // Tip over a little with her as she goes round
    const tip = calm.matches ? 0 : sin(ride.round * LANE) * 0.22 * inTube;
    const cam = camera(eye, target, unit(add(lerp3([0, 1, 0], behind.up, calm.matches ? 0 : 0.55 * (1 - front)), behind.right, -tip)), angle, shape);
    const seen = (at: V3, room = 6) => {
      const x = apply(cam.view, at);
      const deep = cam.view[3] * at[0] + cam.view[7] * at[1] + cam.view[11] * at[2] + cam.view[15];
      return deep > -room && abs(x[0]) < deep + room * 2 && deep < FAR;
    };

    const glow = right ? square('#fff0a0') : square('#ff8a7a');
    const sun = unit([p.sun[0], p.sun[1], mix(p.sun[2], -0.6, ease(0.15, 0.8, front))]); // on her face when we can see it
    const scene = { view: cam.view, eye, sun, sunlight: square(p.light), above: square(p.above).map((v) => v * 0.8), below: square(p.below).map((v) => v * 0.62), haze: square(p.haze), thick: 1 / (p.land ? 165 : 210), time: clock % 1000, tunnel: inTunnel, glow, water: rgb(p.water) };
    painter.begin(scene, { ...cam.sky, high: square(p.high), low: square(p.low), sun, disc: square(p.light), extras: p.extras });

    // Land, then the slide
    if (track.landRow) {
      const rows = (track.pool.from / track.landRow) | 0;
      const a = clamp(Math.floor((s - (front > 0.2 ? 240 : 30) + 256) / 6), 0, rows - 1);
      const b = clamp(Math.ceil((s + 300 + 256) / 6), a + 1, rows);
      painter.start('land', piles.land);
      if (inTunnel < 0.99) painter.draw({ from: a * track.landRow, count: (b - a) * track.landRow });
    } else painter.start('land', piles.land);
    if (level.length + POOL - s < FAR) painter.draw(track.pool);
    const lane = track.shape(s).w;
    painter.start('slide', piles.slide, { me: [ride.across, s, ride.air || mode === 'ending' || mode === 'done' ? 0 : 1, lane] });
    const all = track.slide.index.length / track.slideRing;
    const first = clamp(Math.floor(s - track.slideFrom - (front > 0.2 ? 60 : 12)), 0, all - 1);
    const last = clamp(Math.ceil(s - track.slideFrom + FAR), first + 1, all);
    painter.draw({ from: first * track.slideRing, count: (last - first) * track.slideRing });
    painter.start('roof', piles.roof);
    for (const r of track.roofs) if (r.end > s - 12 && r.s < s + FAR) painter.draw(r);
    painter.start('solid', piles.posts);
    if (inTunnel < 0.99) for (const post of track.postParts) if (post.s > s - 40 && post.s < s + 160) painter.draw(post);

    // Everything standing on the slide or beside it
    const stand = (thing: number, lane: number, y = 0) => track.spot(thing, lane, y);
    const shadows: [M4, number][] = [];
    const shadow = (on: Spot, size: number, dark: number, at = s) => {
      const { w, h } = at > level.length ? { w: 1, h: 0.001 } : track.shape(at); // the pool is flat
      shadows.push([times(matrix({ ...on, at: add(on.at, on.up, 0.035) }), move(0, 0, 0, 0, 0, 0, size, (size * size * 0.88 * h) / (w * w), size)), dark]);
    };
    const signs: [number, M4][] = [];
    const arrows: typeof signs = [];
    const mouths: M4[] = [];
    const ramps: M4[] = [];
    const bubbles: [M4, number][] = [];
    const halos: [V3, number, number][] = [];

    painter.start('solid', models);
    if (inTunnel < 0.99)
      for (const prop of track.props) {
        if (prop.s < s - (front > 0.2 ? 90 : 14) || prop.s > s + FAR || !seen(prop.at, 9)) continue;
        painter.draw(parts[prop.name], times(move(...prop.at), move(0, prop.name === 'saturn' || prop.name === 'isle' ? sin(clock * 0.5 + prop.s) * 0.5 : 0, 0, 0, prop.turn + (prop.name === 'saturn' || prop.name === 'lamp' ? clock * 0.2 : 0), prop.name === 'boat' ? sin(clock + prop.s) * 0.07 : 0, prop.size)));
      }
    if (s < 40) painter.draw(parts.deck, matrix(track.frame(-2)));
    if (level.length - s < FAR) {
      painter.draw(parts.finish, matrix(track.frame(level.length)));
      painter.draw(parts.pool, matrix(track.frame(level.length + POOL)));
    }
    for (const t of level.tubes) for (const at of [t.s, t.end]) if (at > s - 8 && at < s + FAR) painter.draw(parts['hoop' + level.world], matrix(track.frame(at)));
    // An arrow on the wall shows where to loop, and which way the shells go
    for (const l of level.loops) if (l.s > s - 6 && l.s < s + 60 && !(level.forks[ride.fork]?.s < l.s)) arrows.push([l.way < 0 ? CELL.left : CELL.right, times(matrix(track.spot(l.s + 2, l.way * 1.15, 0.1)), move(0, 0, 0, -PI / 2, 0, 0, 1.5, 2.8, 1))]);
    for (const f of level.forks) {
      if (f.sign > s - 8 && f.sign < s + 170) {
        const m = matrix(track.frame(f.sign));
        painter.draw(parts.sign, m);
        const at = times(m, move(0, 3.9, 0.12, 0, 0, 0, 2.15));
        signs.push([signCell(f), at]);
        if (f.clue === 'not') signs.push([CELL.slash, times(at, move(0, 0, 0.03))]);
      }
      if (f.s <= s || f.s > s + 190) continue;
      const m = matrix(track.frame(f.s));
      painter.draw(parts['wall' + level.world], m);
      for (const way of [-1, 0, 1]) {
        const base = track.spot(f.s, way);
        const mouth = frame(track.frame(f.s).right, track.frame(f.s).up, base.back, add(base.at, track.frame(f.s).up, 1.18));
        if (!f.ways.includes(way)) {
          painter.draw(parts.bumper, matrix(stand(f.s - 0.3, way)));
          continue;
        }
        painter.draw(parts.mouth, mouth);
        mouths.push(mouth);
        const cell = f.easy ? (way === f.right ? CELL.go : CELL.no) : f.clue === 'arrow' ? -1 : f.pictures[way];
        if (cell >= 0) signs.push([cell, times(mouth, move(0, 2.12, 0.3, 0, 0, 0, 1.62))]);
      }
    }
    for (const thing of level.things) {
      if (thing.s < s - 7) continue;
      const away = thing.s - s;
      if (away > (thing.kind === 'shell' ? 95 : 150)) break;
      if (ride.gone.has(thing) && thing.kind !== 'ramp' && thing.kind !== 'block') continue;
      // Anything past a tunnel's wall is out of sight
      const next = level.forks[ride.fork];
      if (next && thing.s > next.s && s < next.s) break;
      if (thing.kind === 'block') {
        const lane = laneOf(thing, away);
        const on = stand(thing.s, lane);
        shadow(on, 2.1, 1, thing.s);
        const hit = ride.gone.has(thing) ? 1 : 0;
        const bob = sin(clock * 3 + thing.s) * 0.04;
        if (thing.from === thing.lane) painter.draw(parts[`${level.world}${'abc'[thing.look]}`], times(matrix(on), move(0, bob + hit * 0.1, 0, 0, sin(clock * 1.3 + thing.s) * 0.14 + hit * clock * 5, bob)));
        else painter.draw(parts[level.world + 'r'], times(matrix(on), times(move(0, 0.66, 0), move(0, 0, 0, 0, 0, -(lane - thing.lane) * 2.6 + thing.s))));
      } else if (thing.kind === 'ramp') {
        const m = matrix(stand(thing.s, thing.lane));
        painter.draw(parts.ramp, m);
        ramps.push(m);
      } else {
        const on = stand(thing.s, thing.lane, thing.y);
        if (!thing.y && !thing.way) shadow(on, 0.9, 0.7, thing.s);
        const m = times(matrix(on), move(0, 0.55 + sin(clock * 4 + thing.s) * 0.05, 0, 0, thing.kind === 'shell' ? clock * 3 + thing.s * 0.4 : clock * 1.6, 0, thing.kind === 'magnet' ? 1.5 : 1));
        if (thing.kind === 'bubble') {
          bubbles.push([times(matrix(on), move(0, 0.75 + sin(clock * 3) * 0.08, 0, 0, 0, 0, 0.55)), 1]);
          halos.push([add(on.at, on.up, 0.75), 1.9, 0.35]);
        } else {
          painter.draw(parts[thing.kind], m);
          if (thing.kind === 'magnet') halos.push([add(on.at, on.up, 0.6), 2.2, 0.5]);
        }
      }
    }

    // Her
    const under = ride.y > 0.02 && mode === 'riding' ? stand(ride.s, ride.across) : her;
    shadow(under, 2.5 - ride.y * 0.35, 1 - ride.y * 0.22);
    const upright: Spot = ride.air ? { ...her, up: unit(lerp3(her.up, [0, 1, 0], 0.4 * sin(ride.air * PI))) } : her;
    const hop = ride.air ? cos(ride.air * PI) * 0.32 : 0;
    const float = mode === 'riding' ? sin(clock * 11) * 0.018 * (ride.air ? 0 : 1) : sin(clock * 2.2) * 0.03;
    const me = times(matrix(upright), move(0, float + 0.02, 0, hop + sin(clock * 5) * 0.012, twist - wobble * 0.75, -wobble * 0.55, 1.06 + squash * 0.05, 1.06 - squash * 0.14, 1.06 + squash * 0.05));
    // Blinks while she can't be bumped again
    const pale = ride.safe && mode === 'riding' && Math.floor(clock * 9) % 2 ? 0.38 : 0;
    const tint = [1, 1, 1, pale];
    painter.start('solid', models, { tint });
    painter.draw(parts.tube, me);
    painter.draw(parts.body, me);
    const nod = mode === 'riding' ? 0.05 : -0.04;
    const face = mode === 'riding' ? clamp(-wobble * 1.4, -0.5, 0.5) : sin(clock * 1.1) * 0.12;
    painter.draw(parts.head, times(me, move(HEAD[0], HEAD[1], HEAD[2], nod, face, 0)));
    bendy.update({ time: clock, wind: mode === 'riding' ? 0.45 + wide * 0.45 : mode === 'ending' ? 0.75 * exp(-since * 1.6) + 0.12 : 0.1, sway: sway + (mode === 'riding' ? 0 : sin(clock * 0.9) * 0.06), lift, cheer, kick: mode === 'riding' ? 0.6 : 1, wave: mode === 'ready' ? 1 : 0, turn: face, nod });
    painter.refresh(body, bendy.bytes);
    painter.start('solid', body, { tint });
    painter.draw(bendyPart, me);

    // See-through things, from the slide up
    painter.glass(true);
    painter.start('picture', models);
    for (const [m, dark] of shadows) painter.draw(parts.pad, m, { strength: dark });
    for (const m of ramps) painter.draw(parts.chevrons, m, { strength: 1 });
    for (const [cell, m] of arrows) painter.draw(parts['card' + cell], m, { strength: 0.9 });
    painter.start('tube', piles.glass);
    for (const t of track.tubes) if (t.end > s - 12 && t.s < s + FAR) painter.draw(t);
    painter.start('falls', models);
    for (const m of mouths) painter.draw(parts.falls, m);
    painter.start('picture', models);
    for (const [cell, m] of signs) painter.draw(parts['card' + cell], m);
    if (level.length - s < FAR) painter.draw(parts.banner, matrix(track.frame(level.length)));
    const towards = unit(sub(eye, her.at));
    const [sky, over] = [unit(cam.sky.across as V3), unit(cam.sky.upward as V3)];
    if (ride.magnet && mode === 'riding') halos.push([add(her.at, her.up, 0.6), 3.4 + sin(clock * 9) * 0.25, 0.4 * Math.min(1, ride.magnet)]);
    for (const [at, size, strength] of halos) painter.draw(parts.halo, times(frame(sky, over, towards, at), move(0, 0, -0.2, 0, 0, 0, size)), { strength });
    painter.start('solid', models);
    for (const [m, ghost] of bubbles) painter.draw(parts.ball, m, { ghost });
    if (ride.bubble) painter.draw(parts.ball, times(me, move(0, 0.68, 0, 0, 0, 0, 1.18 + sin(clock * 4) * 0.02)), { ghost: 0.85 });
    const list: number[] = [];
    for (const d of drops) list.push(...d.at, d.size, ...d.paint, Math.min(1, (d.life / d.fade) * 1.8) * 0.92);
    painter.spray(list, cam.view, canvas.height / (2 * Math.tan(angle / 2)) * 1.4);
    painter.glass(false);
  }

  // Smooth beats sharp: if this device is struggling, draw fewer dots
  let slow = 0;
  let counted = 0;
  let last = performance.now();
  let lost = false;
  function tick(now: number) {
    requestAnimationFrame(tick);
    const took = (now - last) / 1000;
    const dt = clamp(took, 0, 1 / 24);
    last = now;
    if (lost || !w || !h) return;
    const paused = popupOpen();
    if (paused) water(0, 500);
    else if (dt) step(dt);
    if (paused && !stale) return;
    stale = false;
    draw();
    if (took < 0.25 && mode === 'riding') {
      slow += took;
      if (++counted === 45) {
        if (slow / counted > 0.021 && sharp > 0.75) {
          sharp = Math.max(0.75, sharp * 0.8);
          size();
        }
        slow = counted = 0;
      }
    }
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    painter.prepare();
    piles = undefined;
    sendModels();
    sendTrack();
    lost = false;
  });
  sendModels();
  load(index);
  requestAnimationFrame(tick);
  $('#howto').textContent = touch ? 'Swipe sideways to steer, up to jump, down to spin. In a tube, swipe to loop!' : 'Arrow keys: left and right steer, up jumps, down spins. In a tube, steer to loop!';
}
const PICTURE_NAMES = ['fish', 'turtle', 'star', 'crab', 'whale', 'octopus'];
