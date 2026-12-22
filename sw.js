// Aplicación familiar y avisos del dispositivo.
const FAMILY_CACHE = 'casa-en-orden-shell';
const FAMILY_FILES = ['ajustes.js','familia.js','premios.js','experiencia.js','interfaz.js','version-ui.js'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(FAMILY_CACHE);
    const response = await fetch('./version.json', {cache:'no-store'});
    if (!response.ok) throw new Error('No se pudo cargar la versión.');
    const release = await response.clone().json();
    await cache.put('./version.json',response);
    await cache.addAll(['./','./index.html','./datos.js','./manifest.json','./interfaz.css?v=' + encodeURIComponent(release.version),'./icon-192.png','./icon-512.png',
      ...FAMILY_FILES.map(f => './' + f + '?v=' + encodeURIComponent(release.version))]);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate' || url.pathname.endsWith('/version.json') || url.pathname.endsWith('/datos.js')) {
    event.respondWith((async () => {
      const cache = await caches.open(FAMILY_CACHE);
      try {
        const response = await fetch(request, {cache:'no-store'});
        if (response.ok) {
          const key = request.mode === 'navigate' ? './index.html' : url.pathname.endsWith('/version.json') ? './version.json' : './datos.js';
          await cache.put(key,response.clone());
        }
        return response;
      } catch (e) {
        const key = request.mode === 'navigate' ? './index.html' : url.pathname.endsWith('/version.json') ? './version.json' : './datos.js';
        return (await cache.match(key)) || Response.error();
      }
    })());
  } else if ((FAMILY_FILES.some(f => url.pathname.endsWith('/' + f)) || url.pathname.endsWith('/interfaz.css')) && url.searchParams.has('v')) {
    event.respondWith((async () => {
      const cache = await caches.open(FAMILY_CACHE), saved = await cache.match(request);
      if (saved) return saved;
      const response = await fetch(request);
      if (response.ok) await cache.put(request,response.clone());
      return response;
    })());
  }
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  if (event.action === 'snooze') return;
  const targetUrl = new URL(event.notification.data?.url || './', self.location.href).href;
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients => {
    for (const client of clients) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        client.navigate(targetUrl); return client.focus();
      }
    }
    return self.clients.openWindow(targetUrl);
  }));
});
