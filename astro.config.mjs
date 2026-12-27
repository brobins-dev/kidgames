// @ts-check
import { defineConfig } from 'astro/config';
import markdoc from '@astrojs/markdoc';
import carapace from '@carapace-cms/astro';
import ownPolicy from './src/lib/own-policy.mjs';
import makeServiceWorker from './src/lib/make-sw.mjs';

export default defineConfig({
  // Carapace checks every page. The order matters: its check first, then the last touches to the built files.
  integrations: [markdoc(), carapace({ embeds: [] }), ownPolicy(), makeServiceWorker()],
  // One real CSS file, no inline <style>, so the strict CSP in public/_headers holds.
  build: { inlineStylesheets: 'never' },
  // The same goes for scripts: always real files, never inline.
  vite: { build: { assetsInlineLimit: 0 } },
});
