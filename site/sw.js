// Hizmet çalışanı: yalnız uygulama kabuğu (aynı kökendeki HTML/CSS/JS/simge). Önce ağ, ağ yoksa
// son başarılı kopya. API verisi burada değil, api.js'te önbelleğe alınır: başka kökene (tünel)
// giden isteklere hizmet çalışanı hiç karışmaz, bir tarayıcı kısıtı uygulamayı kilitleyemez.

const ONBELLEK = 'dijital-masa-kabuk-35';
// Röle, bilgisayar kapalı/uyuyorsa ağ hatası değil 503/504 yanıtı verir (X-Masa-Cevrimdisi): bu da "ağ yok" sayılır.
// Önbelleği olan sayfa için ağ beklemesi sınırlıdır; uyuyan bilgisayarın rölesi isteği 30 sn tutabilir.
const AG_SURESI_MS = 6_000;
// ignoreVary: uzak kapı 'Vary: Origin' yollar; modül ve yazı tipi istekleri Origin taşır, önbelleğe alınanlar taşımaz.
// Yok sayılmazsa dosya önbellekte olduğu halde bulunamaz ve uygulama bilgisayar kapalıyken açılmaz.
const ESLESME = { ignoreSearch: true, ignoreVary: true };
const ulasilamaz = (y) => (y.status >= 502 && y.status <= 504) || y.headers.get('X-Masa-Cevrimdisi') === '1';

async function agdan(istek, sinirli) {
  // no-cache: GitHub Pages dosyaları 10 dk tarayıcı önbelleğinde tutturur; sunucuya sorulmazsa eski dosya yeniymiş gibi saklanır
  if (!sinirli) return fetch(istek, { cache: 'no-cache' });
  const denetci = new AbortController();
  const zaman = setTimeout(() => denetci.abort(), AG_SURESI_MS);
  try {
    return await fetch(istek, { signal: denetci.signal, cache: 'no-cache' });
  } finally {
    clearTimeout(zaman);
  }
}

// Paylaş menüsü hedefi (manifest share_target): telefonda bir dosya "Dijital Masa"ya gönderilince tarayıcı buraya
// POST eder. Dosyalar IndexedDB'deki gelen kutusuna yazılır (js/gelen.js okur); uygulama ?gelen ile açılır.
// Şema ve ad gelen.js ile aynı olmalı.
const GELEN_VT = 'dijital-masa-gelen';
const GELEN_DEPO = 'dosyalar';
const GELEN_AZAMI = 30; // tek paylaşımda en çok dosya
const PAYLAS_YOLU = new URL('_paylas', self.registration.scope).pathname;

function gelenAc() {
  return new Promise((coz, reddet) => {
    const istek = indexedDB.open(GELEN_VT, 1);
    istek.onupgradeneeded = () => {
      if (!istek.result.objectStoreNames.contains(GELEN_DEPO)) istek.result.createObjectStore(GELEN_DEPO, { keyPath: 'id', autoIncrement: true });
    };
    istek.onsuccess = () => coz(istek.result);
    istek.onerror = () => reddet(istek.error);
  });
}

async function gelenYaz(dosyalar) {
  const vt = await gelenAc();
  try {
    await new Promise((coz, reddet) => {
      const islem = vt.transaction(GELEN_DEPO, 'readwrite');
      for (const d of dosyalar) islem.objectStore(GELEN_DEPO).add({ ad: d.name, tur: d.type, boyut: d.size, zaman: Date.now(), dosya: d });
      islem.oncomplete = coz;
      islem.onerror = () => reddet(islem.error);
      islem.onabort = () => reddet(islem.error);
    });
  } finally {
    vt.close();
  }
}

async function paylasimiAl(istek) {
  try {
    const form = await istek.formData();
    const dosyalar = form.getAll('dosyalar').filter((d) => d instanceof File && d.size > 0).slice(0, GELEN_AZAMI);
    if (dosyalar.length) await gelenYaz(dosyalar);
  } catch (hata) {
    console.warn('Paylaşılan dosyalar alınamadı', hata);
  }
  return Response.redirect(new URL('./?gelen=1', self.registration.scope).href, 303);
}

// Web Push (telefona hatırlatma bildirimi): röle vakti gelince şifreli bir yük yollar; userVisibleOnly gereği
// her push'ta bir bildirim gösterilir. Yük: {id, b: başlık, g: metin}.
self.addEventListener('push', (olay) => {
  let yuk = {};
  try {
    yuk = olay.data ? olay.data.json() : {};
  } catch { /* yük çözülemedi: genel bildirim */ }
  olay.waitUntil(self.registration.showNotification(yuk.b || 'Dijital Masa', {
    body: yuk.g || 'Hatırlatma',
    tag: yuk.id || 'hatirlatma',
    lang: 'tr',
    icon: 'simge/simge-192.png',
    badge: 'simge/simge-192.png',
    data: { adres: './#/takvim' },
  }));
});

self.addEventListener('notificationclick', (olay) => {
  olay.notification.close();
  const hedef = new URL(olay.notification.data?.adres || './', self.registration.scope).href;
  olay.waitUntil((async () => {
    const pencereler = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const acik = pencereler.find((p) => p.url.startsWith(self.registration.scope));
    if (acik) {
      await acik.focus();
      if ('navigate' in acik) await acik.navigate(hedef).catch(() => {});
    } else {
      await self.clients.openWindow(hedef);
    }
  })());
});

// Sayfanın yüklediği dosyalardan önbellekte olmayanları tamamlar (uygulama.js, kabuguSakla).
self.addEventListener('message', (olay) => {
  if (olay.data?.tur !== 'kabuk' || !Array.isArray(olay.data.adresler)) return;
  olay.waitUntil((async () => {
    const kutu = await caches.open(ONBELLEK);
    for (const ham of new Set(olay.data.adresler)) {
      const adres = new URL(ham, self.registration.scope);
      if (!adres.href.startsWith(self.registration.scope) || adres.pathname.includes('/api/') || adres.pathname.endsWith('.apk')) continue;
      if (!(await kutu.match(adres.href, ESLESME))) await kutu.add(adres.href).catch(() => {});
    }
  })());
});

// Sürüm geçişi: eski kabuktaki dosyaların yenileri kurulumda indirilir. Biri bile indirilemezse kurulum başarısız olur,
// eski sürüm bütün halde kalır ve sonraki açılışta yeniden denenir (yarısı eski yarısı yeni uygulama açılmaz).
const KABUK_ONEKI = 'dijital-masa-kabuk-';
const eskiKabuklar = async () => (await caches.keys()).filter((ad) => ad.startsWith(KABUK_ONEKI) && ad !== ONBELLEK);

async function yeniKabuguIndir() {
  const adresler = new Set();
  for (const ad of await eskiKabuklar()) {
    for (const istek of await (await caches.open(ad)).keys()) adresler.add(istek.url.split(/[?#]/)[0]);
  }
  const kutu = await caches.open(ONBELLEK);
  const sira = [...adresler];
  const indir = async () => {
    for (let adres = sira.pop(); adres; adres = sira.pop()) {
      const yanit = await fetch(adres, { cache: 'reload' });
      if (yanit.ok) await kutu.put(adres, yanit);
      else if (yanit.status !== 404) throw new Error(`Yeni sürüm indirilemedi (${yanit.status}): ${adres}`); // 404: yeni sürümde yok
    }
  };
  await Promise.all(Array.from({ length: 6 }, indir));
}

self.addEventListener('install', (olay) => {
  olay.waitUntil(yeniKabuguIndir().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (olay) => {
  olay.waitUntil((async () => {
    const guncelleme = (await eskiKabuklar()).length > 0;
    for (const ad of await caches.keys()) {
      if (ad !== ONBELLEK && ad.startsWith('dijital-masa-') && ad !== 'dijital-masa-veri') await caches.delete(ad);
    }
    await self.clients.claim();
    if (!guncelleme) return;
    // Açık ekran eski dosyalarla yüklendi: yeni sürüm ikinci açılışı beklemeden, bulunduğu sayfada gelsin.
    for (const p of await self.clients.matchAll({ type: 'window' })) {
      if ('navigate' in p) p.navigate(p.url).catch(() => {}); // beklenmez: sayfanın isteği etkinleşmenin bitmesini bekler
    }
  })());
});

self.addEventListener('fetch', (olay) => {
  const istek = olay.request;
  if (istek.method === 'POST' && new URL(istek.url).pathname === PAYLAS_YOLU) {
    olay.respondWith(paylasimiAl(istek));
    return;
  }
  if (istek.method !== 'GET' || istek.headers.has('range')) return;
  const adres = new URL(istek.url);
  if (adres.origin !== self.location.origin || adres.pathname.includes('/api/') || adres.pathname.endsWith('.apk')) return;
  olay.respondWith((async () => {
    const kayitli = await caches.match(istek, ESLESME);
    const yerel = adres.hostname === '127.0.0.1' || adres.hostname === 'localhost';
    const belgeMi = yerel || istek.mode === 'navigate' || adres.pathname.endsWith('/') || adres.pathname.endsWith('.html');
    const guncelle = async () => {
      const yanit = await agdan(istek, Boolean(kayitli));
      if (!ulasilamaz(yanit)) {
        if (yanit.ok && yanit.type === 'basic') {
          const kopya = yanit.clone();
          const kutu = await caches.open(ONBELLEK);
          await kutu.put(istek, kopya);
        }
        return yanit;
      }
      return { cevrimdisi: yanit };
    };
    // Statik dosyalar (JS/CSS/yazı tipi/simge): önbellekte varsa anında aç, arkada tazele (stale-while-revalidate).
    if (kayitli && !belgeMi) {
      olay.waitUntil(guncelle().catch(() => {}));
      return kayitli;
    }
    let cevrimdisi = null; // röle yanıtı: önbellek de yoksa kullanıcıya bu gösterilir
    let hata = null;
    try {
      const sonuc = await guncelle();
      if (sonuc instanceof Response) return sonuc;
      cevrimdisi = sonuc.cevrimdisi;
    } catch (e) {
      hata = e; // ağ yok ya da süre doldu
    }
    if (kayitli) return kayitli;
    if (cevrimdisi) return cevrimdisi;
    throw hata;
  })());
});
