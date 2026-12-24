---
name: change-site
description: Change a Carapace site that is already built. Use when the person asks to edit text, add or remove a page, change the navigation, swap an image or adjust colours, and content/site.json has "setup": false.
---

# Change the site

The person is probably not a developer. Keep every message short and plain.

## 1. Check you can save your work

Run `git push --dry-run origin HEAD:refs/heads/access-check`. Nothing is pushed.

If it is refused, stop and say only this:

> Before I change anything, GitHub needs to let me save changes to your site. Open https://github.com/apps/claude/installations/new, choose "Only select repositories", pick this site's repository, and tell me when it's done.

## 2. Understand the change

Read the pages involved first. If the request is clear, do it. If it is not, ask one question, with a suggested answer they can accept by saying "yes".

## 3. Make the change

Follow "What you may change" and "Rules for content" in `AGENTS.md`. Keep the change as small as the request. If it needs anything outside `content/`, say so in one sentence before you do it.

## 4. Check the build

Run `npm run build`. Fix anything that fails and run it again.

## 5. Hand over

Push your branch (never `main`). Then tell them:

- What changed, in one or two sentences.
- "Click **Create PR** to see a preview. Nothing goes live until you click **Merge** on GitHub."

Do not merge it yourself. Wait for the preview link, give it to the person, and let them click Merge. If the preview build failed, fix that first.

## Done when

`npm run build` passes, the branch is pushed, and the person knows their next click.
