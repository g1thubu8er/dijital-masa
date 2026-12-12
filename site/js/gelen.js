// Gelen kutusu: telefonun "Paylaş" menüsünden Dijital Masa'ya gönderilen dosyalar (WhatsApp PDF'i, fotoğraf...).
// Dosyaları sw.js alır (manifest share_target) ve bu IndexedDB'ye yazar; uygulama burada okur, bir klasöre
// yükler ya da siler. Ayrı bir veritabanıdır: çevrimdışı yazma kuyruğunun (kuyruk.js) şemasına dokunmaz.
// Aynı ad ve şema sw.js'te de geçer; ikisi birlikte değişmeli.

const VT_ADI = 'dijital-masa-gelen';
const DEPO = 'dosyalar';

function sozle(istek) {
  return new Promise((coz, reddet) => {
    istek.onsuccess = () => coz(istek.result);
    istek.onerror = () => reddet(istek.error);
  });
}

function vtAc() {
  const istek = indexedDB.open(VT_ADI, 1);
  istek.onupgradeneeded = () => {
    if (!istek.result.objectStoreNames.contains(DEPO)) istek.result.createObjectStore(DEPO, { keyPath: 'id', autoIncrement: true });
  };
  return sozle(istek);
}

async function depo(kip, is) {
  if (!('indexedDB' in window)) return null;
  const vt = await vtAc();
  try {
    return await is(vt.transaction(DEPO, kip).objectStore(DEPO));
  } finally {
    vt.close();
  }
}

/** Bekleyen dosyalar, eskiden yeniye: [{id, ad, tur, boyut, zaman, dosya}] */
export async function gelenListe() {
  try {
    const liste = (await depo('readonly', (d) => sozle(d.getAll()))) || [];
    return liste.sort((a, b) => a.id - b.id);
  } catch {
    return [];
  }
}

export async function gelenSayisi() {
  try {
    return (await depo('readonly', (d) => sozle(d.count()))) || 0;
  } catch {
    return 0;
  }
}

export async function gelenSil(id) {
  await depo('readwrite', (d) => sozle(d.delete(id)));
  window.dispatchEvent(new CustomEvent('dm:gelen'));
}
