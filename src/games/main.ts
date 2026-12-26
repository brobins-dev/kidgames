import { $, setupSoundButton } from './shared';

const starters: Record<string, () => Promise<{ default: (root: HTMLElement) => void }>> = {
  'puddle-hopper': () => import('./puddle-hopper'),
  'lantern-path': () => import('./lantern-path'),
  'number-orchard': () => import('./number-orchard'),
  'comet-courier': () => import('./comet-courier'),
  'burrow-builders': () => import('./burrow-builders'),
  'echo-lights': () => import('./echo-lights'),
  'word-garden': () => import('./word-garden'),
  'marble-meadow': () => import('./marble-meadow'),
  'tidy-tides': () => import('./tidy-tides'),
  'pixel-patch': () => import('./pixel-patch'),
  'castle-chess': () => import('./castle-chess'),
  'rhythm-road': () => import('./rhythm-road'),
  'painted-planet': () => import('./painted-planet'),
  'waterslide-whoosh': () => import('./waterslide-whoosh'),
};
const root = $('#game');
setupSoundButton();
starters[root.dataset.game!]().then((game) => game.default(root));
