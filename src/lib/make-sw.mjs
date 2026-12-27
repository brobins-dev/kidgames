// At the end of a build, writes dist/sw.js: the list of every file to keep on
// the device, and the code that serves them when there is no internet.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SKIP = new Set(['_headers', '_redirects', 'robots.txt', '404.html', 'sw.js', 'fonts/LICENSE.txt']);
// What Carapace adds for search engines and AI tools, and two files no page here uses. Nobody needs them offline.
const EXTRA = /\.md$|^llms|^_astro\/(Analytics|Page)\./;

export default function makeServiceWorker() {
  return {
    name: 'make-service-worker',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const root = fileURLToPath(dir);
        const files = readdirSync(root, { recursive: true, withFileTypes: true })
          .filter((f) => f.isFile())
          .map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').replaceAll('//', '/').slice(root.length))
          .filter((f) => !SKIP.has(f) && !EXTRA.test(f))
          .sort();
        const hash = createHash('sha256');
        for (const f of files) hash.update(f).update(readFileSync(root + f));
        const urls = files.map((f) => '/' + f.replace(/(^|\/)index\.html$/, '$1'));
        writeFileSync(root + 'sw.js', worker(`justplay-${hash.digest('hex').slice(0, 12)}`, urls));
      },
    },
  };
}

const worker = (name, urls) => `const CACHE = ${JSON.stringify(name)};
const FILES = ${JSON.stringify(urls)};

// Files in /_astro/ get a new name whenever they change, so one that's already saved never needs downloading again.
async function keep(cache, url) {
  const saved = url.startsWith('/_astro/') && (await caches.match(url));
  const file = saved || (await fetch(new Request(url, { cache: 'reload' })));
  if (!file.ok) throw new Error(url);
  await cache.put(url, file);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(FILES.map((url) => keep(cache, url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('justplay-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Pages: the newest version if the internet answers quickly, otherwise the saved one.
async function page(request) {
  const saved = (await caches.match(request, { ignoreSearch: true })) || (await caches.match('/'));
  const fresh = fetch(request);
  if (!saved) return fresh;
  const slow = new Promise((resolve) => setTimeout(resolve, 2500, saved));
  return Promise.race([fresh.then((r) => (r.status >= 500 ? saved : r), () => saved), slow]);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  else event.respondWith(caches.match(request, { ignoreSearch: true }).then((saved) => saved || fetch(request)));
});
`;
