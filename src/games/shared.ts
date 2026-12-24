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

/** Play a few soft notes, one after another. */
export function play(notes: number[], length = 0.12, type: OscillatorType = 'triangle') {
  if (!soundOn) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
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

export const hud = (...items: string[]) => $('#hud').replaceChildren(...items.map((t) => el('span', '', t)));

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
/** Arrow keys, WASD, Space and Enter. Buttons keep Space and Enter for themselves. */
export function onKeys(run: (key: string) => void) {
  addEventListener('keydown', (e) => {
    const key = KEYS[e.code];
    if (!key || popupOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (key === 'go' && (e.target as Element).closest?.('button, a')) return;
    e.preventDefault();
    if (!e.repeat || key !== 'go') run(key);
  });
}
