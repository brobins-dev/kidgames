import { $, el, goHome, hearts as heartRow, hud, onKeys, play, plural, popup, popupOpen, say, shape, store } from './shared';

const BIRDS = [
  { name: 'Blue bird', note: 392, body: '#4a90d9', wing: '#2f6fb5', belly: '#d8ecff', crest: 'M44 24Q50 4 60 22' },
  { name: 'Red bird', note: 494, body: '#e8574e', wing: '#bf3a35', belly: '#ffe1dc', crest: 'M40 26L44 6L52 20L60 6L62 26' },
  { name: 'Yellow bird', note: 587, body: '#ffc83d', wing: '#e0a21a', belly: '#fff4cf', crest: 'M46 22Q34 6 50 8Q64 2 58 22' },
  { name: 'Green bird', note: 698, body: '#56b368', wing: '#36904a', belly: '#def5df', crest: 'M42 24Q30 14 38 6M52 20Q50 8 56 2M62 24Q70 14 66 6' },
  { name: 'Purple bird', note: 784, body: '#9a6bd0', wing: '#7648ab', belly: '#eee0ff', crest: 'M50 22Q50 6 66 4' },
  { name: 'Pink bird', note: 880, body: '#f58fb4', wing: '#d9658f', belly: '#ffe6ef', crest: 'M38 26Q50 -4 64 26' },
];
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export default function start(root: HTMLElement) {
  let song: number[] = [];
  let at = 0;
  let hearts = 3;
  let turn: 'start' | 'listen' | 'yours' | 'over' = 'start';
  let game = 0;
  let best = store.get('echo:best', 0);

  const sign = el('p', 'sign');
  const dots = el('p', 'notes');
  const flock = el('div', 'flock');
  const buttons = BIRDS.map((b, i) => {
    const button = el('button', 'bird');
    button.setAttribute('aria-label', b.name);
    button.append(shape('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' },
      shape('path', { d: b.crest, fill: b.wing, stroke: b.wing, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
      shape('path', { d: 'M40 90v8M58 90v8', stroke: '#c9771f', 'stroke-width': 5, 'stroke-linecap': 'round' }),
      shape('path', { d: 'M18 74L2 90L26 88Z', fill: b.wing }),
      shape('ellipse', { cx: 50, cy: 56, rx: 35, ry: 36, fill: b.body }),
      shape('ellipse', { cx: 56, cy: 70, rx: 22, ry: 20, fill: b.belly }),
      shape('ellipse', { cx: 28, cy: 64, rx: 12, ry: 20, fill: b.wing, transform: 'rotate(18 28 64)' }),
      shape('circle', { cx: 50, cy: 42, r: 8, fill: '#fff' }), shape('circle', { cx: 72, cy: 42, r: 7, fill: '#fff' }),
      shape('circle', { cx: 52, cy: 42, r: 4, fill: '#1c1a28' }), shape('circle', { cx: 73, cy: 42, r: 3.5, fill: '#1c1a28' }),
      shape('path', { d: 'M56 52H76L66 62Z', fill: '#ff9d3f', class: 'beak' }),
      shape('g', { class: 'open-beak' }, shape('path', { d: 'M56 52L80 44L74 56Z', fill: '#ff9d3f' }), shape('path', { d: 'M56 54L74 57L70 68Z', fill: '#e8772a' })),
      shape('g', { class: 'tune' }, shape('path', { d: 'M88 30V10L98 6V26', fill: 'none', stroke: '#12302b', 'stroke-width': 4 }), shape('ellipse', { cx: 84, cy: 31, rx: 6, ry: 4.5, fill: '#12302b' }))));
    button.addEventListener('click', () => tap(i));
    flock.append(button);
    return button;
  });
  root.append(sign, dots, flock);

  const birds = () => (song.length >= 9 ? 6 : song.length >= 6 ? 5 : 4);
  const showScore = () => hud(heartRow(hearts), `Song ${Math.max(0, song.length - 1)}`, `Best ${best}`);
  function show(text: string) {
    sign.textContent = text;
    dots.textContent = song.map((_, i) => (turn === 'yours' && i < at ? '●' : '○')).join(' ');
    dots.setAttribute('aria-label', turn === 'yours' ? `${at} of ${song.length} notes` : `${song.length} notes`);
    flock.classList.toggle('listening', turn === 'listen');
    buttons.forEach((b, i) => (b.hidden = i >= Math.max(4, birds())));
    showScore();
  }

  function sing(i: number, ms: number) {
    play([BIRDS[i].note], Math.max(0.2, ms / 1000));
    buttons[i].classList.add('sing');
    return wait(ms).then(() => buttons[i].classList.remove('sing'));
  }

  async function perform() {
    const mine = game;
    turn = 'listen';
    at = 0;
    show('Listen and watch');
    say('Listen');
    const ms = Math.max(260, 560 - song.length * 22);
    await wait(700);
    for (const i of song) {
      // Hold on while a pop-up is open or the page is out of sight.
      while (popupOpen() || document.hidden) await wait(200);
      if (mine !== game) return;
      say(BIRDS[i].name);
      await sing(i, ms);
      await wait(ms * 0.35);
    }
    if (mine !== game) return;
    turn = 'yours';
    show('Your turn!');
    say('Your turn');
  }

  function longer() {
    let next = 0;
    do next = Math.floor(Math.random() * birds());
    while (next === song.at(-1) && next === song.at(-2));
    song.push(next);
    return perform();
  }

  function reset() {
    game++;
    song = [Math.floor(Math.random() * 4)];
    hearts = 3;
    void longer();
  }

  function tap(i: number) {
    if (popupOpen() || turn === 'listen' || turn === 'over') return;
    if (turn === 'start') {
      void sing(i, 250);
      return reset();
    }
    if (i === song[at]) {
      void sing(i, 220);
      at++;
      show('Your turn!');
      if (at < song.length) return;
      if (song.length > best) store.set('echo:best', (best = song.length));
      turn = 'listen';
      show('Lovely singing!');
      const mine = game;
      void wait(800).then(() => (mine === game ? longer() : undefined));
      return;
    }
    hearts--;
    play([200, 170], 0.18, 'sine');
    const right = buttons[song[at]];
    if (hearts > 0) {
      turn = 'listen';
      show('Not quite. Listen again');
      say('Not quite. Listen again.');
      const mine = game;
      void wait(1100).then(() => (mine === game ? perform() : undefined));
      return;
    }
    turn = 'over';
    show('The birds are off to bed');
    right.classList.add('sing');
    setTimeout(() => {
      right.classList.remove('sing');
      const got = song.length - 1;
      popup(got >= best && got > 1 ? 'Your best yet!' : 'Time for a rest!', [
        got > 1 ? `You sang a song of ${plural(got, 'note')}. Your best is ${best}.` : 'Watch which birds light up, then tap them in the same order.',
      ], [{ label: 'Sing again', run: reset }, goHome]);
    }, 1300);
  }

  onKeys((key) => {
    const shown = buttons.filter((b) => !b.hidden);
    const now = shown.indexOf(document.activeElement as HTMLButtonElement);
    const move = { left: -1, right: 1, up: -3, down: 3 }[key] ?? 0;
    (now < 0 ? shown[0] : shown[now + move])?.focus();
  });
  addEventListener('keydown', (e) => {
    const n = Number(e.key);
    if (n >= 1 && n <= 6 && !e.repeat && !buttons[n - 1].hidden) tap(n - 1);
  });
  $('#howto').textContent = 'Watch which birds sing, then tap them in the same order. The number keys work too.';
  show('Tap a bird to start');
}
