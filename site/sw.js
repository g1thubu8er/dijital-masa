// Hizmet çalışanı: yalnız uygulama kabuğu (aynı kökendeki HTML/CSS/JS/simge). Önce ağ, ağ yoksa
// son başarılı kopya. API verisi burada değil, api.js'te önbelleğe alınır: başka kökene (tünel)
// giden isteklere hizmet çalışanı hiç karışmaz, bir tarayıcı kısıtı uygulamayı kilitleyemez.

const ONBELLEK = 'dijital-masa-kabuk-2';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (olay) => {
  olay.waitUntil((async () => {
    for (const ad of await caches.keys()) {
      if (ad !== ONBELLEK && ad.startsWith('dijital-masa-') && ad !== 'dijital-masa-veri') await caches.delete(ad);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (olay) => {
  const istek = olay.request;
  if (istek.method !== 'GET' || istek.headers.has('range')) return;
  const adres = new URL(istek.url);
  if (adres.origin !== self.location.origin || adres.pathname.includes('/api/')) return;
  olay.respondWith((async () => {
    try {
      const yanit = await fetch(istek);
      if (yanit.ok && yanit.type === 'basic') {
        const kopya = yanit.clone();
        olay.waitUntil(caches.open(ONBELLEK).then((c) => c.put(istek, kopya)));
      }
      return yanit;
    } catch (hata) {
      const kayitli = await caches.match(istek);
      if (kayitli) return kayitli;
      throw hata;
    }
  })());
});
