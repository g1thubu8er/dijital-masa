// Asistan çekirdeği: konuşma durumu, iş yoklaması, onaylar, ses akışı. Arayüzden bağımsızdır (küre ve panel
// abone olur); ana ekrandan çıkılsa da iş ve konuşma kaybolmaz.
//
// durum: bosta | dinliyor | dusunuyor | konusuyor | onay

import { api } from '../api.js';
import { uzakMi } from '../uzak.js';
import { coz, ilgiliMi, sade, uyandirmaCoz } from './komutlar.js';
import {
  altyaziOzeti, dinle, evetHayir, kaydetVeCoz, kayitVar, konus, okumaVar, okunacak, sesCal, tanimaVar, uyanikDinle,
} from './ses.js';
import { yurut } from './yurut.js';

const KAYIT = 'tezgah:asistan';
const MODEL_ANAHTARI = 'tezgah:asistan-model';
const UYANIK_ANAHTARI = 'tezgah:asistan-uyanik';
// Sık söylenen kısa cümleler önceden üretilip bellekte tutulur: anında çalınır (sunucu sesi ~2 sn sürer)
const HAZIR_CUMLELER = ['Dinliyorum.', 'Tamam.', 'Hazır. Çek de.', 'Hangi kart?', 'Ne yazayım?', 'Ana ekran.', 'Takvim.', 'Bulamadım.'];
const YOKLAMA_MS = 700;
const EN_COK_HATA = 6; // üst üste yoklama hatası: bilgisayar kapanmış sayılır
const SAKLANAN = 30;
const ALTYAZI_MS = 9000;
const SOHBET_BEKLE_MS = 20_000; // sürekli sohbet kipinde ses gelmezse bu sürede uykuya döner
const SESSIZ_BELIRTEC = '[[SESSIZ]]';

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
  model: localStorage.getItem(MODEL_ANAHTARI) === 'hizli' ? 'hizli' : 'guclu',
  isId: null,
  sonra: 0,
  sesli: false,
  takip: false,
  sohbet: false, // birebir sürekli sohbet kipi: bir kez uyanınca tekrar "Masa" demeden konuşulur
  hata: 0,
  degisti: false,
  isteHata: false,
  sonCevap: '',
  sesVar: false,
  dinleVar: false, // sunucuda yerel faster-whisper hazır mı
  uyanik: localStorage.getItem(UYANIK_ANAHTARI) !== '0', // "Masa" deyince uyan: varsayılan AÇIK, düğmeyle kapatılırsa hatırlanır
};
let zamanlayici = null;
let altyaziZamani = null;
let dinleyici = null;
let konusmayiKes = null;
const aboneler = new Set();
const seviyeAboneleri = new Set();

const bildir = () => aboneler.forEach((f) => f());
const seviye = (v) => seviyeAboneleri.forEach((f) => f(v));

function ayarla(durum) {
  s.durum = durum;
  bildir();
  uyanikGuncelle();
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

function tazele() { // asistan veriyi değiştirdi: önbellekteki listeler eskimesin
  api.klasorler().catch(() => {});
  api.dizin().catch(() => {});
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
  if (sesOnbellegi.has(metin)) return sesOnbellegi.get(metin);
  const blob = await api.asistanSes(metin);
  if (HAZIR_CUMLELER.includes(metin)) sesOnbellegi.set(metin, blob);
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
  oku(`Onayın gerekiyor. ${okunacak(m.ozet).metin} Onaylıyor musun?`, () => {
    if (m.karar !== null || !tanimaVar) return;
    ayarla('dinliyor');
    dinleyici = dinle({
      seviye,
      bitti: (metin) => {
        dinleyici = null;
        const karar = evetHayir(metin);
        if (karar === null) { ayarla('onay'); oku('Anlayamadım; kartı ekrandan onayla ya da reddet.'); return; }
        onayVer(m, karar);
      },
      hata: () => { dinleyici = null; if (m.karar === null) ayarla('onay'); },
    });
  });
}

const sesGirisVar = () => (s.dinleVar && kayitVar) || tanimaVar;

/** Yüksek doğruluklu dinleme: sunucuda Whisper varsa VAD + faster-whisper, yoksa tarayıcı tanıması. */
function dinleAkilli({ ara = () => {}, bitti, hata, bekleMs = 10_000 }) {
  if (s.dinleVar && kayitVar) {
    return kaydetVeCoz({
      cozFn: (blob) => api.asistanDinle(blob),
      seviye,
      ara,
      bitti,
      hata,
      bekleMs,
    });
  }
  return dinle({ ara, seviye, bitti, hata });
}

/** Bir komut dinler ("Dinliyorum" sonrası, küreye dokununca ya da sürekli sohbet takibinde). */
function komutDinle({ takip = false } = {}) {
  if (!sesGirisVar()) { s.sohbet = false; ayarla('bosta'); return; }
  s.sohbet = true;
  ayarla('dinliyor');
  altyaziYaz(takip ? 'Sohbette · konuş…' : 'Dinliyorum…', true);
  dinleyici = dinleAkilli({
    bekleMs: takip ? SOHBET_BEKLE_MS : 10_000,
    ara: (metin) => altyaziYaz(metin, true),
    bitti: async (ham) => {
      dinleyici = null;
      const metin = String(ham || '').trim();
      if (!metin) { s.sohbet = false; ayarla('bosta'); return; }
      if (takip) {
        let baglam = { adaylar: [], mevcut: {} };
        try { baglam = await baglamAl(); } catch { /* ağ hatası */ }
        const karar = ilgiliMi(metin, baglam);
        if (karar === 'kapat') {
          s.sohbet = false;
          altyaziYaz('');
          ayarla('bosta');
          return;
        }
        if (karar === 'yoksay') {
          // Yan konuşma / gürültü: tepki verme, sohbet dinlemesine sessizce devam et
          if (s.sohbet) komutDinle({ takip: true });
          else ayarla('bosta');
          return;
        }
      }
      const temiz = uyandirmaCoz(metin);
      if (temiz === '') { await soyle('Dinliyorum.'); komutDinle({ takip: false }); return; }
      gonder(temiz || metin, { sesli: true, takip });
    },
    hata: (mesaj) => {
      dinleyici = null;
      s.sohbet = false;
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
  return dinleTek();
}

/** Küreye dokunma: dinlemeyi başlatır / bitirir, konuşmayı keser; tanıma yoksa paneli açar. */
function dinleDegistir() {
  if (s.durum === 'konusuyor') { sesiKes(); s.sohbet = false; ayarla('bosta'); return; }
  if (s.durum === 'dinliyor') { dinleyici?.durdur(); return; }
  if (s.durum !== 'bosta' || !sesGirisVar()) { panelAc(); return; }
  komutDinle({ takip: false });
}

// ------------------------------------------------------------- uyandırma sözü ("Masa")
let uyanikDenetim = null;

function uyanikGuncelle() {
  const olmali = s.uyanik && tanimaVar && s.durum === 'bosta' && !document.hidden;
  if (olmali && !uyanikDenetim) {
    uyanikDenetim = uyanikDinle({
      tetik: () => { seviye(0.6); },
      uyan: (kalan) => uyandi(kalan),
      hata: (mesaj) => { uyanikKapat(); hataGoster(mesaj); panelAc(); },
    });
  } else if (!olmali && uyanikDenetim) {
    uyanikDenetim.durdur();
    uyanikDenetim = null;
  }
}

async function uyandi(kalan) {
  uyanikDenetim?.durdur();
  uyanikDenetim = null;
  s.sohbet = true;
  ayarla('dinliyor'); // küre canlanır; uyanikGuncelle dinleyiciyi kapalı tutar
  if (kalan) { gonder(kalan, { sesli: true, takip: false }); return; }
  await soyle('Dinliyorum.');
  komutDinle({ takip: false });
}

function uyanikKapat() {
  s.uyanik = false;
  localStorage.setItem(UYANIK_ANAHTARI, '0');
  uyanikGuncelle();
  bildir();
}

async function uyanikDegistir() {
  if (s.uyanik) { uyanikKapat(); return; }
  if (!tanimaVar) { hataGoster('Bu tarayıcıda ses tanıma yok (Chrome gerekir).'); panelAc(); return; }
  s.uyanik = true;
  localStorage.setItem(UYANIK_ANAHTARI, '1');
  bildir();
  hazirCumleleriYukle();
  await soyle('Dinlemedeyim. Masa de.');
  ayarla('bosta');
}

document.addEventListener('visibilitychange', uyanikGuncelle);

// ------------------------------------------------------------------ iş
function hataGoster(mesaj) {
  ekle({ tur: 'hata', m: mesaj });
  altyaziYaz(mesaj);
}

function olayIsle(o) {
  if (o.t === 'metin') {
    ekle({ tur: 'a', m: o.m });
    s.sonCevap = o.m;
  } else if (o.t === 'arac') {
    ekle({ tur: 'arac', ad: o.ad, ozet: o.ozet, durum: o.durum, gunluk: o.gunluk || null, geriAlindi: false });
    if (o.durum === 'ok') altyaziYaz(o.ozet, true);
    if (o.durum === 'ok' && o.gunluk) s.degisti = true;
  } else if (o.t === 'git') {
    window.dispatchEvent(new CustomEvent('dm:git', { detail: o.hash })); // uygulama.js adresi doğrulayıp ekranı açar
  } else if (o.t === 'onay') {
    const m = { tur: 'onay', id: o.id, ozet: o.ozet, neden: o.neden, yerel: Boolean(o.yerel), karar: null };
    ekle(m);
    s.panelAcik = true;
    altyaziYaz('Onayın gerekiyor', true);
    ayarla('onay');
    if (s.sesli) sesliOnay(m);
  } else if (o.t === 'onay_sonuc') {
    const kart = s.mesajlar.find((m) => m.tur === 'onay' && m.id === o.id);
    if (kart) degistir(kart, { karar: o.karar });
    if (o.zaman_asimi) ekle({ tur: 'bilgi', m: 'Onay süresi doldu; işlem yapılmadı.' });
    if (s.durum === 'onay' || s.durum === 'dinliyor') { dinleyici?.iptal(); dinleyici = null; sesiKes(); ayarla('dusunuyor'); }
  } else if (o.t === 'hata') {
    ekle({ tur: 'hata', m: o.m });
    s.isteHata = true;
    altyaziYaz(o.m);
  }
}

function bitir(d) {
  clearTimeout(zamanlayici);
  const cevap = s.sonCevap.trim();
  const sessiz = cevap === SESSIZ_BELIRTEC;
  if (sessiz) {
    // Model bunu ilgisiz oda konuşması saydı: mesajı sessizce geri al, tepki verme
    const sonAsistan = s.mesajlar.lastIndexOf(s.mesajlar.findLast?.((m) => m.tur === 'a' && m.m.trim() === SESSIZ_BELIRTEC));
    if (sonAsistan >= 0) s.mesajlar.splice(sonAsistan, 1);
    const sonKul = s.mesajlar.lastIndexOf(s.mesajlar.findLast?.((m) => m.tur === 'k'));
    if (sonKul >= 0) s.mesajlar.splice(sonKul, 1);
    sakla();
  }
  const kul = d?.kullanim || {};
  if (!sessiz && kul.girdi) {
    ekle({ tur: 'bilgi', m: `${Math.max(1, Math.round((kul.girdi + (kul.cikti || 0)) / 1000))} bin token · ${Math.round((kul.sure_ms || 0) / 1000)} sn` });
  }
  s.isId = null;
  s.hata = 0;
  if (s.degisti) tazele();
  s.degisti = false;
  durumuYenile();
  if (s.isteHata) { s.panelAcik = true; s.sohbet = false; }
  const sesli = s.sesli;
  const hataOldu = s.isteHata;
  s.sesli = false;
  s.takip = false;
  s.isteHata = false;
  if (sessiz) {
    if (s.sohbet && sesGirisVar()) komutDinle({ takip: true });
    else ayarla('bosta');
    return;
  }
  if (cevap) altyaziYaz(altyaziOzeti(cevap));
  const devamEt = () => {
    if (sesli && s.sohbet && !hataOldu && sesGirisVar()) komutDinle({ takip: true });
    else { s.sohbet = false; ayarla('bosta'); }
  };
  if (sesli && cevap) {
    const { metin, kisaldi } = okunacak(cevap);
    if (kisaldi) s.panelAcik = true;
    const ek = kisaldi && !/ekranda/i.test(metin) ? ' Ayrıntıları ekranda gösterdim.' : '';
    oku(metin + ek, devamEt);
  } else {
    devamEt();
  }
}

async function yokla() {
  if (!s.isId) return;
  try {
    const d = await api.asistanIs(s.isId, s.sonra);
    s.hata = 0;
    d.olaylar.forEach(olayIsle);
    s.sonra = d.son;
    if (d.olaylar.length) bildir();
    if (d.olaylar.some((o) => o.t === 'son')) { bitir(d); return; }
  } catch {
    if (++s.hata >= EN_COK_HATA) {
      hataGoster('Bilgisayara ulaşılamıyor. İş bilgisayarda sürüyor olabilir; geri gelince yeniden dene.');
      s.isId = null;
      s.panelAcik = true;
      ayarla('bosta');
      return;
    }
  }
  zamanlayici = setTimeout(yokla, YOKLAMA_MS);
}

async function gonder(metin, { sesli = false, takip = false } = {}) {
  if (await yerelDene(metin, sesli)) return;
  ekle({ tur: 'k', m: metin });
  s.sesli = sesli;
  s.takip = takip;
  s.sonCevap = '';
  s.isteHata = false;
  altyaziYaz(metin, true);
  ayarla('dusunuyor');
  try {
    const { id } = await api.asistanBaslat(metin, gecmisHazirla(), s.model, sesli, ekranDurumu(), takip);
    s.isId = id;
    s.sonra = 0;
    yokla();
  } catch (h) {
    s.sesli = false;
    s.takip = false;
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

/** Komut yerelde çözülürse yürütür (true); aksi hâlde false (metin asistan modeline gider). */
async function yerelDene(metin, sesli) {
  let baglam;
  try { baglam = await baglamAl(); } catch { return false; }
  const niyet = coz(metin, baglam);
  if (!niyet) return false;
  // yazıyla verilen eksik komutta soru sorulamaz: model halletsin
  const eksik = (niyet.tur === 'not' && (!niyet.hedef || !niyet.icerik)) || (niyet.tur === 'foto' && !niyet.hedef) || (niyet.tur === 'ac' && !niyet.hedef);
  if (eksik && !sesli) return false;
  s.sesli = sesli;
  s.isteHata = false;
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
    if (sesli && s.sohbet && sesGirisVar()) komutDinle({ takip: true });
    else { s.sohbet = false; ayarla('bosta'); }
    return niyet.tur === 'not' || niyet.tur === 'foto';
  }
  ekle({ tur: 'k', m: metin });
  ekle({ tur: 'arac', ad: 'hizli', ozet: sonuc.ozet, durum: 'ok', gunluk: null, geriAlindi: false });
  if (niyet.tur === 'iptal') {
    s.sohbet = false;
    ayarla('bosta');
  } else if (sesli && s.sohbet && sesGirisVar()) {
    komutDinle({ takip: true }); // tek seferde bitirme: tekrar "Masa" demeden sonraki komutu dinle
  } else {
    ayarla('bosta');
  }
  return true;
}

async function durdur() {
  s.sohbet = false;
  dinleyici?.iptal();
  dinleyici = null;
  sesiKes();
  if (!s.isId) { ayarla('bosta'); return; }
  try {
    await api.asistanIptal(s.isId);
  } catch (h) {
    hataGoster(h.message);
  }
}

async function onayVer(m, karar) {
  degistir(m, { karar }); // iyimser: kart hemen kapanır, sunucu reddederse geri açılır
  bildir();
  try {
    await api.asistanOnay(s.isId, m.id, karar);
    if (s.durum === 'onay') ayarla('dusunuyor');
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
    if (s.uyanik) hazirCumleleriYukle();
    uyanikGuncelle();
    if (!d.hazir && !s.mesajlar.some((m) => m.yok)) ekle({ tur: 'hata', m: 'Claude Code bu bilgisayarda bulunamadı.', yok: true });
    if (d.calisan && !s.isId) { // sayfa yenilendi ya da başka cihazdan başlamış bir iş var: kaldığı yerden izle
      s.isId = d.calisan;
      s.sonra = 0;
      s.sesli = false;
      ayarla('dusunuyor');
      yokla();
    }
  } catch (h) {
    s.hazir = false;
    if (!s.mesajlar.some((m) => m.baglanti)) ekle({ tur: 'hata', m: h.message, baglanti: true });
  }
  bildir();
}

const panelAc = () => { s.panelAcik = true; bildir(); };
const panelKapat = () => { s.panelAcik = false; bildir(); };

export const asistan = {
  durum: s,
  abone: (f) => { aboneler.add(f); return () => aboneler.delete(f); },
  seviyeAbone: (f) => { seviyeAboneleri.add(f); return () => seviyeAboneleri.delete(f); },
  ayarla,
  modelSec: (model) => { s.model = model === 'guclu' ? 'guclu' : 'hizli'; localStorage.setItem(MODEL_ANAHTARI, s.model); bildir(); },
  yaz: (metin) => gonder(metin, { sesli: false }),
  dinleDegistir,
  uyanikDegistir,
  durdur,
  onayVer,
  geriAl,
  gunluk: () => api.asistanGunluk(),
  tazele,
  durumuYenile,
  panelAc,
  panelKapat,
  panelDegistir: () => (s.panelAcik ? panelKapat() : panelAc()),
  calisiyor: () => s.durum !== 'bosta',
  tanimaVar,
};
