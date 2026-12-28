// Yerel sunucuyla konuşan ince katman. Veri değiştiren her istek X-Tezgah başlığı taşır.
// Uzak kipte (telefon) adresin önüne tünel kökü, başlığa cihaz anahtarı eklenir (uzak.js).
// Telefonda bilgisayar kapalıyken yazmalar kuyruğa girer (kuyruk.js), ekran yerel görünümü
// gösterir (yerel.js), bilgisayar açılınca esitle.js kuyruğu sırayla gönderir.

import {
  cevrimdisiAyarla, cevrimdisiMi, esitle, gonder, ulasilamaz, sinirliFetch,
} from './esitle.js';
import { bekleyenDosyaAdresi, kuyrugaEkle, kuyruk } from './kuyruk.js';
import { kimlik } from './ortak.js';
import {
  dosyaAdresi, eslesmeGerekti, sunucuKoku, uzakMi, yetkiBasliklari,
} from './uzak.js';
import { aralikAl, gunleriSakla, indirilecekAylar, klasorleriIsle } from './takvim-yerel.js';
import { listeAlani, ortula, yerelYanit } from './yerel.js';

const BASLIK = { 'X-Tezgah': '1' };

// Okuma (GET) yanıtlarının son başarılı kopyası: sunucuya ulaşılamazsa (telefonda bilgisayar
// kapalı) uygulama son görülen hali açar ve 'dm:onbellek' olayıyla bunu bildirir.
const VERI_ONBELLEGI = 'dijital-masa-veri';
const onbellekVar = () => typeof caches !== 'undefined' && window.isSecureContext;

async function onbellegeYaz(adres, veri) {
  if (!onbellekVar()) return;
  try {
    const kutu = await caches.open(VERI_ONBELLEGI);
    await kutu.put(adres, new Response(JSON.stringify(veri), { headers: { 'Content-Type': 'application/json' } }));
  } catch { /* önbellek dolu ya da kapalı: sessizce geç */ }
}

async function onbellektenOku(adres) {
  if (!onbellekVar()) return null;
  try {
    const yanit = await (await caches.open(VERI_ONBELLEGI)).match(adres);
    return yanit ? await yanit.json() : null;
  } catch {
    return null;
  }
}

// Bilgisayarın son bilinen verisi (yol -> veri): yerel görünümün altı ve çevrimdışı yanıtlar için.
const hamVeri = new Map();
// Liste yolu (.../notlar) -> ekranın son bildiği liste. Liste yazımı bunu "taban" olarak gönderir;
// bilgisayar yalnız aradaki farkı uygular, o arada bilgisayarda yapılanlar ezilmez (birlestir.py).
const tabanlar = new Map();
const LISTELER = ['konular', 'notlar', 'hatirlatmalar'];
const KOPYA_VARKEN_MS = 4_000;

/** Kuyruk ve yerel görünüm yalnız telefonda: bilgisayardaki pencere sunucuyla aynı makinede. */
const kuyrukluMu = () => uzakMi();

// ------------------------------------------------- telefonda takvim (takvim-yerel.js)
const TAKVIM = '/api/takvim?';
const TAKVIM_KAYDI = '/api/takvim-gunleri'; // yalnız önbellek adı; sunucuda böyle bir uç yok
let takvimGunleri = null; // Promise<{gün: veri}>: aynı anda gelen iki yanıt birbirini ezmesin

const takvimHaritasi = () => (takvimGunleri ||= onbellektenOku(sunucuKoku() + TAKVIM_KAYDI).then((x) => x || {}));

async function takvimSakla(veri) {
  const harita = await takvimHaritasi();
  gunleriSakla(harita, veri);
  await onbellegeYaz(sunucuKoku() + TAKVIM_KAYDI, harita);
}

/** Klasörün telefondaki hali: son bilinen kopya + bekleyen değişiklikler. */
async function yerelDetay(id) {
  const yol = `/api/klasorler/${id}`;
  const ham = hamVeri.get(yol) ?? await onbellektenOku(sunucuKoku() + yol);
  if (ham && !hamVeri.has(yol)) hamVeri.set(yol, ham);
  return ortula(yol, ham);
}

/** Bilgisayar kapalıyken herhangi bir ayın takvimi. */
async function yerelTakvim(yol) {
  const q = new URLSearchParams(yol.slice(yol.indexOf('?') + 1));
  const veri = ortula(yol, aralikAl(await takvimHaritasi(), q.get('bas'), q.get('bit')));
  const listeYolu = '/api/klasorler';
  const liste = ortula(listeYolu, hamVeri.get(listeYolu) ?? await onbellektenOku(sunucuKoku() + listeYolu));
  const detaylar = await Promise.all((liste?.klasorler || []).map((x) => yerelDetay(x.id)));
  return klasorleriIsle(veri, detaylar.filter(Boolean));
}

/** Telefondaki son bilinen hal; hiç yoksa null. */
async function yereldenOku(yol) {
  if (kuyrukluMu() && yol.startsWith(TAKVIM)) return yerelTakvim(yol);
  const kayitli = hamVeri.get(yol) ?? await onbellektenOku(sunucuKoku() + yol);
  if (kayitli && !hamVeri.has(yol)) hamVeri.set(yol, kayitli);
  return kuyrukluMu() ? ortula(yol, kayitli) : kayitli;
}

/** Cihaz bilgisayardan kaldırılınca telefonda kalan veri kopyası da silinir. */
export async function veriOnbelleginiSil() {
  hamVeri.clear();
  takvimGunleri = null;
  if (onbellekVar()) await caches.delete(VERI_ONBELLEGI).catch(() => {});
}

function tabanKaydet(yol, veri) {
  if (!/^\/api\/klasorler\/[0-9a-f]{8}$/.test(yol) || !veri) return;
  for (const alan of LISTELER) tabanlar.set(`${yol}/${alan}`, structuredClone(veri[alan] ?? []));
}

const ulasilamadiHatasi = () => new Error(uzakMi()
  ? 'Bilgisayara ulaşılamıyor: kapalı olabilir ya da internet yok'
  : 'Dijital Masa sunucusuna ulaşılamıyor');

/** GET. arka: ekrana gitmeyen tazeleme (tabanı değiştirmez). */
async function oku(yol, { arka = false } = {}) {
  const adres = sunucuKoku() + yol;
  // Bilgisayarın kapalı olduğu biliniyorsa her ekranda yeniden beklenmez: kayıtlı hal hemen açılır.
  // Bilgisayarın dönüşünü esitle.js'in yoklaması izler ve ekranı tazeler.
  if (kuyrukluMu() && cevrimdisiMi()) {
    const veri = await yereldenOku(yol);
    if (veri) {
      if (!arka) tabanKaydet(yol, veri);
      return veri;
    }
  }
  let yanit = null;
  try {
    // Kayıtlı kopya varken uyuyan bilgisayar için uzun beklenmez.
    const kopyaVar = kuyrukluMu() && (yol.startsWith(TAKVIM) || hamVeri.has(yol) || Boolean(await onbellektenOku(adres)));
    yanit = await sinirliFetch(adres, { headers: { ...BASLIK, ...yetkiBasliklari() } }, kopyaVar ? KOPYA_VARKEN_MS : undefined);
  } catch { /* aşağıda: son bilinen hal */ }
  // 502-504 ya da röle "bilgisayar bağlı değil": geçit var ama bilgisayar kapalı
  if (!yanit || ulasilamaz(yanit)) {
    if (kuyrukluMu()) cevrimdisiAyarla(true);
    const veri = await yereldenOku(yol);
    if (!veri) throw ulasilamadiHatasi();
    if (!kuyrukluMu()) window.dispatchEvent(new Event('dm:onbellek'));
    if (!arka) tabanKaydet(yol, veri);
    return veri;
  }
  const veri = await yanit.json().catch(() => ({}));
  if (yanit.status === 401 && uzakMi()) {
    veriOnbelleginiSil();
    eslesmeGerekti();
  }
  if (!yanit.ok) {
    // Telefonda oluşturulup henüz bilgisayara gitmemiş klasör: yerel görünümden aç.
    const yerel = yanit.status === 404 && kuyrukluMu() ? ortula(yol, null) : null;
    if (!yerel) throw new Error(veri.hata || `İstek başarısız (${yanit.status})`);
    if (!arka) tabanKaydet(yol, yerel);
    return yerel;
  }
  if (kuyrukluMu()) cevrimdisiAyarla(false);
  hamVeri.set(yol, structuredClone(veri));
  if (kuyrukluMu() && yol.startsWith(TAKVIM)) takvimSakla(veri);
  else onbellegeYaz(adres, veri);
  if (kuyruk().length) esitle();
  const sonuc = kuyrukluMu() ? ortula(yol, veri) : veri;
  if (!arka) tabanKaydet(yol, sonuc);
  return sonuc;
}

async function kuyruklaVeYanitla(oge) {
  await kuyrugaEkle(oge);
  if (!cevrimdisiMi()) esitle(); // kapalı olduğu biliniyorsa yeniden deneme esitle.js'in zamanlayıcısında
  return yerelYanit(oge, (yol) => hamVeri.get(yol) ?? null);
}

/** Yazma isteğini gönderir; telefonda bilgisayar kapalıysa (ya da kuyrukta bekleyen varsa) kuyruğa alır. */
async function yurut(oge, geriAl = () => {}) {
  const kuyruklanir = kuyrukluMu() && !oge.ek?.kuyruksuz;
  if (kuyruklanir && (kuyruk().length || cevrimdisiMi())) return kuyruklaVeYanitla(oge);
  const sonuc = await gonder(oge);
  if (sonuc.durum === 'ulasilamadi') {
    if (kuyruklanir) {
      cevrimdisiAyarla(true);
      return kuyruklaVeYanitla(oge); // aynı işlem kimliği: bilgisayara ulaştıysa ikinci kez uygulanmaz
    }
    geriAl();
    throw ulasilamadiHatasi();
  }
  if (sonuc.durum === 'yetki') {
    geriAl();
    veriOnbelleginiSil();
    eslesmeGerekti();
    throw new Error('Bu cihaz eşleştirilmemiş');
  }
  if (sonuc.durum === 'hata') {
    geriAl();
    throw new Error(sonuc.mesaj);
  }
  if (kuyrukluMu()) cevrimdisiAyarla(false);
  onbellegiTazele(oge.yol);
  return sonuc.veri;
}

async function yaz(yontem, yol, govde, ek = {}) {
  let gonderilecek = govde;
  let geriAl;
  const alan = yontem === 'PUT' ? listeAlani(yol) : null;
  if (alan) {
    const yeni = structuredClone(govde[alan]);
    const taban = tabanlar.get(yol);
    gonderilecek = taban ? { ...govde, [alan]: yeni, taban } : { ...govde, [alan]: yeni };
    tabanlar.set(yol, structuredClone(yeni));
    geriAl = () => (taban ? tabanlar.set(yol, taban) : tabanlar.delete(yol));
  }
  const oge = {
    kimlik: kuyrukluMu() && !ek.kuyruksuz ? crypto.randomUUID() : null,
    yontem, yol, govde: gonderilecek, ek, zaman: Date.now(),
  };
  return yurut(oge, geriAl);
}

function istek(yontem, yol, govde, ek) {
  return yontem === 'GET' ? oku(yol) : yaz(yontem, yol, govde, ek);
}

/** Klasör adı (takvimde bekleyen hatırlatmayı göstermek için). */
function klasorAdi(id) {
  return ortula('/api/klasorler', hamVeri.get('/api/klasorler') ?? null)?.klasorler.find((x) => x.id === id)?.ad || '';
}

window.addEventListener('dm:esitlendi', (olay) => {
  // Kuyruk boşaldı: telefondaki kopyayı bilgisayarın şimdiki haliyle yenile.
  oku('/api/klasorler', { arka: true }).catch(() => {});
  for (const kid of olay.detail.klasorler) oku(k(kid), { arka: true }).catch(() => {});
});

/** Yazma işleminden sonra etkilenen okumaların kopyasını arka planda yeniler (çevrimdışı açılış güncel olsun). */
function onbellegiTazele(yol) {
  // yalnız klasör verisi: eşleştirme gibi uçlardan sonra anahtarsız okuma yapılmasın
  if (!onbellekVar() || !(yol.startsWith('/api/klasorler') || yol === '/api/sira' || yol.startsWith('/api/gruplar'))) return;
  if (yol.includes('/cizim/')) return; // çizim klasör verisini değiştirmez; ardından gelen not listesi tazeler
  const klasor = yol.match(/^\/api\/klasorler\/([0-9a-f]{8})/);
  const yollar = ['/api/klasorler', klasor && `/api/klasorler/${klasor[1]}`].filter(Boolean);
  for (const y of yollar) oku(y, { arka: true }).catch(() => {});
}

const k = (id) => `/api/klasorler/${id}`;
const o = (id, kat, ad) => `${k(id)}/ogeler/${kat}/${encodeURIComponent(ad)}`;

/** Önbelleğe girmeyen, kuyruğa alınmayan GET (asistan yoklaması). */
async function asistanOku(yol) {
  let yanit = null;
  try {
    yanit = await sinirliFetch(`${sunucuKoku()}${yol}`, { headers: { ...BASLIK, ...yetkiBasliklari() } });
  } catch { /* aşağıda: ulaşılamadı */ }
  if (!yanit || ulasilamaz(yanit)) throw ulasilamadiHatasi();
  const veri = await yanit.json().catch(() => ({}));
  if (!yanit.ok) throw new Error(veri.hata || `İstek başarısız (${yanit.status})`);
  return veri;
}

const INDIRME_ARALIGI_MS = 10 * 60_000;
let sonIndirme = 0;
let indiriliyor = false;

/**
 * Bilgisayar açıkken bütün klasörleri ve önümüzdeki ayların takvimini telefona indirir; böylece hiç açılmamış
 * kart ve ay da bilgisayar kapalıyken açılır. Sırayla okur ki röle ve ekrandaki istekler beklemesin.
 */
export async function telefonaIndir() {
  if (!kuyrukluMu() || indiriliyor || cevrimdisiMi() || Date.now() - sonIndirme < INDIRME_ARALIGI_MS) return;
  indiriliyor = true;
  try {
    const { klasorler } = await oku('/api/klasorler', { arka: true });
    const yollar = [
      ...indirilecekAylar().map(([bas, bit]) => `${TAKVIM}bas=${bas}&bit=${bit}`),
      ...klasorler.map((x) => `/api/klasorler/${x.id}`),
      '/api/dizin', '/api/simdi', '/api/sinav-plani', '/api/sablonlar',
    ];
    for (const yol of yollar) {
      if (cevrimdisiMi()) return; // yarıda kesildi: bağlantı gelince baştan denenir
      await oku(yol, { arka: true }).catch(() => {});
    }
    if (!cevrimdisiMi()) sonIndirme = Date.now();
  } catch { /* bilgisayara ulaşılamadı: bağlantı gelince yeniden denenir */ } finally {
    indiriliyor = false;
  }
}

export const api = {
  klasorler: () => istek('GET', '/api/klasorler'),
  /** Genel arama (Ctrl+K) dizini: klasörler, gruplar ve her ögenin düz listesi; çevrimdışıyken son kopya. */
  dizin: () => istek('GET', '/api/dizin'),
  // Kimliği istemci verir: telefonda çevrimdışı oluşturulan klasöre sonraki değişiklikler başvurabilsin.
  olustur: (ad, tur, sinav = null) => istek('POST', '/api/klasorler', { ad, tur, sinav, id: kimlik() }, { aciklama: `"${ad}" klasörü` }),
  guncelle: (id, veri) => istek('PATCH', k(id), veri, { aciklama: 'Klasör bilgisi' }),
  sil: (id) => istek('DELETE', k(id), {}, { aciklama: 'Klasör silme' }),
  sira: (sira) => istek('PUT', '/api/sira', { sira }, { aciklama: 'Klasör sırası' }),
  // ana ekran grupları; klasörün grubu: guncelle(id, { grup }) (null: grupsuz)
  grupOlustur: (ad) => istek('POST', '/api/gruplar', { ad, id: kimlik() }, { aciklama: `"${ad}" grubu` }),
  grupGuncelle: (gid, ad) => istek('PATCH', `/api/gruplar/${encodeURIComponent(gid)}`, { ad }, { aciklama: 'Grup adı' }),
  grupSil: (gid) => istek('DELETE', `/api/gruplar/${encodeURIComponent(gid)}`, {}, { aciklama: 'Grup kaldırma' }),
  detay: (id) => istek('GET', k(id)),
  konular: (id, konular) => istek('PUT', `${k(id)}/konular`, { konular }, { aciklama: 'Konular' }),
  notlar: (id, notlar, ek = {}) => istek('PUT', `${k(id)}/notlar`, { notlar }, { aciklama: 'Notlar', ...ek }),
  /** Nota kalemle yazılan çizim ({r, boy, kagit, cizgiler}); r istemcinin verdiği sürüm, taban üzerine yazdığı sürüm. */
  cizim: (id, nid) => istek('GET', `${k(id)}/cizim/${encodeURIComponent(nid)}`),
  cizimKaydet: (id, nid, r, taban, cizim) => istek('PUT', `${k(id)}/cizim/${encodeURIComponent(nid)}`, { r, taban, cizim },
    { aciklama: 'Kalem yazısı' }),
  kartTekrar: (id, anahtar, bildi) => istek('POST', `${k(id)}/kartlar`, { anahtar, bildi }, { aciklama: 'Soru kartı' }),
  hatirlatmalar: async (id, hatirlatmalar) => (await istek('PUT', `${k(id)}/hatirlatmalar`, { hatirlatmalar },
    { aciklama: 'Hatırlatmalar', klasor: klasorAdi(id) })).hatirlatmalar,
  odak: (id, dakika, konu = null) => istek('POST', `${k(id)}/odak`, { dakika, konu }, { aciklama: 'Odak süresi' }),
  yedek: () => istek('GET', '/api/yedek'),
  takvim: (bas, bit) => istek('GET', `/api/takvim?bas=${encodeURIComponent(bas)}&bit=${encodeURIComponent(bit)}`),
  ajandaOku: (tarih) => istek('GET', `/api/ajanda/${encodeURIComponent(tarih)}`),
  ajandaKaydet: (tarih, veri) => istek('PUT', `/api/ajanda/${encodeURIComponent(tarih)}`, veri, { aciklama: `${tarih} ajandası` }),
  hatirlatmaEkle: (id, metin, zaman, yinele = '') => istek('POST', `${k(id)}/hatirlatmalar`,
    { metin, zaman, id: kimlik(), ...(yinele ? { yinele } : {}) },
    { aciklama: `"${metin}" hatırlatması`, klasor: klasorAdi(id) }),
  /** PDF içinde arama: sunucu sayfa metnini tarar. Önbelleğe girmez (sorgu başına değişir); bilgisayar kapalıysa hata. */
  pdfAra: async (sorgu) => {
    let yanit = null;
    try {
      yanit = await sinirliFetch(`${sunucuKoku()}/api/arama/pdf?q=${encodeURIComponent(sorgu)}`,
        { headers: { ...BASLIK, ...yetkiBasliklari() } });
    } catch { /* aşağıda: ulaşılamadı */ }
    if (!yanit || ulasilamaz(yanit)) throw ulasilamadiHatasi();
    const veri = await yanit.json().catch(() => ({}));
    if (!yanit.ok) throw new Error(veri.hata || `İstek başarısız (${yanit.status})`);
    return veri;
  },
  hatirlatmaErtele: (id, hid, zaman) => istek('PATCH', `${k(id)}/hatirlatmalar/${encodeURIComponent(hid)}`, { zaman },
    { aciklama: 'Hatırlatma ertelendi' }),
  hatirlatmaBitti: (id, hid, bitti) => istek('PATCH', `${k(id)}/hatirlatmalar/${encodeURIComponent(hid)}`, { bitti },
    { aciklama: 'Hatırlatma durumu' }),
  klasoruAc: (id, kategori = null) => istek('POST', `${k(id)}/ac`, { kategori }, { kuyruksuz: true }),
  depoyuAc: () => istek('POST', '/api/depo/ac', {}, { kuyruksuz: true }),
  // Telefonda bekleyen (henüz bilgisayara gitmemiş) yükleme kendi kopyasından gösterilir.
  ogeUrl: (id, kat, ad) => bekleyenDosyaAdresi(id, kat, ad) || dosyaAdresi(o(id, kat, ad)),
  ogeSil: (id, kat, ad) => istek('DELETE', o(id, kat, ad), {}, { aciklama: `${ad} silme` }),
  ogeAdlandir: (id, kat, ad, yeni) => istek('PATCH', o(id, kat, ad), { ad: yeni }, { aciklama: `${ad} adı` }),
  // Telefonda bilgisayarda program açılmaz; dosya yeni sekmede açılır.
  ogeAc: async (id, kat, ad) => (uzakMi()
    ? window.open(api.ogeUrl(id, kat, ad), '_blank', 'noopener')
    : istek('POST', `${o(id, kat, ad)}/ac`, {}, { kuyruksuz: true })),
  goruldu: (id, ad) => istek('POST', `${o(id, 'gorsel', ad)}/goruldu`, {}),
  /** Görsele kısa açıklama (boş metin notu siler); telefonda bilgisayar kapalıyken kuyruğa girer. */
  gorselNotu: (id, ad, not) => istek('PUT', `${o(id, 'gorsel', ad)}/not`, { not }, { aciklama: 'Görsel notu' }),
  /** "Şimdi" kipi: en yakın sınavın sıradaki konusu ({klasor, konu, sinav, gun} ya da {bos}). */
  simdi: () => istek('GET', '/api/simdi'),
  /** Sınav haftası dengeleyicisi: yaklaşan tüm sınavlar, kalan konu ve günlük hedef. */
  /** Günün özeti: hatırlatma, görev, tekrar, yaklaşan sınav/teslim, konusu boş dersler. */
  brifing: () => istek('GET', '/api/brifing'),
  sinavPlani: () => istek('GET', '/api/sinav-plani'),
  /** Çöp (.cop/) listeleme, geri yükleme ve temizleme. */
  copListele: async () => (await istek('GET', '/api/cop')).ogeler,
  copGeriAl: (ad, klasor = null) => istek('POST', '/api/cop/geri', { ad, ...(klasor ? { klasor } : {}) }, { kuyruksuz: true }),
  copTemizle: (secenek = {}) => istek('DELETE', '/api/cop', secenek, { kuyruksuz: true }),
  /** Not şablonları ([{ad, metin}]); depodaki .sablonlar klasöründen gelir. */
  sablonlar: async () => (await istek('GET', '/api/sablonlar')).sablonlar,
  /** PDF okuma durumu ({son, toplam, imler, g}); kuyruksuz: sık yazılır, çevrimdışıyken cihazdaki kopya yeter. */
  pdfDurum: (id, ad, durum) => istek('PUT', `${o(id, 'pdf', ad)}/durum`, durum, { kuyruksuz: true }),
  /** Telefona bildirim (Web Push): röleden VAPID açık anahtarı, bu telefonun aboneliği, deneme bildirimi. */
  pushAnahtar: async () => (await istek('GET', '/api/push/anahtar')).anahtar,
  pushAbone: (abone) => istek('PUT', '/api/push/abone', abone, { kuyruksuz: true }),
  pushAboneSil: () => istek('DELETE', '/api/push/abone', {}, { kuyruksuz: true }),
  pushDene: () => istek('POST', '/api/push/dene', {}, { kuyruksuz: true }),
  /** Asistan (bilgisayardaki Claude Code): kota/durum, iş başlat, olayları yokla, onay, durdur, günlük, geri al.
   *  Hiçbiri kuyruğa girmez ve önbelleğe yazılmaz: bilgisayar kapalıysa hata verir. */
  asistanDurum: () => asistanOku('/api/asistan'),
  asistanBaslat: (istem, gecmis, model, sesli = false, ekran = null, takip = false) => istek(
    'POST', '/api/asistan/is', { istem, gecmis, model, sesli, ...(ekran ? { ekran } : {}), ...(takip ? { takip: true } : {}) }, { kuyruksuz: true },
  ),
  asistanIs: (id, sonra) => asistanOku(`/api/asistan/is/${encodeURIComponent(id)}?sonra=${sonra}`),
  asistanOnay: (id, onay, karar) => istek('POST', `/api/asistan/is/${encodeURIComponent(id)}/onay`, { onay, karar }, { kuyruksuz: true }),
  asistanIptal: (id) => istek('POST', `/api/asistan/is/${encodeURIComponent(id)}/iptal`, {}, { kuyruksuz: true }),
  asistanHizli: (veri) => istek('POST', '/api/asistan/hizli', veri, { kuyruksuz: true }),
  /** Ses kaydını yerel Whisper (faster-whisper) ile yüksek doğrulukla Türkçe metne çevirir. */
  asistanDinle: async (blob, { onay = false } = {}) => { // onay: evet/hayır bekleniyor (belirsiz seste de kabul edilir)
    let yanit = null;
    try {
      yanit = await fetch(`${sunucuKoku()}/api/asistan/dinle${onay ? '?baglam=onay' : ''}`, {
        method: 'POST',
        headers: { ...BASLIK, ...yetkiBasliklari(), 'Content-Type': blob.type || 'audio/webm' },
        body: blob,
      });
    } catch { /* aşağıda: ulaşılamadı */ }
    if (!yanit || ulasilamaz(yanit)) throw ulasilamadiHatasi();
    const veri = await yanit.json().catch(() => ({}));
    if (!yanit.ok) throw new Error(veri.hata || `Ses çözülemedi (${yanit.status})`);
    return String(veri.metin || '').trim();
  },
  asistanSesProfili: () => asistanOku('/api/asistan/ses-profili'),
  asistanSesProfiliAyar: (veri) => istek('PUT', '/api/asistan/ses-profili', veri, { kuyruksuz: true }),
  asistanSesProfiliSil: () => istek('DELETE', '/api/asistan/ses-profili', {}, { kuyruksuz: true }),
  /** Öğrenilen hızlı komutlar ve metinsiz kullanım ölçümü (yalnız bilgisayarda). */
  asistanOgrenilenler: () => asistanOku('/api/asistan/ogrenilenler'),
  asistanOgrenilenSil: (id) => istek('DELETE', `/api/asistan/ogrenilenler/${encodeURIComponent(id)}`, {}, { kuyruksuz: true }),
  /** Konuşma hafızası (yalnız bilgisayarda): kaç konuşma var, hepsini sil. */
  asistanHatira: () => asistanOku('/api/asistan/hatira'),
  asistanHatiraTemizle: () => istek('DELETE', '/api/asistan/hatira', {}, { kuyruksuz: true }),
  asistanOlcum: () => asistanOku('/api/asistan/olcum'),
  asistanAyarlar: () => asistanOku('/api/asistan/ayarlar'),
  asistanAyarlarKaydet: (veri) => istek('PUT', '/api/asistan/ayarlar', veri, { kuyruksuz: true }),
  asistanSesProfiliOrnek: async (blob) => {
    let yanit = null;
    try {
      yanit = await fetch(`${sunucuKoku()}/api/asistan/ses-profili/ornek`, {
        method: 'POST',
        headers: { ...BASLIK, ...yetkiBasliklari(), 'Content-Type': blob.type || 'audio/webm' },
        body: blob,
      });
    } catch { /* aşağıda */ }
    if (!yanit || ulasilamaz(yanit)) throw ulasilamadiHatasi();
    const veri = await yanit.json().catch(() => ({}));
    if (!yanit.ok) throw new Error(veri.hata || `Örnek kaydedilemedi (${yanit.status})`);
    return veri;
  },
  asistanSesProfiliTest: async (blob) => {
    let yanit = null;
    try {
      yanit = await fetch(`${sunucuKoku()}/api/asistan/ses-profili/test`, {
        method: 'POST',
        headers: { ...BASLIK, ...yetkiBasliklari(), 'Content-Type': blob.type || 'audio/webm' },
        body: blob,
      });
    } catch { /* aşağıda */ }
    if (!yanit || ulasilamaz(yanit)) throw ulasilamadiHatasi();
    const veri = await yanit.json().catch(() => ({}));
    if (!yanit.ok) throw new Error(veri.hata || `Ses test edilemedi (${yanit.status})`);
    return veri;
  },
  /** Yanıtı Edge/Piper ile Türkçe okuyan ses (Blob); hata fırlatırsa arayüz tarayıcı sesine döner. */
  asistanSes: async (metin, { ses = 'ahmet', hiz = '1.0' } = {}) => {
    let yanit = null;
    try {
      yanit = await sinirliFetch(`${sunucuKoku()}/api/asistan/ses`, {
        method: 'POST',
        headers: { ...BASLIK, ...yetkiBasliklari(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ metin, ses, hiz }),
      });
    } catch { /* aşağıda: ulaşılamadı */ }
    if (!yanit || ulasilamaz(yanit)) throw ulasilamadiHatasi();
    if (!yanit.ok) throw new Error(`Ses üretilemedi (${yanit.status})`);
    return yanit.blob();
  },
  asistanGunluk: () => asistanOku('/api/asistan/gunluk'),
  asistanGeri: (gid) => istek('POST', `/api/asistan/gunluk/${encodeURIComponent(gid)}/geri`, {}, { kuyruksuz: true }),
  /** Takvim aboneliği adresleri ({yerel, internet}); yalnız bilgisayarda. */
  abone: () => istek('GET', '/api/abone'),
  aboneYenile: () => istek('POST', '/api/abone/yenile', {}, { kuyruksuz: true }),
  sablonlariAc: () => istek('POST', '/api/sablonlar/ac', {}, { kuyruksuz: true }),

  // uzak erişim: ilk dördü yalnız bilgisayarda, eslestir yalnız telefonda
  uzakDurum: () => istek('GET', '/api/uzak'),
  eslestirmeKodu: () => istek('POST', '/api/eslestirme', {}, { kuyruksuz: true }),
  cihazSil: (cid) => istek('DELETE', `/api/cihazlar/${encodeURIComponent(cid)}`, {}, { kuyruksuz: true }),
  // Eşleştirme kuyruğa girmez, işlem kimliği de taşımaz (yanıttaki anahtar hiçbir yerde saklanmasın).
  eslestir: (kod, ad) => istek('POST', '/api/eslestir', { kod, ad }, { kuyruksuz: true }),

  /** Tek dosya yükler; ilerleme(0..1) çağrılır. XHR, yükleme ilerlemesini verdiği için. */
  yukle(id, kat, dosya, { ad = dosya.name, sure = null, ilerleme = () => {} } = {}) {
    const yol = `${k(id)}/ogeler/${kat}`;
    const basliklar = { 'X-Dosya-Adi': encodeURIComponent(ad) };
    if (sure !== null) basliklar['X-Sure'] = String(sure);
    // Telefonda bilgisayar kapalıysa dosya (Blob) kuyrukta bekler, ekranda kendi kopyasından görünür.
    const oge = {
      kimlik: kuyrukluMu() ? crypto.randomUUID() : null, yontem: 'POST', yol, dosya, basliklar,
      ek: { ad, meta: sure !== null ? { sure } : {}, aciklama: `${ad} yüklemesi` }, zaman: Date.now(),
    };
    const kuyruga = () => {
      cevrimdisiAyarla(true);
      ilerleme(1);
      return kuyruklaVeYanitla(oge);
    };
    if (kuyrukluMu() && (kuyruk().length || cevrimdisiMi())) {
      ilerleme(1);
      return kuyruklaVeYanitla(oge);
    }
    return new Promise((coz, reddet) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${sunucuKoku()}${yol}`);
      xhr.setRequestHeader('X-Tezgah', '1');
      if (oge.kimlik) xhr.setRequestHeader('X-Islem', oge.kimlik);
      for (const [ad2, deger] of Object.entries(yetkiBasliklari())) xhr.setRequestHeader(ad2, deger);
      for (const [ad2, deger] of Object.entries(basliklar)) xhr.setRequestHeader(ad2, deger);
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.upload.onprogress = (olay) => olay.lengthComputable && ilerleme(olay.loaded / olay.total);
      xhr.onload = () => {
        const kapali = (xhr.status >= 502 && xhr.status <= 504) || xhr.getResponseHeader('X-Masa-Cevrimdisi') === '1';
        if (kapali && kuyrukluMu()) {
          coz(kuyruga());
          return;
        }
        let veri = {};
        try { veri = JSON.parse(xhr.responseText); } catch { /* boş yanıt */ }
        if (xhr.status === 401 && uzakMi()) eslesmeGerekti();
        if (xhr.status >= 200 && xhr.status < 300) {
          onbellegiTazele(yol);
          coz(veri);
        } else reddet(new Error(veri.hata || `Yükleme başarısız (${xhr.status})`));
      };
      xhr.onerror = () => {
        if (kuyrukluMu()) coz(kuyruga());
        else reddet(new Error('Yükleme sırasında bağlantı koptu'));
      };
      xhr.send(dosya);
    });
  },
};
