import { $, setupSoundButton } from './shared';

const starters: Record<string, () => Promise<{ default: (root: HTMLElement) => void }>> = {
  'puddle-hopper': () => import('./puddle-hopper'),
  'lantern-path': () => import('./lantern-path'),
  'number-orchard': () => import('./number-orchard'),
};
const root = $('#game');
setupSoundButton();
starters[root.dataset.game!]().then((game) => game.default(root));
