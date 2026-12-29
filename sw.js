const VERSAO = 'arm-card-v3';
const ARQ = ['./', 'index.html', 'app.js', 'fatura.js', 'manifest.webmanifest', 'lib/pdf.js', 'lib/pdf.worker.js', 'lib/mono.woff2', 'lib/display.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQ.map(a => new Request(a, { cache: 'reload' }))))));
// apaga só versões antigas deste app; outros apps no mesmo endereço ficam intactos
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('arm-card-v') && k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'atualizar') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'POST' && u.pathname.endsWith('/receber')) {
    e.respondWith((async () => {
      const f = (await e.request.formData()).get('fatura');
      if (f && f.size) await (await caches.open('arm-card-recebido')).put('fatura.pdf', new Response(f));
      return Response.redirect('./?recebido=1', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSAO).then(async c => await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' ? await c.match('index.html') : null) || fetch(e.request)));
});
