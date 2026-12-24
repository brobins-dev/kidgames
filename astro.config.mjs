// @ts-check
import { defineConfig } from 'astro/config';
import markdoc from '@astrojs/markdoc';
import makeServiceWorker from './src/lib/make-sw.mjs';

export default defineConfig({
  integrations: [markdoc(), makeServiceWorker()],
  // One real CSS file, no inline <style>, so the strict CSP in public/_headers holds.
  build: { inlineStylesheets: 'never' },
  // The same goes for scripts: always real files, never inline.
  vite: { build: { assetsInlineLimit: 0 } },
});
