// Things every game uses: saving on this device, sounds, pop-ups, the drawing loop.
export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;

export const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem('justplay:' + key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem('justplay:' + key, JSON.stringify(value));
    } catch {
      // Private browsing or full storage: the game still plays, it just won't remember.
    }
  },
};

let audio: AudioContext | undefined;
let soundOn = store.get('sound', true);

export const soundIsOn = () => soundOn;
/** The device's sound, woken up. Browsers only allow this after a tap or a key press. */
export function speaker() {
  try {
    audio ??= new AudioContext();
    if (audio.state !== 'running') void audio.resume().catch(() => {});
    return audio;
  } catch {
    return undefined; // no sound on this device
  }
}

/** Play a few soft notes, one after another. */
export function play(notes: number[], length = 0.12, type: OscillatorType = 'triangle') {
  if (!soundOn || !speaker()) return;
  try {
    notes.forEach((freq, i) => {
      const at = audio!.currentTime + i * length * 0.8;
      const osc = audio!.createOscillator();
      const gain = audio!.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.14, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, at + length);
      osc.connect(gain).connect(audio!.destination);
      osc.start(at);
      osc.stop(at + length);
    });
  } catch {
    // No sound on this device. Carry on.
  }
}

export function setupSoundButton() {
  const button = $<HTMLButtonElement>('#sound');
  const show = () => {
    button.setAttribute('aria-pressed', String(soundOn));
    button.setAttribute('aria-label', soundOn ? 'Sound is on' : 'Sound is off');
  };
  button.addEventListener('click', () => {
    soundOn = !soundOn;
    store.set('sound', soundOn);
    show();
    play([520, 660]);
  });
  show();
}

/** Tell screen readers what just happened. */
export const say = (text: string) => ($('#live').textContent = text);

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export const hud = (...items: string[]) => $('#hud').replaceChildren(...items.map((t) => el('span', /[♥♡]/.test(t) ? 'hearts' : '', t)));

interface Choice { label: string; run: () => void }
/** A pop-up. The first choice is the big button, and what Escape does. */
export function popup(title: string, body: (string | Node)[], choices: Choice[]) {
  const box = $<HTMLDialogElement>('#popup');
  const heading = el('h2', '', title);
  heading.id = 'popup-title';
  const row = el('div', 'choices');
  const pick = (choice?: Choice) => {
    box.close();
    choice?.run();
  };
  choices.forEach((choice, i) => {
    const button = el('button', i ? 'plain' : 'big', choice.label);
    button.addEventListener('click', () => pick(choice));
    row.append(button);
  });
  box.replaceChildren(heading, ...body.map((b) => (typeof b === 'string' ? el('p', '', b) : b)), row);
  box.oncancel = (e) => {
    e.preventDefault();
    pick(choices[0]);
  };
  if (!box.open) box.showModal();
  row.querySelector('button')?.focus();
}
export const popupOpen = () => $<HTMLDialogElement>('#popup').open;

/** A drawing area that fills its box and redraws every frame. */
export function drawingLoop(canvas: HTMLCanvasElement, frame: (ctx: CanvasRenderingContext2D, w: number, h: number, dt: number) => void) {
  const ctx = canvas.getContext('2d')!;
  let w = 0;
  let h = 0;
  let ratio = 1;
  new ResizeObserver(() => {
    ratio = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }).observe(canvas);
  let last = performance.now();
  const tick = (now: number) => {
    // After a pause (another tab, a locked screen) carry on from where we were.
    const dt = Math.min(Math.max(now - last, 0) / 1000, 1 / 30);
    last = now;
    if (w && h) {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      frame(ctx, w, h, dt);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const KEYS: Record<string, string> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'go', Enter: 'go',
};
/** Arrow keys, WASD, Space and Enter. Buttons keep Space and Enter for themselves. `held` is true while a key repeats. */
export function onKeys(run: (key: string, held: boolean) => void) {
  addEventListener('keydown', (e) => {
    const key = KEYS[e.code];
    if (!key || popupOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (key === 'go' && (e.target as Element).closest?.('button, a')) return;
    e.preventDefault();
    if (!e.repeat || key !== 'go') run(key, e.repeat);
  });
}

/** Which direction keys are being held down right now, for steering games. */
export function heldKeys() {
  const held = new Set<string>();
  addEventListener('keydown', (e) => {
    const key = KEYS[e.code];
    if (key && key !== 'go' && !popupOpen() && !e.ctrlKey && !e.metaKey && !e.altKey) {
      held.add(key);
      e.preventDefault();
    }
  });
  addEventListener('keyup', (e) => held.delete(KEYS[e.code]));
  addEventListener('blur', () => held.clear());
  return held;
}

/** The layout shared by the puzzle games: a board, with a row of buttons under it. */
export function puzzleFrame(root: HTMLElement) {
  root.classList.add('puzzle');
  const area = el('div', 'board-area');
  const board = el('div', 'board');
  const tools = el('div', 'tools');
  area.append(board);
  root.append(area, tools);
  const button = (label: string, run: () => void) => {
    const b = el('button', 'plain', label);
    b.addEventListener('click', run);
    tools.append(b);
    return b;
  };
  return { board, tools, button };
}

/** A level opens when the one before it has been finished. Anything already finished stays open. */
export const unlocked = (done: Record<string, unknown>, i: number) => i <= 0 || done[i] !== undefined || done[i - 1] !== undefined;
/** The nearest open level, counting back from this one. */
export const nearestOpen = (done: Record<string, unknown>, i: number) => {
  while (!unlocked(done, i)) i--;
  return Math.max(0, i);
};
export const padlock = () => shape('svg', { viewBox: '0 0 20 20', class: 'padlock', 'aria-hidden': 'true' }, shape('path', { d: 'M6.2 9V6.5a3.8 3.8 0 0 1 7.6 0V9', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2 }), shape('rect', { x: 3.5, y: 8.6, width: 13, height: 9.4, rx: 2.2, fill: 'currentColor' }));

export const threeStars = (got: number) => '★'.repeat(got) + '☆'.repeat(3 - got);
/** Remembers which level comes next, and which are solved (1) or solved with a star (2).
 * With `groups`, levels are listed under those names, `size` to each, and are worth one to three stars instead. */
export function levelBook(game: string, count: number, groups?: { names: string[]; size: number }) {
  const single = store.get<Record<string, number>>(`${game}:done`, {});
  const key = groups ? `${game}:stars` : `${game}:done`;
  // A star from before there were three was for the fewest turns, so it's worth all three.
  const done = groups ? store.get<Record<string, number>>(key, Object.fromEntries(Object.entries(single).map(([i, s]) => [i, s === 2 ? 3 : 1]))) : single;
  return {
    done,
    first: nearestOpen(done, Math.min(count - 1, Math.max(0, store.get(`${game}:level`, 0)))),
    open: (i: number) => store.set(`${game}:level`, i),
    solve(i: number, star: boolean | number) {
      done[i] = Math.max(done[i] ?? 0, typeof star === 'number' ? star : star ? 2 : 1);
      store.set(key, done);
      if (i < count - 1) store.set(`${game}:level`, i + 1);
    },
    pick(current: number, about: string, load: (i: number) => void) {
      if (popupOpen()) return;
      const all = el('div');
      let list = el('div', 'levels');
      if (!groups) all.append(list);
      for (let i = 0; i < count; i++) {
        if (groups && i % groups.size === 0) all.append(el('h3', '', groups.names[i / groups.size]), (list = el('div', 'levels')));
        const state = done[i] ?? 0;
        const open = unlocked(done, i);
        const b = el('button', state ? 'done' : open ? '' : 'locked', String(i + 1));
        b.disabled = !open;
        const mark = el('small', '', !open ? '' : groups ? threeStars(state) : state === 2 ? '★' : state ? '✓' : ' ');
        if (!open) mark.append(padlock());
        b.append(mark);
        b.setAttribute('aria-label', `Level ${i + 1}${!open ? ', locked' : groups ? (state ? `, ${state} of 3 stars` : '') : state === 2 ? ', star' : state ? ', solved' : ''}`);
        if (i === current) b.setAttribute('aria-current', 'true');
        b.addEventListener('click', () => {
          $<HTMLDialogElement>('#popup').close();
          load(i);
        });
        list.append(b);
      }
      const shut = !Array.from({ length: count }, (_, i) => i).every((i) => unlocked(done, i));
      popup('Pick a level', [shut ? `${about} Finish a level to unlock the next one.` : about, all], [{ label: 'Back to the game', run: () => {} }]);
      if (!groups) return;
      // It's a long list, so open it at the level being played.
      const here = $('[aria-current]', all);
      here.focus();
      here.scrollIntoView({ block: 'center' });
    },
    /** The pop-up after a level: on to the next one, or have another go. */
    won(i: number, title: string, body: (string | Node)[], load: (i: number) => void) {
      const last = i === count - 1;
      popup(title, last ? [...body, 'That was the last level. Well done!'] : body, [
        last ? { label: 'Pick a level', run: () => queueMicrotask(() => this.pick(i, 'You reached the end. Play any level again.', load)) } : { label: 'Next level', run: () => load(i + 1) },
        { label: 'Try this one again', run: () => load(i) },
      ]);
    },
  };
}

/** Lets you draw across a grid of [data-id] cells by dragging, or press one with the keyboard. */
export function paintCells(board: HTMLElement, cols: () => number, start: (id: number) => void, over: (id: number) => void) {
  let last = -1;
  const idAt = (x: number, y: number) => {
    const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-id]');
    return cell && board.contains(cell) ? Number(cell.dataset.id) : -1;
  };
  board.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    last = idAt(e.clientX, e.clientY);
    if (last >= 0) start(last);
  });
  addEventListener('pointermove', (e) => {
    if (last < 0) return;
    if (!e.buttons) return void (last = -1);
    const id = idAt(e.clientX, e.clientY);
    if (id >= 0 && id !== last) over((last = id));
  });
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => (last = -1));
  board.addEventListener('click', (e) => {
    const cell = (e.target as Element).closest<HTMLElement>('[data-id]');
    if (cell && e.detail === 0) start(Number(cell.dataset.id)); // Space or Enter
  });
  onKeys((key) => {
    const now = Number((document.activeElement as HTMLElement | null)?.dataset.id ?? -1);
    const n = cols();
    const x = now % n;
    const next = now < 0 ? 0 : key === 'left' && x ? now - 1 : key === 'right' && x < n - 1 ? now + 1 : key === 'up' ? now - n : key === 'down' ? now + n : now;
    board.querySelector<HTMLElement>(`[data-id="${next}"]`)?.focus();
  });
}

const NS = 'http://www.w3.org/2000/svg';
export function shape(tag: string, attrs: Record<string, string | number>, ...children: Node[]) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  node.append(...children);
  return node;
}

export function circle(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string | CanvasGradient) {
  oval(c, x, y, r, r, fill);
}
export function oval(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, turn = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, 7);
  c.fillStyle = fill;
  c.fill();
}
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const hearts = (n: number) => '♥'.repeat(n) + '♡'.repeat(Math.max(0, 3 - n));
export const goHome = { label: 'All games', run: () => location.assign('/') };
