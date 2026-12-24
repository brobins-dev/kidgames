# Carapace starter

A website you build and change by asking an AI agent. No terminal needed.

> Preview. Carapace v2 is in development; see [carapace-cms](https://github.com/Mike-pw/carapace-cms).

## Start here

The easiest way is to let Claude walk you through it: [carapace-cms.com/get-started](https://carapace-cms.com/get-started/).

Or do it by hand:

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Mike-pw/carapace-starter)

1. **Click the button.** Cloudflare copies this starter into your own GitHub account and puts it online. Change the name if you like, click Deploy, ignore the rest. You need a free Cloudflare account and a free GitHub account.
2. **Open your new site.** It shows the next two steps: let Claude change the site, then **Build it with Claude**.
3. **Tell Claude what your site is for.** It asks a few questions, builds your pages and gives you a preview link. When you're happy, you click Merge and it's live.

## Next: build your site

Already deployed? Open your site's address and click **Build it with Claude**, or open [Claude Code on the web](https://claude.ai/code), choose this repository and say: "Build my website. Follow the build-site skill in this repo. My site is for: …"

## What's in here

| Path | What |
| --- | --- |
| `content/` | Your pages (`.mdoc` files) and `site.json` (name, navigation) |
| `src/` | The layout, one stylesheet and the page route |
| `public/_headers` | Security headers, including a strict Content Security Policy |
| `AGENTS.md`, `.claude/` | Instructions and skills for AI agents |
| `wrangler.jsonc` | Cloudflare settings: a static site, no server code |

## Working locally (optional)

```bash
npm install
npm run dev
```

Requires Node 22.23.4 or later.

## Licence

MIT
