// Asistan çekirdeği: konuşma durumu, iş yoklaması, onaylar, ses akışı. Arayüzden bağımsızdır (küre ve panel
// abone olur); ana ekrandan çıkılsa da iş ve konuşma kaybolmaz.
//
// durum: bosta | dinliyor | dusunuyor | konusuyor | onay

import { api } from '../api.js';
import { uzakMi } from '../uzak.js';
import { coz, hizliKomutCoz, hizliKomutlarYukle, ilgiliMi, sade, uyandirmaCoz } from './komutlar.js';
import {
  altyaziOzeti, calTonu, dinle, evetHayir, kaydetVeCoz, kayitVar, konus, okumaVar, okunacak, sesCal, surekliDinle, tanimaVar,
} from './ses.js';
import { yurut } from './yurut.js';
import { telefonKomutu } from './telefon-ek.js';

const KAYIT = 'tezgah:asistan';
const MODEL_ANAHTARI = 'tezgah:asistan-model';
const UYANIK_ANAHTARI = 'tezgah:asistan-uyanik';
const DUYARLILIK_ANAHTARI = 'tezgah:asistan-duyarlilik';
const SES_SESI_ANAHTARI = 'tezgah:asistan-ses-sesi';
const SES_HIZI_ANAHTARI = 'tezgah:asistan-ses-hizi';
const SIRI_ANAHTARI = 'tezgah:asistan-siri';
// Sık söylenen kısa cümleler önceden üretilip bellekte tutulur: anında çalınır (sunucu sesi ~2 sn sürer)
const HAZIR_CUMLELER = ['Dinliyorum.', 'Yaptım.', 'Tamam.', 'Hazır. Çek de.', 'Hangi kart?', 'Ne yazayım?', 'Ana ekran.', 'Takvim.', 'Bulamadım.'];
const YOKLAMA_MS = 180; // tek iş için; aynı anda n iş sürerken her biri n kat seyrek sorulur
const ISLER_MS = 2500; // süren işlerin özeti (işçi, sıra, token) ve sesle başlatılan yeni işler
const EN_COK_HATA = 6; // üst üste yoklama hatası: bilgisayar kapanmış sayılır
const SAKLANAN = 30;
const ALTYAZI_MS = 9000;
const SOHBET_PENCERE_MS = 45_000; // serbest kipte son etkileşimden sonra 45 sn boyunca takip açık
const SIRI_TAKIP_MS = 25_000; // Siri kipinde "Masa" dedikten sonra 25 sn boyunca tekrar "Masa" demeden devam
const EKO_BEKLE_MS = 320; // asistan konuşmayı bitirince hoparlör yankısı geçsin diye kısa bekleme
const SESSIZ_BELIRTEC = '[[SESSIZ]]';
const TAMAM_BELIRTEC = '[[TAMAM]]';

function yukle() {
  try {
    const liste = JSON.parse(localStorage.getItem(KAYIT) || '[]');
    return Array.isArray(liste) ? liste.filter((m) => (m.tur === 'k' || m.tur === 'a') && typeof m.m === 'string') : [];
  } catch {
    return [];
  }
}

const s = {
  mesajlar: yukle(),
  durum: 'bosta',
  altyazi: '',
  hazir: true,
  kalan: null,
  panelAcik: false,
  model: ['akilli', 'guclu', 'hizli'].includes(localStorage.getItem(MODEL_ANAHTARI)) ? localStorage.getItem(MODEL_ANAHTARI) : 'akilli',
  isler: [], // aynı anda süren işler: {id, istem, sonra, sesli, sonCevap, … + sunucu özeti}
  kota: null, // Atlas'ın abonelikten payı ve kullandığı (sunucudan)
  sesli: false, // hızlı (modelsiz) komut sesle verildi
  sohbet: false, // birebir sürekli sohbet kipi: bir kez uyanınca tekrar "Masa" demeden konuşulur
  sesVar: false,
  dinleVar: false, // sunucuda yerel faster-whisper hazır mı
  duyarlilik: ['yakin', 'dengeli', 'hassas'].includes(localStorage.getItem(DUYARLILIK_ANAHTARI)) ? localStorage.getItem(DUYARLILIK_ANAHTARI) : 'dengeli',
  sesSesi: ['ema', 'emel'].includes(localStorage.getItem(SES_SESI_ANAHTARI)) ? localStorage.getItem(SES_SESI_ANAHTARI) : 'ahmet',
  sesHizi: ['0.9', '1.0', '1.15', '1.25'].includes(localStorage.getItem(SES_HIZI_ANAHTARI)) ? localStorage.getItem(SES_HIZI_ANAHTARI) : '1.0',
  sesProfili: { etkin: false, esik: 'dengeli', esik_degeri: 0.52, ornek_sayisi: 0, hazir: false },
  uyanik: localStorage.getItem(UYANIK_ANAHTARI) !== '0', // arka planda dinleme: varsayılan AÇIK
  siriKipi: localStorage.getItem(SIRI_ANAHTARI) !== '0', // Siri kipi: "Masa, ..." ile uyanır + 25 sn takip açık
  arkaDinleme: false, // sistem geneli arka plan Siri servisi çalışıyorsa tarayıcı çift mikrofon açmaz
};
let islerZamani = null;
let onayKarti = null; // sesle sorulmakta olan onay
const bitenler = new Set(); // biten işin kimliği: geç gelen özet onu yeniden açmasın
const sirada = []; // Atlas başka bir şey dinlerken/okurken biten işlerin sözleri
let altyaziZamani = null;
let dinleyici = null;
let konusmayiKes = null;
let sonEtkilesim = 0; // son komut/yanıt zamanı (45 sn içinde doğal takip soruları açık)
let ekoZamani = null;
let disDuraklama = false; // ses tanıtma penceresi açıkken sürekli dinleme duraklar
let sonDinleDurumu = null; // Whisper hazır/kapalı değişince sürekli dinleyiciyi yeniden kurmak için
const aboneler = new Set();
const seviyeAboneleri = new Set();

const bildir = () => aboneler.forEach((f) => f());
const seviye = (v) => seviyeAboneleri.forEach((f) => f(v));

function ayarla(durum) {
  s.durum = durum;
  bildir();
  uyanikGuncelle();
  if (durum === 'bosta' && sirada.length) setTimeout(() => { if (s.durum === 'bosta') sirada.shift()?.(); }, EKO_BEKLE_MS);
}

/** Arka plandaki işin sözü kullanıcının sözünü kesmesin: boşta değilse sırasını bekler. */
function bostaIken(f) {
  if (s.durum === 'bosta') f(); else sirada.push(f);
}

function altyaziYaz(metin, kalici = false) {
  clearTimeout(altyaziZamani);
  s.altyazi = metin;
  if (metin && !kalici) altyaziZamani = setTimeout(() => { if (s.durum === 'bosta') { s.altyazi = ''; bildir(); } }, ALTYAZI_MS);
  bildir();
}

function sakla() {
  const metinler = s.mesajlar.filter((m) => m.tur === 'k' || m.tur === 'a').slice(-SAKLANAN);
  try {
    localStorage.setItem(KAYIT, JSON.stringify(metinler.map(({ tur, m }) => ({ tur, m }))));
  } catch { /* depolama dolu: konuşma yalnız bu oturumda kalır */ }
}

function ekle(m) {
  s.mesajlar.push(m);
  if (m.tur === 'k' || m.tur === 'a') sakla();
}

function gecmisHazirla() {
  const ilgili = s.mesajlar.filter((m) => m.tur === 'k' || m.tur === 'a' || (m.tur === 'arac' && m.durum === 'ok'));
  return ilgili.slice(-13, -1).map((m) => (m.tur === 'arac' ? { r: 'a', m: `[İşlem: ${m.ozet}]` } : { r: m.tur, m: m.m }));
}

function ekranDurumu() {
  const rota = location.hash || '#/';
  const grup = (rota.match(/^#\/g\/([0-9A-Za-z_-]{1,32})/) || [])[1] || null;
  const kEsles = rota.match(/\/k\/([0-9a-f]{8})(?:\/([a-z]{3,12}))?/);
  return { rota, grup, klasor: kEsles?.[1] || null, panel: kEsles?.[2] || null };
}
const degistir = (m, alanlar) => Object.assign(m, alanlar, { surum: (m.surum || 0) + 1 });

let tazeleZamani = null;
function tazele() { // asistan veriyi değiştirdi: önbellekteki listeler ve açık ekran hemen yerinde güncellensin
  clearTimeout(tazeleZamani);
  tazeleZamani = setTimeout(() => {
    tazeleZamani = null;
    api.klasorler().catch(() => {});
    api.dizin().catch(() => {});
    window.dispatchEvent(new Event('dm:yenile'));
  }, 120);
}

// ------------------------------------------------------------------- ses
function sesiKes() {
  if (konusmayiKes) { konusmayiKes(); konusmayiKes = null; }
  if (bekleyenSoz) { const f = bekleyenSoz; bekleyenSoz = null; f(); } // bekleyen akış takılmasın
}

const sesOnbellegi = new Map(); // kısa sabit cümle -> Blob
let bekleyenSoz = null;

/** Sunucu sesi (kısa sabit cümleler bellekten). */
async function sesAl(metin) {
  const anahtar = `${s.sesSesi}|${s.sesHizi}|${metin}`;
  if (sesOnbellegi.has(anahtar)) return sesOnbellegi.get(anahtar);
  const blob = await api.asistanSes(metin, { ses: s.sesSesi, hiz: s.sesHizi });
  if (HAZIR_CUMLELER.includes(metin)) sesOnbellegi.set(anahtar, blob);
  return blob;
}

async function hazirCumleleriYukle() {
  if (!s.sesVar) return;
  for (const c of HAZIR_CUMLELER) {
    if (!s.uyanik) return;
    try { await sesAl(c); } catch { return; }
  }
}

/** Metni okur; bitince (ya da kesilince) çözülür. Akışlar (yerel komut, soru) bunu bekler. */
function soyle(metin) {
  return new Promise((coz_) => {
    bekleyenSoz = coz_;
    oku(metin, () => { bekleyenSoz = null; coz_(); });
  });
}

/** Metni okur: önce sunucudaki Türkçe Piper sesi; olmazsa/çalmazsa tarayıcı sesi; o da yoksa sessiz geçer. */
function oku(metin, sonra = () => {}) {
  if (!metin) { sonra(); return; }
  ayarla('konusuyor');
  let kesildi = false;
  let calan = null;
  let tarayici = null;
  konusmayiKes = () => {
    kesildi = true;
    calan?.kes();
    tarayici?.();
  };
  const bitti = () => { konusmayiKes = null; if (!kesildi) sonra(); };
  const tarayiciSesi = () => {
    if (kesildi) return;
    if (!okumaVar) { bitti(); return; }
    tarayici = konus(metin, { seviye, bitti });
  };
  if (!s.sesVar) { tarayiciSesi(); return; }
  sesAl(metin)
    .then((blob) => {
      if (kesildi) return undefined;
      calan = sesCal(blob, seviye);
      return calan.bitti.then(bitti);
    })
    .catch(() => tarayiciSesi());
}

function sesliOnay(m) {
  if (m.yerel && uzakMi()) { oku('Bu onayı bilgisayarda vermelisin.'); return; }
  onayKarti = m;
  const dinleCevap = (tekrar) => {
    if (m.karar !== null || !sesGirisVar()) return;
    ayarla('dinliyor');
    altyaziYaz('Evet ya da hayır de…', true);
    calTonu('uyan');
    dinleyici = dinleAkilli({
      onay: true,
      bekleMs: tekrar ? 8000 : 10_000,
      bitti: (metin) => {
        dinleyici = null;
        if (m.karar !== null) return;
        const karar = evetHayir(metin);
        if (karar !== null) {
          onayVer(m, karar);
          return;
        }
        if (!tekrar) {
          oku('Anlayamadım, onaylıyor musun? Evet ya da hayır de.', () => dinleCevap(true));
        } else {
          ayarla('onay');
          altyaziYaz('Onayın gerekiyor', true);
          oku('Anlayamadım; kartı ekrandan onayla ya da reddet.');
        }
      },
      hata: () => { dinleyici = null; if (m.karar === null) ayarla('onay'); },
    });
  };
  oku(`Onayın gerekiyor. ${okunacak(m.ozet).metin} Onaylıyor musun?`, () => {
    setTimeout(() => dinleCevap(false), EKO_BEKLE_MS);
  });
}

const sesGirisVar = () => (s.dinleVar && kayitVar) || tanimaVar;

/** Yüksek doğruluklu dinleme: sunucuda Whisper varsa VAD + faster-whisper, yoksa tarayıcı tanıması. */
function dinleAkilli({ ara = () => {}, bitti, hata, bekleMs = 10_000, onay = false }) {
  if (s.dinleVar && kayitVar) {
    return kaydetVeCoz({
      cozFn: (blob) => api.asistanDinle(blob, { onay }),
      seviye,
      ara,
      bitti,
      hata,
      bekleMs,
    });
  }
  return dinle({ ara, seviye, bitti, hata });
}

/** Bir komut dinler (küreye elle dokunulduğunda). */
function komutDinle() {
  if (!sesGirisVar()) { ayarla('bosta'); return; }
  sonEtkilesim = Date.now();
  s.sohbet = true;
  ayarla('dinliyor');
  altyaziYaz('Dinliyorum…', true);
  dinleyici = dinleAkilli({
    bekleMs: 12_000,
    ara: (metin) => altyaziYaz(metin, true),
    bitti: async (ham) => {
      dinleyici = null;
      const metin = String(ham || '').trim();
      if (!metin) { ayarla('bosta'); return; }
      const temiz = uyandirmaCoz(metin);
      if (temiz === '') { await soyle('Dinliyorum.'); komutDinle(); return; }
      gonder(temiz || metin, { sesli: true, takip: false });
    },
    hata: (mesaj) => {
      dinleyici = null;
      ayarla('bosta');
      if (mesaj) { hataGoster(mesaj); panelAc(); } else altyaziYaz('');
    },
  });
}

/** Tek cümle dinler; metin ya da (sessizlikte) null döner. Akış içinde soru sormak için. */
function dinleTek() {
  return new Promise((coz_) => {
    ayarla('dinliyor');
    dinleyici = dinleAkilli({
      bekleMs: 9000,
      bitti: (metin) => { dinleyici = null; coz_(metin); },
      hata: () => { dinleyici = null; coz_(null); },
    });
  });
}

async function sor(soru) {
  await soyle(soru);
  await new Promise((r) => setTimeout(r, EKO_BEKLE_MS));
  return dinleTek();
}

/** Küreye dokunma: dinlemeyi başlatır / bitirir, konuşmayı keser; tanıma yoksa paneli açar. */
function dinleDegistir() {
  if (s.durum === 'konusuyor') { sesiKes(); ayarla('bosta'); return; }
  if (s.durum === 'dinliyor') { dinleyici?.durdur(); return; }
  if (s.durum !== 'bosta' || !sesGirisVar()) { panelAc(); return; }
  komutDinle();
}

// ------------------------------------------------ kesintisiz akıllı dinleme ("Masa" zorunlu değil)
let uyanikDenetim = null;

function uyanikGuncelle() {
  clearTimeout(ekoZamani);
  const arkaPlandaIzin = Boolean(window.__DM_MASAUSTU__);
  const acikOlmali = s.uyanik && !s.arkaDinleme && sesGirisVar() && (!document.hidden || arkaPlandaIzin);
  const calisabilir = acikOlmali && s.durum === 'bosta' && !disDuraklama;

  // Whisper durumu değiştiyse (ilk açılışta durum gelince) dinleyiciyi en iyi motora yükselt
  if (uyanikDenetim && sonDinleDurumu !== s.dinleVar) {
    uyanikDenetim.durdur();
    uyanikDenetim = null;
  }

  if (!acikOlmali) {
    if (uyanikDenetim) { uyanikDenetim.durdur(); uyanikDenetim = null; }
    return;
  }
  if (!uyanikDenetim) {
    sonDinleDurumu = s.dinleVar;
    uyanikDenetim = surekliDinle({
      cozFn: s.dinleVar ? (blob) => api.asistanDinle(blob) : null,
      duyarlilikAl: () => s.duyarlilik,
      seviye,
      durum: (d) => { if (d === 'cozuluyor' && s.durum === 'bosta') altyaziYaz('Dinleniyor…', true); },
      soz: (metin) => surekliSozGeldi(metin),
      hata: (mesaj) => { uyanikKapat(); hataGoster(mesaj); panelAc(); },
    });
  }
  if (calisabilir) {
    // Asistan yeni konuştuysa yankı geçsin diye kısa süre bekleyip dinlemeye devam et
    ekoZamani = setTimeout(() => {
      if (s.durum === 'bosta' && s.uyanik && !s.arkaDinleme && (!document.hidden || Boolean(window.__DM_MASAUSTU__)) && !disDuraklama) uyanikDenetim?.devam();
    }, EKO_BEKLE_MS);
  } else {
    uyanikDenetim.duraklat();
  }
}

async function surekliSozGeldi(ham) {
  if (s.durum !== 'bosta') return;
  const metin = String(ham || '').trim();
  if (!metin) return;
  let baglam = { adaylar: [], mevcut: {} };
  try { baglam = await baglamAl(); } catch { /* ağ hatası */ }
  const aktifSohbet = (Date.now() - sonEtkilesim) < (s.siriKipi ? SIRI_TAKIP_MS : SOHBET_PENCERE_MS);
  const karar = ilgiliMi(metin, baglam, { aktifSohbet, siriKipi: s.siriKipi });
  if (karar === 'mikrofon_kapat') {
    uyanikKapat();
    altyaziYaz('Dinleme kapatıldı');
    return;
  }
  if (karar === 'sohbet_bitir') {
    sonEtkilesim = 0;
    s.sohbet = false;
    altyaziYaz('');
    bildir();
    return;
  }
  if (karar === 'yoksay') {
    if (s.altyazi === 'Dinleniyor…') altyaziYaz('');
    return;
  }
  // Siri uyandırması ("Masa, ...") ya da aktif takip devamı: anında ton çal ve yürüt
  uyanikDenetim?.duraklat();
  sonEtkilesim = Date.now();
  s.sohbet = true;
  const temiz = uyandirmaCoz(metin);
  if (temiz !== null) calTonu('uyan');
  if (temiz === '') {
    await soyle('Dinliyorum.');
    komutDinle();
    return;
  }
  gonder(temiz || metin, { sesli: true, takip: temiz === null });
}

function uyanikKapat() {
  s.uyanik = false;
  s.sohbet = false;
  sonEtkilesim = 0;
  localStorage.setItem(UYANIK_ANAHTARI, '0');
  uyanikGuncelle();
  bildir();
}

async function uyanikDegistir() {
  if (s.uyanik) { uyanikKapat(); return; }
  if (!sesGirisVar()) { hataGoster('Bu tarayıcıda mikrofon kullanılamıyor.'); panelAc(); return; }
  s.uyanik = true;
  s.sohbet = true;
  sonEtkilesim = Date.now();
  localStorage.setItem(UYANIK_ANAHTARI, '1');
  bildir();
  hazirCumleleriYukle();
  await soyle('Dinliyorum.');
  ayarla('bosta');
}

document.addEventListener('visibilitychange', uyanikGuncelle);

// ------------------------------------------------------------------ iş
function hataGoster(mesaj) {
  ekle({ tur: 'hata', m: mesaj });
  altyaziYaz(mesaj);
}

const AJAN_ADI = { masa: 'Masa', takvim: 'Takvim', web: 'Web', bilgisayar: 'Bilgisayar', iletisim: 'İletişim', genel: 'Genel' };

function olayIsle(o, is_) {
  if (o.t === 'metin') {
    ekle({ tur: 'a', m: o.m, is: is_.id });
    is_.sonCevap = o.m;
  } else if (o.t === 'arac') {
    ekle({ tur: 'arac', ad: o.ad, ozet: o.ozet, durum: o.durum, gunluk: o.gunluk || null, geriAlindi: false });
    if (o.durum === 'ok') altyaziYaz(o.ozet);
    if (o.durum === 'ok' && (o.degisti || o.gunluk)) {
      is_.degisti = true;
      tazele(); // iş bitmesini beklemeden değişikliği anında ekrana yansıt
    }
  } else if (o.t === 'ajan') {
    // Şef bir alan ajanına iş verdi / ajan bitirdi (docs/ajan-mimarisi.md, A3)
    const ad = AJAN_ADI[o.ajan] || o.ajan;
    ekle({ tur: 'arac', ad: `ajan:${o.ajan}`, ozet: `${ad} ajanı · ${o.durum === 'basladi' ? 'başladı' : o.durum === 'hata' ? 'sorun' : 'bitti'} — ${o.m}`, durum: o.durum === 'hata' ? 'hata' : 'ok', gunluk: null, geriAlindi: false });
    if (o.durum === 'basladi') altyaziYaz(`${ad} ajanı çalışıyor…`);
  } else if (o.t === 'ogrenildi') {
    ekle({ tur: 'arac', ad: 'ogrenildi', ozet: `Yeni hızlı komut öğrenildi · ${o.m}`, durum: 'ok', gunluk: null, geriAlindi: false });
  } else if (o.t === 'sira' || o.t === 'bilgi') {
    // 5 çalışan da doluysa iş sıraya girer; pahalı iş haber verilir. Sesle istenmişse sesle de söylenir.
    ekle({ tur: 'bilgi', m: o.m });
    altyaziYaz(altyaziOzeti(o.m));
    if (is_.sesli) bostaIken(() => oku(o.m, () => ayarla('bosta')));
  } else if (o.t === 'yonlendirme') {
    ekle({ tur: 'bilgi', m: `Ajana iletildi · ${o.m}` });
  } else if (o.t === 'gozetmen' && o.neden === 'ozet') {
    ekle({ tur: 'bilgi', m: o.m }); // konuşma özetlendi: sorun değil, bilgi
  } else if (o.t === 'gozetmen') {
    ekle({ tur: 'hata', m: `Gözetmen · ${o.m}` }); // döngü / ardışık hata / doğrulanamayan değişiklik
  } else if (o.t === 'git') {
    window.dispatchEvent(new CustomEvent('dm:git', { detail: o.hash })); // uygulama.js adresi doğrulayıp ekranı açar
  } else if (o.t === 'onay') {
    const m = { tur: 'onay', is: is_.id, id: o.id, ozet: o.ozet, neden: o.neden, yerel: Boolean(o.yerel), karar: null };
    ekle(m);
    s.panelAcik = true;
    bostaIken(() => {
      if (m.karar !== null) { ayarla('bosta'); return; }
      altyaziYaz('Onayın gerekiyor', true);
      ayarla('onay');
      if (is_.sesli || (!s.arkaDinleme && s.uyanik && sesGirisVar())) sesliOnay(m);
    });
  } else if (o.t === 'onay_sonuc') {
    const kart = s.mesajlar.find((m) => m.tur === 'onay' && m.id === o.id);
    if (kart) degistir(kart, { karar: o.karar });
    if (o.zaman_asimi) ekle({ tur: 'bilgi', m: 'Onay süresi doldu; işlem yapılmadı.' });
    if (onayKarti && onayKarti === kart) {
      onayKarti = null;
      dinleyici?.iptal(); dinleyici = null; sesiKes();
      altyaziYaz('');
      ayarla('bosta');
    } else if (s.durum === 'onay' && !s.mesajlar.some((m) => m.tur === 'onay' && m.karar === null)) ayarla('bosta');
  } else if (o.t === 'hata') {
    ekle({ tur: 'hata', m: o.m });
    is_.isteHata = true;
    altyaziYaz(o.m);
  }
}

/** İşi izlemeye başlar (yeni gönderilen, sesle başlatılan ya da sayfa yenilenince süren iş). */
function izle(is_) {
  if (bitenler.has(is_.id) || s.isler.some((i) => i.id === is_.id)) return;
  s.isler.push({ istem: '', sonra: 0, hata: 0, sesli: false, sonCevap: '', isteHata: false, degisti: false, ...is_ });
  const kayit = s.isler.at(-1);
  yokla(kayit);
  if (!islerZamani) islerZamani = setTimeout(isleriYenile, ISLER_MS);
  bildir();
}

function birak(is_) {
  bitenler.add(is_.id);
  s.isler = s.isler.filter((i) => i !== is_);
  for (const m of s.mesajlar) if (m.tur === 'onay' && m.is === is_.id && m.karar === null) degistir(m, { karar: false }); // iş bitti: soru düştü
  if (s.durum === 'onay' && !s.mesajlar.some((m) => m.tur === 'onay' && m.karar === null)) { onayKarti = null; ayarla('bosta'); }
}

/** Süren işlerin özeti: hangi işçi çalışıyor, sırada mı, kaç token. Başka yerden başlatılan işi de izlemeye alır. */
function ozetIsle(d) {
  s.kota = d.kota || s.kota;
  for (const i of d.isler || []) {
    const var_ = s.isler.find((x) => x.id === i.id);
    if (var_) Object.assign(var_, i);
    else izle(i);
  }
}

async function isleriYenile() {
  islerZamani = null;
  if (!s.isler.length) return;
  try { ozetIsle(await api.asistanDurum()); bildir(); } catch { /* yoklama hatası yokla() içinde sayılır */ }
  if (s.isler.length && !islerZamani) islerZamani = setTimeout(isleriYenile, ISLER_MS);
}

function bitir(is_, d) {
  const digerleriVar = s.isler.length > 1;
  birak(is_);
  const cevap = is_.sonCevap.trim();
  const sessiz = cevap === SESSIZ_BELIRTEC;
  const cevapMesaji = (belirtec) => s.mesajlar.findLast?.((m) => m.tur === 'a' && m.is === is_.id && m.m.trim() === belirtec);
  if (sessiz) {
    // Model bunu ilgisiz oda konuşması saydı: mesajı sessizce geri al, tepki verme
    const silinen = [cevapMesaji(SESSIZ_BELIRTEC), is_.soz];
    s.mesajlar = s.mesajlar.filter((m) => !silinen.includes(m));
    sakla();
  }
  const kul = d?.kullanim || {};
  if (!sessiz && kul.girdi) {
    const hangisi = digerleriVar && is_.istem ? `“${is_.istem.slice(0, 60)}” bitti · ` : '';
    ekle({ tur: 'bilgi', m: `${hangisi}${Math.max(1, Math.round((kul.girdi + (kul.cikti || 0)) / 1000))} bin token · ${Math.round((kul.sure_ms || 0) / 1000)} sn` });
  }
  if (is_.degisti) tazele();
  durumuYenile();
  if (is_.isteHata) { s.panelAcik = true; s.sohbet = false; }
  if (sessiz) { bildir(); return; }
  if (cevap === TAMAM_BELIRTEC) {
    // Eylem sessizce tamamlandı: anlatma yok; ekranda ve sesli istekte yalnız "Yaptım."
    const son = cevapMesaji(TAMAM_BELIRTEC);
    if (son) degistir(son, { m: 'Yaptım.' });
    sakla();
    if (!is_.isteHata) sonEtkilesim = Date.now();
    if (is_.sesli) bostaIken(() => oku('Yaptım.', () => ayarla('bosta')));
    bildir();
    return;
  }
  if (cevap) {
    sonEtkilesim = Date.now();
    altyaziYaz(altyaziOzeti(cevap));
  }
  if (is_.sesli && cevap) {
    const { metin, kisaldi } = okunacak(cevap);
    if (kisaldi) s.panelAcik = true;
    const ek = kisaldi && !/ekranda/i.test(metin) ? ' Ayrıntıları ekranda gösterdim.' : '';
    // sürekli dinleme (uyanikGuncelle) okuma bitince otomatik devam eder
    bostaIken(() => oku(metin + ek, () => { if (!is_.isteHata) sonEtkilesim = Date.now(); ayarla('bosta'); }));
  }
  bildir();
}

async function yokla(is_) {
  if (!s.isler.includes(is_)) return;
  try {
    const d = await api.asistanIs(is_.id, is_.sonra);
    is_.hata = 0;
    d.olaylar.forEach((o) => olayIsle(o, is_));
    is_.sonra = d.son;
    if (d.olaylar.length) bildir();
    if (d.olaylar.some((o) => o.t === 'son')) { bitir(is_, d); return; }
  } catch {
    if (++is_.hata >= EN_COK_HATA) {
      if (s.isler.length === 1) hataGoster('Bilgisayara ulaşılamıyor. İş bilgisayarda sürüyor olabilir; geri gelince yeniden dene.');
      birak(is_);
      bitenler.delete(is_.id); // bağlantı gelince yeniden izlenebilsin
      s.panelAcik = true;
      bildir();
      return;
    }
  }
  setTimeout(() => yokla(is_), YOKLAMA_MS * Math.max(1, s.isler.length));
}

/** dogrudan: uygulamanın hazırladığı istek; yerel kurallar denenmeden modele gider. */
async function gonder(metin, { sesli = false, takip = false, dogrudan = false } = {}) {
  if (!dogrudan && await yerelDene(metin, sesli)) return;
  const soz = { tur: 'k', m: metin };
  ekle(soz);
  altyaziYaz(metin, true);
  ayarla('dusunuyor');
  try {
    const { id } = await api.asistanBaslat(metin, gecmisHazirla(), s.model, sesli, ekranDurumu(), takip);
    izle({ id, istem: metin, sesli, soz });
    altyaziYaz(metin);
    ayarla('bosta'); // iş arkada sürer; yeni istek hemen verilebilir
  } catch (h) {
    s.sohbet = false;
    hataGoster(h.message);
    s.panelAcik = true;
    ayarla('bosta');
  }
}

// ------------------------------------------------- hızlı (modelsiz) komutlar
async function baglamAl() {
  const v = await api.klasorler();
  const adaylar = [
    ...(v.gruplar || []).map((g) => ({ tur: 'grup', id: g.id, ad: g.ad })),
    ...v.klasorler.map((k) => ({ tur: 'klasor', id: k.id, ad: k.ad, grup: k.grup || null })),
  ];
  return { adaylar, mevcut: { klasor: (location.hash.match(/\/k\/([0-9a-f]{8})/) || [])[1] || null } };
}

/** Şef'in öğrendiği komut (sunucu eşler, modelsiz yeniden oynatır); öğrenilmemişse false (modele gider). */
async function ogrenilenDene(metin) {
  let r;
  try { r = await api.asistanHizli({ islem: 'ogrenilen', metin }); } catch { return false; }
  if (!r || !r.tamam) return false;
  if (r.ekran) window.dispatchEvent(new CustomEvent('dm:git', { detail: r.ekran }));
  ekle({ tur: 'k', m: metin });
  ekle({ tur: 'arac', ad: 'ogrenilen', ozet: r.ozet, durum: 'ok', gunluk: null, geriAlindi: false });
  tazele();
  sonEtkilesim = Date.now();
  return true;
}

/** Sunucunun modelsiz ayrıştırıcısı (sistem geneli dinleyiciyle aynı kurallar): "sesi 20 yap", "bugün ne var". */
async function sunucudaDene(metin, sesli) {
  if (uzakMi() || metin.split(/\s+/).length > 12) return false;
  let r;
  try { r = await api.asistanHizli({ islem: 'soz', metin }); } catch { return false; }
  if (!r || !r.tamam) return false;
  ekle({ tur: 'k', m: metin });
  if (r.konus) ekle({ tur: 'a', m: r.soz });
  else ekle({ tur: 'arac', ad: 'hizli', ozet: r.ozet, durum: 'ok', gunluk: null, geriAlindi: false });
  altyaziYaz(r.konus ? altyaziOzeti(r.soz) : r.ozet);
  if (sesli && r.konus) await soyle(r.soz);
  sonEtkilesim = Date.now();
  ayarla('bosta');
  return true;
}

/** Komut yerelde çözülürse yürütür (true); aksi hâlde false (metin asistan modeline gider). */
async function yerelDene(metin, sesli) {
  const telefon = telefonKomutu(metin); // telefon eki kancası (telefon-ek.js)
  if (telefon) { ekle({ tur: 'k', m: metin }); ekle({ tur: 'arac', ad: 'telefon', ozet: telefon, durum: 'ok', gunluk: null, geriAlindi: false }); sonEtkilesim = Date.now(); ayarla('bosta'); return true; }
  let baglam;
  try { baglam = await baglamAl(); } catch { return false; }
  // önce yerleşik kurallar, sonra kullanıcının hizli_komutlar.json kalıpları (ikisi de modelsiz)
  const niyet = coz(metin, baglam) || hizliKomutCoz(metin, await hizliKomutlarYukle(), baglam);
  if (!niyet) return (await ogrenilenDene(metin)) || (await sunucudaDene(metin, sesli));
  // yazıyla verilen eksik komutta soru sorulamaz: model halletsin
  const eksik = (niyet.tur === 'not' && (!niyet.hedef || !niyet.icerik)) || (niyet.tur === 'foto' && !niyet.hedef) || (niyet.tur === 'ac' && !niyet.hedef);
  if (eksik && !sesli) return false;
  s.sesli = sesli;
  ayarla('dusunuyor');
  let sonuc = null;
  try {
    sonuc = await yurut(niyet, {
      soyle: sesli ? soyle : () => Promise.resolve(),
      sor: sesli ? sor : async () => null,
      dinle: dinleTek, sade, adaylar: baglam.adaylar, yenile: tazele,
    });
  } catch (h) {
    hataGoster(h.message);
    panelAc();
  }
  s.sesli = false;
  if (!sonuc) {
    ayarla('bosta');
    return niyet.tur === 'not' || niyet.tur === 'foto';
  }
  ekle({ tur: 'k', m: metin });
  ekle({ tur: 'arac', ad: 'hizli', ozet: sonuc.ozet, durum: 'ok', gunluk: null, geriAlindi: false });
  if (niyet.tur !== 'iptal') sonEtkilesim = Date.now();
  ayarla('bosta'); // sürekli akıllı dinleme otomatik devam eder ("Masa" gerekmez)
  return true;
}

async function isDurdur(id) {
  try {
    await api.asistanIptal(id);
  } catch (h) {
    hataGoster(h.message);
  }
}

/** Okuma ya da dinleme sürüyorsa yalnız onu keser; değilse süren bütün işleri durdurur. */
async function durdur() {
  const sozde = s.durum === 'konusuyor' || s.durum === 'dinliyor';
  sirada.length = 0;
  s.sohbet = false;
  dinleyici?.iptal();
  dinleyici = null;
  sesiKes();
  onayKarti = null;
  ayarla('bosta');
  if (!sozde) await Promise.all(s.isler.map((i) => isDurdur(i.id)));
}

async function onayVer(m, karar) {
  degistir(m, { karar }); // iyimser: kart hemen kapanır, sunucu reddederse geri açılır
  bildir();
  try {
    await api.asistanOnay(m.is, m.id, karar);
    if (s.durum === 'onay' && !s.mesajlar.some((x) => x.tur === 'onay' && x.karar === null)) ayarla('bosta');
  } catch (h) {
    degistir(m, { karar: null });
    hataGoster(h.message);
    ayarla('onay');
  }
}

async function geriAl(kayitKimligi, kart = null) {
  await api.asistanGeri(kayitKimligi);
  if (kart) degistir(kart, { geriAlindi: true });
  tazele();
  bildir();
}

async function durumuYenile() {
  try {
    const d = await api.asistanDurum();
    s.hazir = d.hazir;
    s.kalan = d.kalan;
    s.sesVar = Boolean(d.ses);
    s.dinleVar = Boolean(d.dinle);
    // Ses seçimi bilgisayardaki ayardan gelir: arka plan dinleyicisiyle uygulama aynı sesle konuşsun
    if (['ema', 'ahmet', 'emel'].includes(d.ayarlar?.ses) && d.ayarlar.ses !== s.sesSesi) {
      s.sesSesi = d.ayarlar.ses;
      localStorage.setItem(SES_SESI_ANAHTARI, s.sesSesi);
      sesOnbellegi.clear();
    }
    const androidServis = Boolean(window.AndroidMasa?.servisAcik?.());
    s.arkaDinleme = androidServis || (!uzakMi() && Boolean(d.arka_dinleme));
    if (d.ses_profili) s.sesProfili = d.ses_profili;
    if (s.uyanik) hazirCumleleriYukle();
    uyanikGuncelle();
    if (!d.hazir && !s.mesajlar.some((m) => m.yok)) ekle({ tur: 'hata', m: 'Claude Code bu bilgisayarda bulunamadı.', yok: true });
    ozetIsle(d); // sayfa yenilendi ya da başka yerden başlamış işler var: kaldığı yerden izle
  } catch (h) {
    s.hazir = false;
    if (!s.mesajlar.some((m) => m.baglanti)) ekle({ tur: 'hata', m: h.message, baglanti: true });
  }
  bildir();
}

const panelAc = () => { s.panelAcik = true; bildir(); };
const panelKapat = () => { s.panelAcik = false; bildir(); };

function sohbetiTemizle() {
  if (s.isler.length) return;
  s.mesajlar.length = 0;
  s.sohbet = false;
  s.altyazi = '';
  try { localStorage.removeItem(KAYIT); } catch { /* */ }
  bildir();
}

export const asistan = {
  durum: s,
  abone: (f) => { aboneler.add(f); return () => aboneler.delete(f); },
  seviyeAbone: (f) => { seviyeAboneleri.add(f); return () => seviyeAboneleri.delete(f); },
  ayarla,
  modelSec: (model) => {
    if (!['akilli', 'guclu', 'hizli'].includes(model)) return;
    s.model = model;
    localStorage.setItem(MODEL_ANAHTARI, s.model);
    bildir();
  },
  sesAyarla: ({ ses, hiz } = {}) => {
    if (['ema', 'ahmet', 'emel'].includes(ses)) {
      s.sesSesi = ses;
      localStorage.setItem(SES_SESI_ANAHTARI, ses);
    }
    if (['0.9', '1.0', '1.15', '1.25'].includes(hiz)) {
      s.sesHizi = hiz;
      localStorage.setItem(SES_HIZI_ANAHTARI, hiz);
    }
    sesOnbellegi.clear();
    bildir();
  },
  siriKipiSec: (acik) => {
    s.siriKipi = Boolean(acik);
    localStorage.setItem(SIRI_ANAHTARI, s.siriKipi ? '1' : '0');
    bildir();
  },
  sohbetiTemizle,
  duyarlilikSec: (deger) => {
    if (!['yakin', 'dengeli', 'hassas'].includes(deger)) return;
    s.duyarlilik = deger;
    localStorage.setItem(DUYARLILIK_ANAHTARI, deger);
    bildir();
  },
  sesProfiliGuncelle: (p) => { if (p) { s.sesProfili = p; bildir(); } },
  dinlemeDuraklat: (dur) => { disDuraklama = Boolean(dur); uyanikGuncelle(); },
  yaz: (metin, { dogrudan = false } = {}) => gonder(metin, { sesli: false, dogrudan }),
  dinleDegistir,
  uyanikDegistir,
  durdur,
  isDurdur,
  onayVer,
  geriAl,
  gunluk: () => api.asistanGunluk(),
  tazele,
  durumuYenile,
  panelAc,
  panelKapat,
  panelDegistir: () => (s.panelAcik ? panelKapat() : panelAc()),
  calisiyor: () => s.durum !== 'bosta',
  tanimaVar: () => sesGirisVar(),
};
