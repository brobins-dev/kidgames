# AGENTS.md

This is a Carapace site. The person you're working with is probably not a developer. Use plain words, never ask them to run a command, and explain GitHub terms ("pull request", "merge") the first time you use them.

## What you may change

| Path | Rule |
| --- | --- |
| `content/*.mdoc` | Pages. Edit and add freely. `content/about.mdoc` becomes `/about/`. |
| `content/site.json` | Site name, navigation, and the `setup` flag. |
| `src/styles/site.css` | Only the colour values in `:root` and the dark-mode block, to match their brand. |
| Everything else | Leave alone unless the person asks for something that truly needs it, and say so when you do. |

## Rules for content

1. Pages are Markdown in `.mdoc` files. No HTML, no `<script>`, no inline styles.
2. Every page needs `title` and `description` in its front matter. Descriptions are 50 to 160 characters.
3. One `# Heading` per page, then `##` and `###` in order.
4. Images go next to the page that uses them and always get real alt text: `![A physio treating a shoulder](./treatment.jpg)`.
5. Honest content. Never invent testimonials, reviews, customer names, statistics, prices, awards, team members or contact details. If you don't have a fact, ask, or leave it out and list it as an open question.
6. Every link goes somewhere real. No `#` links.
7. Check text contrast when changing colours: body text needs at least 4.5:1 against the background, in light and dark mode.

## Before you say you're done

1. Run `npm run build`. It must finish without errors.
2. Push your branch. Never push to `main`.
3. Tell the person, in plain words: what you built, what you assumed, what's still open, and that their next step is to click **Create PR**, open the preview link, and then **Merge** when they're happy.
4. Never merge a pull request yourself, even if you can click the button in their browser. Merging is the person's click, after they have opened the preview and the checks have passed. If a check failed, fix it first.
5. Never run `npm audit fix --force`. It downgrades Astro and breaks the site. If the build reports vulnerabilities, tell the person the count and leave the packages alone; fixes arrive through normal updates.

## Tasks

| The person wants | Do this |
| --- | --- |
| Their site built for the first time ("build my website") | Follow `.claude/skills/build-site/SKILL.md` |
| A change to an existing site | Follow `.claude/skills/change-site/SKILL.md` |
