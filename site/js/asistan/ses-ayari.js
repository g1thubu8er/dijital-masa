// Ses duyarlılığı, dış ses koruması ve kişisel ses profili ("Benim Sesim") ayar penceresi.
// 3 kısa cümleyle kullanıcının ses tonundan ECAPA-TDNN profili çıkarır; dış ses ve yabancı konuşmaları eler.

import { api } from '../api.js';
import { bildir, el, hataBildir, ikon, onayla, pencereKur } from '../ortak.js';
import { asistan } from './cekirdek.js';
import { DUYARLILIK_AYARLARI, kayitVar, sesOrnegiKaydet } from './ses.js';

const ORNEK_CUMLELER = [
  'İFTAM grubuna gir ve notları aç.',
  'Devre Teorisi sınavına kaç gün kaldı?',
  'Yarın saat dokuz için hatırlatma kur.',
];

const ESIK_SECENEK = [
  ['esnek', 'Esnek (%42)'],
  ['dengeli', 'Dengeli (%52)'],
  ['siki', 'Sıkı (%62)'],
];

const SES_SECENEK = [
  ['ahmet', 'Ahmet'],
  ['emel', 'Emel'],
];

const HIZ_SECENEK = [
  ['0.9', '0.9×'],
  ['1.0', '1.0×'],
  ['1.15', '1.15×'],
  ['1.25', '1.25×'],
];

export async function sesAyariAc() {
  if (document.querySelector('dialog.ses-ayari-pencere[open]')) return;
  asistan.dinlemeDuraklat(true);

  let profil = { ...asistan.durum.sesProfili };
  let genelAyar = {
    model: asistan.durum.model,
    ses: asistan.durum.sesSesi,
    hiz: asistan.durum.sesHizi,
    duyarlilik: asistan.durum.duyarlilik,
    dogrudan_komut: true,
    takip_sn: 120,
    yanki_iptali: true,
    muzik_kis: true,
    askida: false,
  };
  try {
    const [p, g] = await Promise.all([
      api.asistanSesProfili().catch(() => null),
      api.asistanAyarlar().catch(() => null),
    ]);
    if (p) { profil = p; asistan.sesProfiliGuncelle(profil); }
    if (g) { genelAyar = { ...genelAyar, ...g }; }
  } catch { /* mevcut durumla aç */ }

  async function genelKaydet(parca, mesaj = '') {
    genelAyar = { ...genelAyar, ...parca };
    try {
      genelAyar = await api.asistanAyarlarKaydet(parca);
      if (mesaj) bildir(mesaj);
    } catch (h) {
      hataBildir(h);
    }
  }

  let aktifKayit = null;
  let izlemeAkis = null;
  let izlemeCtx = null;
  let izlemeSaat = null;

  // --------------------------------------------------- 1. Dış ses koruması (duyarlılık)
  const seviyeDolgu = el('i', { class: 'ses-olcer-dolgu' });
  const esikIsaret = el('span', { class: 'ses-olcer-esik', 'aria-hidden': 'true' });
  const olcer = el('div', { class: 'ses-olcer', 'aria-label': 'Canlı mikrofon seviyesi' }, seviyeDolgu, esikIsaret);
  const olcerNot = el('span', { class: 'mono soluk ses-not' });

  const duyarlilikSecici = el('div', { class: 'secici', role: 'radiogroup', 'aria-label': 'Dış ses koruması' },
    Object.entries(DUYARLILIK_AYARLARI).flatMap(([anahtar, a]) => {
      const id = `duy-${anahtar}`;
      const r = el('input', { type: 'radio', name: 'duyarlilik', id, value: anahtar, checked: asistan.durum.duyarlilik === anahtar });
      r.addEventListener('change', () => {
        if (!r.checked) return;
        asistan.duyarlilikSec(anahtar);
        genelKaydet({ duyarlilik: anahtar });
        esikGuncelle();
      });
      return [r, el('label', { for: id, text: a.ad })];
    }));

  function esikGuncelle() {
    const a = DUYARLILIK_AYARLARI[asistan.durum.duyarlilik] || DUYARLILIK_AYARLARI.dengeli;
    const oran = Math.min(92, Math.max(8, Math.round((a.tabanMin / 0.08) * 100)));
    esikIsaret.style.left = `${oran}%`;
    olcerNot.textContent = asistan.durum.duyarlilik === 'yakin'
      ? 'Yalnız mikrofona yakın ve net konuşma geçer; TV / uzak oda sesini engeller.'
      : asistan.durum.duyarlilik === 'hassas'
        ? 'Kısık ses ve uzak mesafeyi yakalar; sessiz ortamlar için uygundur.'
        : 'Masa başı konuşma için dengeli dış ses koruması.';
  }

  function canliOlcerBaslat() {
    if (!kayitVar) return;
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then((stream) => {
        if (!pencere.open || aktifKayit) { stream.getTracks().forEach((t) => t.stop()); return; }
        izlemeAkis = stream;
        izlemeCtx = new (window.AudioContext || window.webkitAudioContext)();
        const analiz = izlemeCtx.createAnalyser();
        analiz.fftSize = 1024;
        izlemeCtx.createMediaStreamSource(stream).connect(analiz);
        const buf = new Float32Array(analiz.fftSize);
        izlemeSaat = setInterval(() => {
          if (!izlemeCtx || aktifKayit) return;
          analiz.getFloatTimeDomainData(buf);
          let top = 0;
          for (let i = 0; i < buf.length; i += 1) top += buf[i] * buf[i];
          const rms = Math.sqrt(top / buf.length);
          seviyeDolgu.style.width = `${Math.min(100, Math.round((rms / 0.08) * 100))}%`;
        }, 50);
      }).catch(() => {});
  }

  function canliOlcerDurdur() {
    clearInterval(izlemeSaat);
    izlemeAkis?.getTracks().forEach((t) => t.stop());
    izlemeCtx?.close().catch(() => {});
    izlemeSaat = null;
    izlemeAkis = null;
    izlemeCtx = null;
  }

  // --------------------------------------------------- 2. Benim sesim (kişisel ses kilidi)
  const profilDurumYazi = el('p', { class: 'mono soluk ses-durum-yazi' });
  const cumleKutu = el('p', { class: 'ses-ornek-cumle' });
  const sonucYazi = el('p', { class: 'mono ses-test-sonuc', hidden: true });

  const kilitKutu = el('input', { type: 'checkbox', id: 'ses-kilit-etkin' });
  const kilitEtiket = el('label', { class: 'ses-kilit-satir', for: 'ses-kilit-etkin' },
    kilitKutu, el('span', { text: 'Yalnız benim sesime yanıt ver' }));

  const esikSecici = el('div', { class: 'secici', role: 'radiogroup', 'aria-label': 'Ses eşleşme eşiği' },
    ESIK_SECENEK.flatMap(([deger, ad]) => {
      const id = `esik-${deger}`;
      const r = el('input', { type: 'radio', name: 'ses-esik', id, value: deger, checked: profil.esik === deger });
      r.addEventListener('change', async () => {
        if (!r.checked) return;
        try {
          profil = await api.asistanSesProfiliAyar({ esik: deger });
          asistan.sesProfiliGuncelle(profil);
          profilCiz();
        } catch (h) { hataBildir(h); }
      });
      return [r, el('label', { for: id, text: ad })];
    }));

  kilitKutu.addEventListener('change', async () => {
    try {
      profil = await api.asistanSesProfiliAyar({ etkin: kilitKutu.checked });
      asistan.sesProfiliGuncelle(profil);
      profilCiz();
      bildir(profil.etkin ? 'Kişisel ses kilidi açıldı' : 'Kişisel ses kilidi kapatıldı');
    } catch (h) {
      kilitKutu.checked = profil.etkin;
      hataBildir(h);
    }
  });

  const kaydetDugme = el('button', { class: 'dugme dugme-birincil', type: 'button', on: { click: () => ornekKaydet() } }, ikon('mikrofon'), 'Ses örneği kaydet');
  const testDugme = el('button', { class: 'dugme', type: 'button', on: { click: () => sesTestEt() } }, 'Test et');
  const sifirlaDugme = el('button', { class: 'dugme', type: 'button', text: 'Sıfırla', on: { click: () => profilSifirla() } });

  function profilCiz() {
    const n = profil.ornek_sayisi || 0;
    const siradaki = ORNEK_CUMLELER[n % ORNEK_CUMLELER.length];
    profilDurumYazi.textContent = n === 0
      ? 'Henüz tanıtılmadı · En az 2–3 kısa cümle kaydedince yalnız senin sesine kilitlenir.'
      : `${n} / 3 örnek kayıtlı · ${profil.etkin ? 'Aktif (yabancı sesler elenir)' : 'Kapalı'}`;
    cumleKutu.textContent = n < 3
      ? `Örnek ${n + 1}/3 — Bunu oku: “${siradaki}”`
      : `İstersen ek örnek kaydedebilirsin: “${siradaki}”`;
    kilitKutu.checked = Boolean(profil.etkin);
    kilitKutu.disabled = n === 0;
    testDugme.hidden = n === 0;
    sifirlaDugme.hidden = n === 0;
    const radio = esikSecici.querySelector(`input[value="${profil.esik}"]`);
    if (radio) radio.checked = true;
  }

  async function kisaKayitYap(dugme, etiket, beklemeYazi) {
    if (aktifKayit) { aktifKayit.bitir(); return null; }
    if (!kayitVar) { bildir('Bu tarayıcı mikrofon kaydını desteklemiyor'); return null; }
    canliOlcerDurdur();
    dugme.textContent = 'Konuş… (bitirmek için bas)';
    sonucYazi.hidden = false;
    sonucYazi.textContent = beklemeYazi;
    aktifKayit = sesOrnegiKaydet({
      sureMs: 4000,
      seviye: (rms) => { seviyeDolgu.style.width = `${Math.min(100, Math.round((rms / 0.08) * 100))}%`; },
    });
    try {
      const blob = await aktifKayit.sonuc;
      return blob;
    } finally {
      aktifKayit = null;
      dugme.replaceChildren(ikon('mikrofon'), etiket);
      seviyeDolgu.style.width = '0%';
      canliOlcerBaslat();
    }
  }

  async function ornekKaydet() {
    try {
      const blob = await kisaKayitYap(kaydetDugme, 'Ses örneği kaydet', '3–4 saniye normal ses tonunla oku…');
      if (!blob) return;
      sonucYazi.textContent = 'Ses profili çıkarılıyor…';
      profil = await api.asistanSesProfiliOrnek(blob);
      asistan.sesProfiliGuncelle(profil);
      profilCiz();
      sonucYazi.textContent = `Örnek ${profil.ornek_sayisi} kaydedildi (${profil.sure} sn)${profil.etkin ? ' · Ses kilidi aktif!' : ''}`;
    } catch (h) {
      sonucYazi.textContent = h.message;
    }
  }

  async function sesTestEt() {
    try {
      const blob = await kisaKayitYap(testDugme, 'Test et', 'Herhangi bir cümle söyle…');
      if (!blob) return;
      sonucYazi.textContent = 'Karşılaştırılıyor…';
      const s = await api.asistanSesProfiliTest(blob);
      const yuzde = Math.round((s.benzerlik || 0) * 100);
      const esikYuzde = Math.round((s.esik_degeri || 0.52) * 100);
      sonucYazi.textContent = s.gecti
        ? `Benzerlik %${yuzde} (eşik %${esikYuzde}) · Senin sesin ✓`
        : `Benzerlik %${yuzde} (eşik %${esikYuzde}) · Dış ses olarak engellendi ✕`;
    } catch (h) {
      sonucYazi.textContent = h.message;
    }
  }

  async function profilSifirla() {
    const evet = await onayla({ baslik: 'Ses profili silinsin mi?', metin: 'Kayıtlı ses örnekleri kaldırılır ve ses kilidi kapanır.', evet: 'Sıfırla' });
    if (!evet) return;
    try {
      profil = await api.asistanSesProfiliSil();
      asistan.sesProfiliGuncelle(profil);
      sonucYazi.hidden = true;
      profilCiz();
      bildir('Ses profili sıfırlandı');
    } catch (h) { hataBildir(h); }
  }

  // --------------------------------------------------- 3. Arka plan, müzik/yankı iptali, ses ve hız
  const servisDurum = el('p', {
    class: 'mono soluk ses-durum-yazi',
    text: asistan.durum.arkaDinleme
      ? (genelAyar.askida
        ? 'Sistem servisi ASKIDA · Uyandırmak için “Masa selamun aleyküm” de'
        : 'Sistem servisi AKTİF · Askıya almak için “Teşekkürler Masa” de')
      : 'Tarayıcı dinleme kipi · Sistem servisi çalışmıyor',
  });

  const anahtarKutu = (id, etiket, baslangic, degisti) => {
    const cb = el('input', { type: 'checkbox', id, checked: Boolean(baslangic) });
    cb.addEventListener('change', () => degisti(cb.checked));
    return el('label', { class: 'ses-kilit-satir', for: id }, cb, el('span', { text: etiket }));
  };

  const askiSatir = anahtarKutu(
    'as-askida',
    'Asistanı askıya al (yalnız “Masa selamun aleyküm” ile uyanır)',
    genelAyar.askida,
    (v) => {
      genelKaydet({ askida: v }, v ? 'Asistan askıya alındı' : 'Asistan aktifleştirildi');
      if (asistan.durum.arkaDinleme) {
        servisDurum.textContent = v
          ? 'Sistem servisi ASKIDA · Uyandırmak için “Masa selamun aleyküm” de'
          : 'Sistem servisi AKTİF · Askıya almak için “Teşekkürler Masa” de';
      }
    },
  );

  const aecSatir = anahtarKutu(
    'as-aec-etkin',
    'Hoparlör / müzik yankı iptali (WebRTC AEC — müzik açıkken seni duyar)',
    genelAyar.yanki_iptali,
    (v) => genelKaydet({ yanki_iptali: v }, v ? 'Müzik/yankı iptali açıldı' : 'Müzik/yankı iptali kapatıldı'),
  );
  const muzikKisSatir = anahtarKutu(
    'as-muzik-kis',
    'Asistan yanıt verirken hoparlördeki müziği otomatik kıs',
    genelAyar.muzik_kis,
    (v) => genelKaydet({ muzik_kis: v }, v ? 'Otomatik müzik kısma açıldı' : 'Otomatik müzik kısma kapatıldı'),
  );
  const dogrudanSatir = anahtarKutu(
    'as-dogrudan-komut',
    '“Masa” demeden doğrudan komut algıla',
    genelAyar.dogrudan_komut,
    (v) => {
      asistan.siriKipiSec(!v);
      genelKaydet({ dogrudan_komut: v }, v ? 'Doğrudan komut algılama açıldı' : 'Yalnız “Masa” ile uyandırma');
    },
  );

  const takipSecici = el('div', { class: 'secici', role: 'radiogroup', 'aria-label': 'Sohbet takip süresi' },
    [[30, '30 sn'], [120, '2 dk'], [300, '5 dk']].flatMap(([sn, ad]) => {
      const id = `takip-sn-${sn}`;
      const r = el('input', { type: 'radio', name: 'takip-sn', id, value: String(sn), checked: Number(genelAyar.takip_sn) === sn });
      r.addEventListener('change', () => { if (r.checked) genelKaydet({ takip_sn: sn }, `Takip penceresi ${ad}`); });
      return [r, el('label', { for: id, text: ad })];
    }));

  const modelSecici = el('div', { class: 'secici', role: 'radiogroup', 'aria-label': 'Asistan modeli' },
    [['akilli', 'Akıllı (Sonnet)'], ['hizli', 'Hızlı (Haiku)']].flatMap(([deger, ad]) => {
      const id = `genel-model-${deger}`;
      const r = el('input', { type: 'radio', name: 'genel-model', id, value: deger, checked: (genelAyar.model === 'hizli' ? 'hizli' : 'akilli') === deger });
      r.addEventListener('change', () => {
        if (!r.checked) return;
        asistan.modelSec(deger);
        genelKaydet({ model: deger }, `Model: ${ad}`);
      });
      return [r, el('label', { for: id, text: ad })];
    }));

  const sesSecici = el('div', { class: 'secici', role: 'radiogroup', 'aria-label': 'Asistan sesi' },
    SES_SECENEK.flatMap(([deger, ad]) => {
      const id = `tts-ses-${deger}`;
      const r = el('input', { type: 'radio', name: 'tts-ses', id, value: deger, checked: (genelAyar.ses || asistan.durum.sesSesi) === deger });
      r.addEventListener('change', () => {
        if (!r.checked) return;
        asistan.sesAyarla({ ses: deger });
        genelKaydet({ ses: deger });
      });
      return [r, el('label', { for: id, text: ad })];
    }));
  const hizSecici = el('div', { class: 'secici', role: 'radiogroup', 'aria-label': 'Okuma hızı' },
    HIZ_SECENEK.flatMap(([deger, ad]) => {
      const id = `tts-hiz-${deger.replace('.', '_')}`;
      const r = el('input', { type: 'radio', name: 'tts-hiz', id, value: deger, checked: String(genelAyar.hiz || asistan.durum.sesHizi) === deger });
      r.addEventListener('change', () => {
        if (!r.checked) return;
        asistan.sesAyarla({ hiz: deger });
        genelKaydet({ hiz: deger });
      });
      return [r, el('label', { for: id, text: ad })];
    }));

  const kapatDugme = el('button', { class: 'dugme', type: 'button', text: 'Kapat', on: { click: () => pencere.close() } });
  const pencere = pencereKur(
    el('h2', { text: 'Asistan Genel Ayarları' }),
    el('section', { class: 'ses-bolum' },
      el('strong', { text: '1. Arka plan dinleme ve müzik/yankı iptali' }),
      servisDurum,
      askiSatir,
      aecSatir,
      muzikKisSatir,
      dogrudanSatir,
      el('span', { class: 'mono soluk ses-not', text: 'Tekrar “Masa” demeden sohbete devam süresi:' }),
      takipSecici),
    el('section', { class: 'ses-bolum' },
      el('strong', { text: '2. Mikrofon duyarlılığı' }),
      duyarlilikSecici,
      olcer,
      olcerNot),
    el('section', { class: 'ses-bolum' },
      el('strong', { text: '3. Benim sesim (kişisel ses kilidi)' }),
      profilDurumYazi,
      kilitEtiket,
      esikSecici,
      cumleKutu,
      sonucYazi,
      el('div', { class: 'ses-dugmeler' }, kaydetDugme, testDugme, sifirlaDugme)),
    el('section', { class: 'ses-bolum' },
      el('strong', { text: '4. Model, ses ve okuma hızı' }),
      modelSecici,
      sesSecici,
      hizSecici),
    el('div', { class: 'pencere-eylemler' }, kapatDugme),
  );
  pencere.classList.add('ses-ayari-pencere');
  pencere.addEventListener('close', () => {
    aktifKayit?.iptal();
    canliOlcerDurdur();
    asistan.dinlemeDuraklat(false);
  });

  esikGuncelle();
  profilCiz();
  pencere.showModal();
  canliOlcerBaslat();
}
