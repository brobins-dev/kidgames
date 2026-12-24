---
name: build-site
description: Build a Carapace site for the first time from a short description. Use when the person says "build my website", describes what their site is for, or the site still shows the placeholder page (content/site.json has "setup": true).
---

# Build the site

The person is probably not a developer. Keep every message short and plain.

## 1. Check you can save your work

Before anything else, run `git push --dry-run origin HEAD:refs/heads/access-check`. Nothing is pushed.

If it is refused, stop and say only this:

> Before I build, GitHub needs to let me save changes to your site. Open https://github.com/apps/claude/installations/new, choose "Only select repositories", pick this site's repository, and tell me when it's done.

Then run the check again. Do not build until it passes.

## 2. Ask, one question at a time

Read what they already told you and skip any question it answers. Ask the rest one per message, each with a suggested answer they can accept by saying "yes". Stop asking if they say "you choose".

1. The name of the business or project.
2. Which pages they want (suggest: Home, About, Services or Products, Contact).
3. How people should contact them (email, phone, address, opening hours). Only what they give you goes on the site.
4. A brand colour, if they have one (suggest keeping the default blue).
5. The tone (suggest: friendly and plain).

Do not ask about anything technical.

## 3. Build

1. Set `name` and `nav` in `content/site.json`.
2. Rewrite `content/index.mdoc` as the real home page.
3. Add one `.mdoc` file per extra page in `content/`, each with `title` and `description`.
4. If they gave a brand colour, change `--accent` in `src/styles/site.css` for light and dark mode, keeping 4.5:1 contrast against the background.
5. Set `"setup": false` in `content/site.json`. That removes the "Next: build your site" box.

Follow every content rule in `AGENTS.md`. Facts come only from the person. Anything missing becomes an open question, not placeholder text.

## 4. Check the build

Run `npm run build`. Fix anything that fails and run it again.

## 5. Hand over

Push your branch (never `main`). Then tell them:

- What pages you built.
- Any defaults you chose and any open questions.
- "Click **Create PR** to see a preview of your site. A pull request is a proposed change: nothing goes live until you click **Merge** on GitHub."

Do not merge it yourself. Wait for the preview link, give it to the person, and let them click Merge. If the preview build failed, fix that first.

## Done when

`npm run build` passes, `setup` is `false`, the branch is pushed, and the person knows their next click.
