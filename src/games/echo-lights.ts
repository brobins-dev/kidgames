import { $, el, goHome, hearts as heartRow, hud, onKeys, play, plural, popup, popupOpen, say, shape, store } from './shared';

/** The four lights. Each has its own shape and note as well as its colour, so nobody has to rely on colour alone. */
const LIGHTS = [
  { name: 'Blue moon', colour: 'blue', note: 392, mark: 'M60 14A37 37 0 1 0 87 64A30 30 0 0 1 60 14Z' },
  { name: 'Yellow star', colour: 'yellow', note: 523, mark: 'M50 10L62 36L90 39L69 58L75 86L50 72L25 86L31 58L10 39L38 36Z' },
  { name: 'Red heart', colour: 'red', note: 659, mark: 'M50 86C10 58 8 40 12 29C18 12 42 12 50 32C58 12 82 12 88 29C92 40 90 58 50 86Z' },
  { name: 'Green clover', colour: 'green', note: 784, mark: 'M50 50C30 46 28 14 44 14Q50 14 50 20Q50 14 56 14C72 14 70 46 50 50C54 30 86 28 86 44Q86 50 80 50Q86 50 86 56C86 72 54 70 50 50C70 54 72 86 56 86Q50 86 50 80Q50 86 44 86C28 86 30 54 50 50C46 70 14 72 14 56Q14 50 20 50Q14 50 14 44C14 28 46 30 50 50Z' },
];
const MOST_PLAYERS = 6;
const FIRST = 2; // how many lights the first pattern has
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export default function start(root: HTMLElement) {
  let pattern: number[] = [];
  let at = 0;
  let turn: 'menu' | 'watch' | 'yours' | 'wait' = 'menu';
  let game = 0; // goes up whenever a game starts or stops, so an old one knows to give up
  // Solo
  let hearts = 3;
  let best = store.get('echo:best', 0);
  // Pass It: who is still in, and whose go it is
  let players: boolean[] = [];
  let now = 0;
  let opener = 0;
  let longest = 0;

  // ---- what's on the screen
  const stage = el('div', 'stage');
  const sign = el('p', 'sign');
  const queue = el('ol', 'players');
  queue.setAttribute('aria-label', 'Players');
  const area = el('div', 'pads-area');
  const pads = el('div', 'pads');
  const tools = el('div', 'tools');
  const change = el('button', 'plain', 'Change game');
  const curtain = el('div', 'curtain');
  const buttons = LIGHTS.map((light, i) => {
    const pad = el('button', `pad ${light.colour}`);
    pad.setAttribute('aria-label', light.name);
    pad.append(shape('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, shape('path', { d: light.mark })));
    // Answer the moment a finger lands. A click with no pointer behind it is Space or Enter.
    pad.addEventListener('pointerdown', (e) => !e.button && tap(i));
    pad.addEventListener('click', (e) => e.detail === 0 && tap(i));
    pads.append(pad);
    return pad;
  });
  const hub = el('div', 'hub');
  const count = el('b');
  const ring = shape('circle', { cx: 50, cy: 50, r: 44, pathLength: 100, class: 'done' });
  hub.setAttribute('aria-hidden', 'true');
  hub.append(shape('svg', { viewBox: '0 0 100 100' }, shape('circle', { cx: 50, cy: 50, r: 44 }), ring), count, el('small', '', 'lights'));
  pads.append(hub);
  area.append(pads);
  tools.append(change);
  stage.append(sign, queue, area, tools);
  root.append(stage, curtain);
  change.addEventListener('click', menu);

  const left = () => players.filter(Boolean).length;
  function show(text: string) {
    sign.textContent = text;
    root.dataset.turn = turn;
    count.textContent = String(pattern.length);
    ring.setAttribute('stroke-dasharray', `${turn === 'yours' && pattern.length ? (at / pattern.length) * 100 : 0} 200`);
    queue.hidden = !players.length;
    queue.replaceChildren(...players.map((still, i) => {
      const badge = el('li', !still ? 'out' : i === now ? 'now' : '');
      badge.append(el('span', 'hidden-text', 'Player '), String(i + 1), el('span', 'hidden-text', !still ? ', out' : i === now ? ', playing now' : ''));
      return badge;
    }));
    if (players.length) hud(`${left()} of ${players.length} still in`, `Longest ${longest}`);
    else if (turn === 'menu') hud(`Best ${best}`);
    else hud(heartRow(hearts), `Best ${best}`);
  }

  /** A message over the game, with big buttons. */
  function card(title: string, body: (string | Node)[], choices: Node[], focus = true) {
    const box = el('div', 'card');
    box.append(el('h2', '', title), ...body.map((b) => (typeof b === 'string' ? el('p', '', b) : b)), ...choices);
    curtain.replaceChildren(box);
    curtain.hidden = false;
    stage.inert = true;
    if (focus) $('button', box).focus();
  }
  function uncover() {
    curtain.hidden = true;
    stage.inert = false;
  }

  // ---- lights
  const fading = buttons.map(() => 0);
  function light(i: number, ms: number, sound = true) {
    const pad = buttons[i];
    clearTimeout(fading[i]);
    pad.classList.remove('lit');
    void pad.offsetWidth; // so the same light twice in a row still blinks
    pad.classList.add('lit');
    root.dataset.lit = LIGHTS[i].colour;
    fading[i] = window.setTimeout(() => {
      pad.classList.remove('lit');
      if (root.dataset.lit === LIGHTS[i].colour) delete root.dataset.lit;
    }, ms);
    if (!sound) return;
    play([LIGHTS[i].note], Math.max(0.28, ms / 1000));
    play([LIGHTS[i].note * 2], Math.max(0.2, ms / 1600), 'sine');
  }
  /** Wait, and say whether the same game is still going. Time stops for pop-ups and when the page is out of sight. */
  async function pause(ms: number) {
    const mine = game;
    await wait(ms);
    while (popupOpen() || document.hidden) await wait(200);
    return mine === game;
  }

  // ---- the pattern
  function longer() {
    let next = 0;
    do next = Math.floor(Math.random() * 4);
    while (next === pattern.at(-1) && next === pattern.at(-2));
    pattern.push(next);
  }
  function fresh(lights: number) {
    pattern = [];
    while (pattern.length < lights) longer();
  }

  async function perform() {
    turn = 'watch';
    at = 0;
    show('Watch the lights');
    say('Watch the lights');
    const ms = Math.max(260, 560 - pattern.length * 22);
    if (!(await pause(800))) return;
    for (const i of pattern) {
      say(LIGHTS[i].name);
      light(i, ms);
      if (!(await pause(ms * 1.35))) return;
    }
    turn = 'yours';
    show(players.length ? `Player ${now + 1}, your turn!` : 'Your turn!');
    say(sign.textContent!);
  }

  function tap(i: number) {
    if (turn !== 'yours' || popupOpen()) return;
    if (i !== pattern[at]) return void (players.length ? outOfIt() : slip());
    light(i, 240);
    at++;
    show(sign.textContent!);
    if (at === pattern.length) void gotIt();
  }

  async function gotIt() {
    turn = 'wait';
    show('You got it!');
    say('You got it!');
    if (players.length) longest = Math.max(longest, pattern.length);
    else if (pattern.length > best) store.set('echo:best', (best = pattern.length));
    if (!(await pause(420))) return;
    play([523, 659, 784, 1047], 0.11);
    if (!calm.matches) for (const i of [0, 1, 3, 2]) {
      light(i, 110, false);
      if (!(await pause(90))) return;
    }
    if (!(await pause(500))) return;
    longer();
    if (!players.length) return perform();
    const who = now + 1;
    next();
    handOver(`Player ${who} got it!`);
  }

  /** Buzz, and blink the light it should have been. */
  async function miss(text: string) {
    turn = 'wait';
    show(text);
    say(text);
    play([200, 170], 0.18, 'sine');
    const right = pattern[at];
    if (!(await pause(450))) return false;
    for (let k = 0; k < 3; k++) {
      light(right, 260, k === 0);
      if (!(await pause(420))) return false;
    }
    return pause(350);
  }
  const answer = () => `It was the ${LIGHTS[pattern[at]].name.toLowerCase()}`;

  // ---- Solo
  let before = 0;
  function solo() {
    game++;
    players = [];
    hearts = 3;
    before = best;
    fresh(FIRST);
    uncover();
    void perform();
  }
  async function slip() {
    hearts--;
    if (hearts > 0) {
      if (await miss(answer())) void perform();
      return;
    }
    if (!(await miss(answer()))) return;
    const got = pattern.length - 1;
    popup(got > before && got > 1 ? 'Your best yet!' : 'Good game!', [
      got > 1 ? `You copied ${plural(got, 'light')} in a row. Your best is ${best}.` : 'Watch which lights come on, then tap them in the same order.',
    ], [{ label: 'Play again', run: solo }, { label: 'Change game', run: menu }, goHome]);
  }

  // ---- Pass It
  function next() {
    do now = (now + 1) % players.length;
    while (!players[now]);
  }
  function passIt(many: number, first: number) {
    game++;
    store.set('echo:players', many);
    players = Array(many).fill(true);
    now = opener = first % many;
    longest = 0;
    fresh(FIRST);
    handOver('');
  }
  function handOver(news: string) {
    turn = 'wait';
    at = 0;
    show('Pass it!');
    const ready = el('button', 'big', 'I’m ready');
    ready.addEventListener('click', () => {
      uncover();
      void perform();
    });
    const title = news ? `Pass it to Player ${now + 1}!` : `Player ${now + 1} goes first`;
    const badge = el('div', 'badge', String(now + 1));
    badge.setAttribute('aria-hidden', 'true');
    // Hands swap over here, so a last quick tap mustn't press the button.
    ready.disabled = true;
    card(title, [badge, ...(news ? [news] : []), `Next up: ${plural(pattern.length, 'light')}`], [ready], false);
    say(`${news} ${title}`);
    if (news) play([784, 523, 784, 1047], 0.14);
    const mine = game;
    setTimeout(() => {
      if (mine !== game) return;
      ready.disabled = false;
      ready.focus();
    }, 600);
  }
  async function outOfIt() {
    players[now] = false;
    if (!(await miss(answer()))) return;
    const who = now + 1;
    next();
    if (left() > 1) {
      // Everyone has seen this pattern, so the rest get a new one, half as long.
      fresh(Math.max(FIRST, Math.floor(pattern.length / 2)));
      return handOver(`Player ${who} is out. Here’s a new pattern.`);
    }
    play([523, 659, 784, 1047, 1319], 0.16);
    show(`Player ${now + 1} wins!`);
    const badge = el('div', 'badge win', String(now + 1));
    badge.setAttribute('aria-hidden', 'true');
    const many = players.length;
    popup(`Player ${now + 1} wins!`, [badge, longest ? `The longest pattern was ${plural(longest, 'light')}.` : 'What a quick one!'], [
      { label: 'Play again', run: () => passIt(many, opener + 1) }, // someone else goes first
      { label: 'Change game', run: menu },
      goHome,
    ]);
  }

  // ---- the menu
  const pick = (className: string, title: string, note: string, run: () => void, ...people: number[]) => {
    const b = el('button', className);
    const heads = shape('svg', { viewBox: '0 0 100 60', 'aria-hidden': 'true' }, ...people.flatMap((x) => [
      shape('path', { d: `M${x - 20} 58a20 21 0 0 1 40 0Z` }), shape('circle', { cx: x, cy: 21, r: 13 }),
    ]));
    b.append(heads, el('strong', '', title), el('span', '', note));
    b.addEventListener('click', run);
    return b;
  };
  function menu() {
    const first = !game++;
    turn = 'menu';
    players = [];
    pattern = [];
    at = 0;
    show('');
    const row = el('div', 'modes');
    row.append(pick('mode', 'Solo', 'Just you', solo, 50), pick('mode', 'Pass It', `2 to ${MOST_PLAYERS} players`, askPlayers, 18, 50, 82));
    card('How do you want to play?', [], [row], !first);
    void twinkle();
  }
  function askPlayers() {
    const row = el('div', 'many');
    const last = store.get('echo:players', 0);
    for (let n = 2; n <= MOST_PLAYERS; n++) {
      const b = el('button', n === last ? 'big last' : 'big', String(n));
      b.setAttribute('aria-label', `${n} players${n === last ? ', same as last time' : ''}`);
      b.addEventListener('click', () => passIt(n, 0));
      row.append(b);
    }
    const back = el('button', 'plain', 'Back');
    back.addEventListener('click', menu);
    card('How many players?', ['Copy the pattern, then pass it on. Miss a light and you’re out. The last one in wins!'], [row, back]);
  }
  /** The lights play by themselves behind the menu. */
  async function twinkle() {
    while (!calm.matches && (await pause(900))) light(Math.floor(Math.random() * 4), 520, false);
  }

  onKeys((key) => {
    // On a card, the arrows step through its buttons. In the game, they move between the lights.
    if (!curtain.hidden) {
      const all = [...curtain.querySelectorAll('button')];
      const from = all.indexOf(document.activeElement as HTMLButtonElement);
      return all[from < 0 ? 0 : Math.min(all.length - 1, Math.max(0, from + (key === 'left' || key === 'up' ? -1 : 1)))]?.focus();
    }
    const from = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const [x, y] = [from % 2, from >> 1];
    const to = from < 0 ? 0 : key === 'left' ? y * 2 : key === 'right' ? y * 2 + 1 : key === 'up' ? x : key === 'down' ? x + 2 : from;
    buttons[to].focus();
  });
  addEventListener('keydown', (e) => {
    const n = Number(e.key);
    if (n >= 1 && n <= 4 && !e.repeat && curtain.hidden) tap(n - 1);
  });
  $('#howto').textContent = 'Watch the pattern, then tap the lights in the same order. The number keys 1 to 4 work too.';
  menu();
}
