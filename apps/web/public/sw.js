/*
 * Shows the waiting room (/wake/) when the free server is asleep, to people who have been here before.
 * It only looks at page loads. Everything else goes to the network untouched.
 */
const CACHE = 'recess-wake';
const FILES = ['index.html', 'wake.css', 'wake.js', 'lettering.woff2', 'text.woff2', 'favicon.svg'].map((f) => `/wake/${f}`);
const PATIENCE = 4000;

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (FILES.includes(url.pathname)) {
    e.respondWith(caches.match(url.pathname).then((hit) => hit || fetch(e.request)));
    return;
  }
  if (e.request.mode !== 'navigate' || url.pathname.startsWith('/api/')) return;
  e.respondWith(page(e.request, url));
});

async function page(request, url) {
  const cache = await caches.open(CACHE);
  const at = await cache.match('/wake/awake-at');
  // The server answered a moment ago: just load.
  if (at && Date.now() - Number(await at.text()) < 90_000) return fetch(request);
  const wake = () => Response.redirect(`/wake/index.html?to=${encodeURIComponent(url.pathname + url.search)}`, 302);
  const load = fetch(request).then((r) => (r.headers.get('x-recess') || r.type === 'opaqueredirect' ? r : wake()), wake);
  return Promise.race([load, new Promise((ok) => setTimeout(() => ok(wake()), PATIENCE))]);
}
