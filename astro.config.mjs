// @ts-check
import { defineConfig } from 'astro/config';
import markdoc from '@astrojs/markdoc';

export default defineConfig({
  integrations: [markdoc()],
  // One real CSS file, no inline <style>, so the strict CSP in public/_headers holds.
  build: { inlineStylesheets: 'never' },
});
