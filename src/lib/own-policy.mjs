// Carapace writes a security policy into every page and checks the page against it.
// That policy needs a recent browser: an older iPad would refuse to run the games.
// This site sends its own policy in public/_headers instead. It is at least as strict
// and works in every browser, so once Carapace's check has passed, its copy comes out.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const POLICY = /<meta http-equiv="content-security-policy"[^>]*>/gi;
const SCRIPT_LIST = /<script type="importmap">\{"integrity":[^<]*<\/script>/g;

export default function ownPolicy() {
  return {
    name: 'own-policy',
    hooks: {
      'astro:build:done': ({ dir }) => {
        // Only while our own policy is there to take over.
        const root = fileURLToPath(dir);
        if (!/Content-Security-Policy: default-src 'none'; script-src 'self';/.test(readFileSync(`${root}_headers`, 'utf8'))) {
          throw new Error("public/_headers has lost its Content-Security-Policy, so Carapace's can't be taken out of the pages.");
        }
        for (const file of readdirSync(root, { recursive: true })) {
          if (!file.endsWith('.html')) continue;
          const page = readFileSync(root + file, 'utf8');
          writeFileSync(root + file, page.replace(POLICY, '').replace(SCRIPT_LIST, ''));
        }
      },
    },
  };
}
