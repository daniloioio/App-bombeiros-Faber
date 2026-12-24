const CACHE = 'brigada-v20';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'modulos.js', 'manifest.json', 'icone-192.png'])));
  self.skipWaiting();
});
// Tenta a rede primeiro; sem sinal, usa a cópia salva (inclusive com ?id=)
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (/\.(mp4|webm)$/i.test(url.pathname)) return;   // vídeo usa pedidos parciais: o navegador cuida sozinho
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (r.ok) {
      const copia = r.clone();
      caches.open(CACHE).then(c => c.put(url.pathname, copia));
    }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
