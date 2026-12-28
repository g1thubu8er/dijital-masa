// Telefonun çevrimdışı yazma kuyruğu (IndexedDB). Bilgisayar kapalıyken yapılan her değişiklik
// buraya sırayla yazılır; bilgisayar açılınca esitle.js aynı sırayla gönderir. Fotoğraf ve ses
// kayıtları Blob olarak saklanır. Bellekteki kopya, ekranın anında güncellenmesi içindir (yerel.js).
//
// Öge: { sira, kimlik, yontem, yol, govde?, dosya?, basliklar?, ek?, zaman }
//   kimlik: X-Islem başlığı; sunucu aynı işlemi iki kez uygulamaz (yanıt yolda kaybolursa).

const VT_ADI = 'dijital-masa';
const DEPO = 'kuyruk';

let vt = null;
let liste = [];
const dosyaAdresleri = new Map(); // "kid/kat/ad" -> blob: adresi (bekleyen yüklemeler ekranda görünsün)

function istekSoz(istek) {
  return new Promise((coz, reddet) => {
    istek.onsuccess = () => coz(istek.result);
    istek.onerror = () => reddet(istek.error);
  });
}

function vtAc() {
  const istek = indexedDB.open(VT_ADI, 1);
  istek.onupgradeneeded = () => {
    if (!istek.result.objectStoreNames.contains(DEPO)) {
      istek.result.createObjectStore(DEPO, { keyPath: 'sira', autoIncrement: true });
    }
  };
  return istekSoz(istek);
}

function depo(kip) {
  return vt.transaction(DEPO, kip).objectStore(DEPO);
}

function haber() {
  window.dispatchEvent(new CustomEvent('dm:kuyruk', { detail: liste.length }));
}

function dosyaAnahtari(oge) {
  const m = oge.yol.match(/^\/api\/klasorler\/([0-9a-f]{8})\/ogeler\/([a-z]+)$/);
  return m && oge.ek?.ad ? `${m[1]}/${m[2]}/${oge.ek.ad}` : null;
}

function dosyaAdresiKaydet(oge) {
  const anahtar = oge.dosya ? dosyaAnahtari(oge) : null;
  if (anahtar && !dosyaAdresleri.has(anahtar)) dosyaAdresleri.set(anahtar, URL.createObjectURL(oge.dosya));
}

/** Açılışta bir kez: kalıcı kuyruğu belleğe alır. IndexedDB yoksa kuyruk yalnız bellekte tutulur. */
export async function kuyrukHazirla() {
  if (vt || !('indexedDB' in window)) return;
  try {
    vt = await vtAc();
    liste = (await istekSoz(depo('readonly').getAll())).sort((a, b) => a.sira - b.sira);
    liste.forEach(dosyaAdresiKaydet);
  } catch (hata) {
    vt = null;
    console.warn('Kuyruk kalıcı değil (IndexedDB açılamadı)', hata);
  }
  haber();
}

export const kuyruk = () => liste;

/** Bekleyen (henüz bilgisayara gitmemiş) yüklemenin ekranda gösterilecek adresi. */
export const bekleyenDosyaAdresi = (kid, kat, ad) => dosyaAdresleri.get(`${kid}/${kat}/${ad}`) || null;

/**
 * Aynı listeye art arda yapılan değişiklikler tek ögede toplanır (taban ilkinden kalır):
 * kuyruk kısa kalır ve bilgisayar açıldığında yalnız son hal gönderilir.
 */
function birlestirilecek(yeni) {
  if (yeni.dosya) return null;
  const son = [...liste].reverse().find((o) => o.yol === yeni.yol && o.yontem === yeni.yontem);
  if (!son || son.ucusta) return null; // şu an gönderilen ögeye eklenen değişiklik kaybolurdu
  if (yeni.yontem === 'PUT') return son;
  if (yeni.yontem === 'PATCH' && /^\/api\/klasorler\/[0-9a-f]{8}$/.test(yeni.yol) && son === liste.at(-1)) return son;
  return null;
}

export async function kuyrugaEkle(oge) {
  const eski = birlestirilecek(oge);
  if (eski) {
    if (oge.yontem === 'PUT') {
      // taban ilk ögeden: o, bilgisayarın son bilinen hali; ilk öge tabansızsa birleşik öge de öyle
      const ilkTaban = eski.govde && 'taban' in eski.govde;
      const taban = eski.govde?.taban;
      // ajanda gününün notu ve görevleri ayrı ayrı yazılır: sonraki yazma öncekini silmesin
      eski.govde = oge.yol.startsWith('/api/ajanda/') ? { ...eski.govde, ...oge.govde } : { ...oge.govde };
      if (ilkTaban) eski.govde.taban = taban;
      else delete eski.govde.taban;
    } else {
      eski.govde = { ...eski.govde, ...oge.govde };
    }
    eski.zaman = oge.zaman;
    if (vt) await istekSoz(depo('readwrite').put(eski));
  } else {
    const kayit = { ...oge };
    if (vt) kayit.sira = await istekSoz(depo('readwrite').add(kayit));
    else kayit.sira = (liste.at(-1)?.sira ?? 0) + 1;
    liste.push(kayit);
    dosyaAdresiKaydet(kayit);
  }
  haber();
}

export async function kuyruktanCikar(oge) {
  if (vt) await istekSoz(depo('readwrite').delete(oge.sira));
  liste = liste.filter((o) => o.sira !== oge.sira);
  // Ekrandaki görsel/ses hâlâ blob: adresini kullanıyor olabilir; adres sayfa kapanınca düşer.
  const anahtar = oge.dosya ? dosyaAnahtari(oge) : null;
  if (anahtar) dosyaAdresleri.delete(anahtar);
  haber();
}
