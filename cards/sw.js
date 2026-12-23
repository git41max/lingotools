/* Service worker de English in Use — GERADO por publicar.py a partir de tools/sw.js.
   Não edite a cópia que fica na pasta do app.

   - A página: rede primeiro (pega a versão nova quando há internet) e, sem
     rede ou com rede muito lenta, a cópia guardada.
   - Ícones e manifest: cópia guardada primeiro.
   - Fontes do Google: guardadas na primeira visita em que este service worker
     já estiver ativo; sem elas, valem as do sistema.
   - Todo o resto (YouTube, blob: dos arquivos escolhidos) não passa por aqui. */

const PREFIX = 'cards-';
const CACHE = PREFIX + '05eece1b60';
const FONTS = PREFIX + 'fontes';
const SHELL = ['./index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const NETWORK_TIMEOUT = 4000;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 'reload' ignora o cache HTTP: o GitHub Pages deixa a versão antiga valer por 10 min.
    await cache.addAll(SHELL.map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

// Os apps do lingotools dividem o mesmo domínio: cada um só apaga os próprios caches.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE && k !== FONTS).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') return page(event);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return event.respondWith(cacheFirst(req, FONTS, true));
  if (url.origin === self.location.origin) return event.respondWith(cacheFirst(req, CACHE, false));
});

function page(event) {
  const network = (async () => {
    // 'no-cache' confere com o servidor: sem isso, viria a página antiga do cache HTTP.
    const res = await fetch(event.request, { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const copy = res.clone();
    const cache = await caches.open(CACHE);
    await cache.put('./index.html', copy);
    return res;
  })();
  const timeout = new Promise((_, reject) => setTimeout(reject, NETWORK_TIMEOUT, new Error('timeout')));
  event.waitUntil(network.catch(() => {}));   // mesmo que o tempo se esgote, a versão nova fica guardada
  event.respondWith((async () => {
    try {
      return await Promise.race([network, timeout]);
    } catch (e) {
      const cache = await caches.open(CACHE);
      return (await cache.match('./index.html')) || network.catch(() => Response.error());
    }
  })());
}

async function cacheFirst(req, name, store) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (store && (res.ok || res.type === 'opaque')) await cache.put(req, res.clone());
  return res;
}
