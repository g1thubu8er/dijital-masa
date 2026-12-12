// Hizmet çalışanı: yalnız uygulama kabuğu (aynı kökendeki HTML/CSS/JS/simge). Önce ağ, ağ yoksa
// son başarılı kopya. API verisi burada değil, api.js'te önbelleğe alınır: başka kökene (tünel)
// giden isteklere hizmet çalışanı hiç karışmaz, bir tarayıcı kısıtı uygulamayı kilitleyemez.

const ONBELLEK = 'dijital-masa-kabuk-3';
// Röle, bilgisayar kapalı/uyuyorsa ağ hatası değil 503/504 yanıtı verir (X-Masa-Cevrimdisi): bu da "ağ yok" sayılır.
// Önbelleği olan sayfa için ağ beklemesi sınırlıdır; uyuyan bilgisayarın rölesi isteği 30 sn tutabilir.
const AG_SURESI_MS = 6_000;
const ulasilamaz = (y) => (y.status >= 502 && y.status <= 504) || y.headers.get('X-Masa-Cevrimdisi') === '1';

async function agdan(istek, sinirli) {
  if (!sinirli) return fetch(istek);
  const denetci = new AbortController();
  const zaman = setTimeout(() => denetci.abort(), AG_SURESI_MS);
  try {
    return await fetch(istek, { signal: denetci.signal });
  } finally {
    clearTimeout(zaman);
  }
}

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
    const kayitli = await caches.match(istek, { ignoreSearch: true });
    let cevrimdisi = null; // röle yanıtı: önbellek de yoksa kullanıcıya bu gösterilir
    let hata = null;
    try {
      const yanit = await agdan(istek, Boolean(kayitli));
      if (!ulasilamaz(yanit)) {
        if (yanit.ok && yanit.type === 'basic') {
          const kopya = yanit.clone();
          olay.waitUntil(caches.open(ONBELLEK).then((c) => c.put(istek, kopya)));
        }
        return yanit;
      }
      cevrimdisi = yanit;
    } catch (e) {
      hata = e; // ağ yok ya da süre doldu
    }
    if (kayitli) return kayitli;
    if (cevrimdisi) return cevrimdisi;
    throw hata;
  })());
});
