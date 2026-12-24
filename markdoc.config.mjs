import { defineMarkdocConfig } from '@astrojs/markdoc/config';

// The layout owns the page landmarks, so content isn't wrapped in <article>.
export default defineMarkdocConfig({
  nodes: {
    document: { render: null },
  },
});
