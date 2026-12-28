// Ses duyarlılığı, dış ses koruması ve kişisel ses profili ("Benim Sesim") ayar penceresi.
// 3 kısa cümleyle kullanıcının ses tonundan ECAPA-TDNN profili çıkarır; dış ses ve yabancı konuşmaları eler.

import { api } from '../api.js';
import { bildir, el, hataBildir, ikon, onayla, pencereKur } from '../ortak.js';
import { uzakMi } from '../uzak.js';
import { asistan } from './cekirdek.js';
import { tokenTakibi } from './isler.js';
import { hatiraIcerik } from './hatira.js';
import { ogrenilenlerIcerik } from './ogrenilenler.js';
import { DUYARLILIK_AYARLARI, kayitVar, sesOrnegiKaydet } from './ses.js';

const ORNEK_CUMLELER = [
  'İFTAM grubuna gir ve notları aç.',
  'Devre Teorisi sınavına kaç gün kaldı?',
  'Yarın saat dokuz için hatırlatma kur.',
];

const ESIK_SECENEK = [
  ['esnek', 'Esnek (%48)'],
  ['dengeli', 'Dengeli (%56)'],
  ['siki', 'Sıkı (%64)'],
];

const SES_SECENEK = [
  ['ema', 'Atlas'],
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
    takip_sn: 25,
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

  // ------------------------------------------------------------ görünüm yardımcıları
  // Eşit genişlikli bölümlü seçici; seçili dilimin arkasında kayan bir hap durur (CSS :has ile, JS ölçümü yok).
  const segment = (ad, etiket, secenekler, secili, degisti) => {
    const kap = el('div', { class: 'as-segment', role: 'radiogroup', 'aria-label': etiket, style: `--adet:${secenekler.length}` });
    secenekler.forEach(([deger, yazi]) => {
      const id = `${ad}-${String(deger).replace('.', '_')}`;
      const r = el('input', { type: 'radio', name: ad, id, value: String(deger), checked: String(secili) === String(deger) });
      r.addEventListener('change', () => { if (r.checked) degisti(deger, yazi); });
      kap.append(r, el('label', { for: id, text: yazi }));
    });
    return kap;
  };

  // Başlık + açıklama solda, anahtar (switch) sağda; satırın tamamı tıklanır.
  const anahtarSatir = (id, baslik, aciklama, baslangic, degisti) => {
    const cb = el('input', { type: 'checkbox', role: 'switch', id, class: 'as-anahtar', checked: Boolean(baslangic) });
    cb.addEventListener('change', () => degisti(cb.checked));
    return { kutu: cb, satir: el('label', { class: 'as-satir', for: id },
      el('span', { class: 'as-satir-yazi' },
        el('span', { class: 'as-satir-baslik', text: baslik }),
        aciklama && el('span', { class: 'as-satir-not', text: aciklama })),
      cb) };
  };

  // Başlık üstte, denetim altta tam genişlikte (segment gibi geniş denetimler için).
  const alanSatir = (baslik, aciklama, denetim) => el('div', { class: 'as-alan' },
    el('span', { class: 'as-satir-yazi' },
      el('span', { class: 'as-satir-baslik', text: baslik }),
      aciklama && el('span', { class: 'as-satir-not', text: aciklama })),
    denetim);

  const kart = (ikonAdi, baslik, aciklama, ...icerik) => el('section', { class: 'as-kart' },
    el('header', { class: 'as-kart-bas' },
      el('span', { class: 'as-kart-ikon', 'aria-hidden': 'true' }, ikon(ikonAdi)),
      el('div', {}, el('h3', { text: baslik }), el('p', { text: aciklama }))),
    ...icerik);

  // --------------------------------------------------- 1. Dış ses koruması (duyarlılık)
  const seviyeDolgu = el('i', { class: 'ses-olcer-dolgu' });
  const esikIsaret = el('span', { class: 'ses-olcer-esik', 'aria-hidden': 'true' });
  const olcer = el('div', { class: 'ses-olcer', 'aria-label': 'Canlı mikrofon seviyesi' }, seviyeDolgu, esikIsaret);
  const olcerNot = el('span', { class: 'as-satir-not' });

  const duyarlilikSecici = segment('duyarlilik', 'Dış ses koruması',
    Object.entries(DUYARLILIK_AYARLARI).map(([anahtar, a]) => [anahtar, a.ad]),
    asistan.durum.duyarlilik,
    (anahtar) => {
      asistan.duyarlilikSec(anahtar);
      genelKaydet({ duyarlilik: anahtar });
      esikGuncelle();
    });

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
  const profilDurumYazi = el('span', { class: 'as-satir-not' });
  const adimlar = el('div', { class: 'as-adimlar', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'));
  const cumleKutu = el('blockquote', { class: 'as-cumle' });
  const sonucYazi = el('p', { class: 'as-sonuc', hidden: true, role: 'status' });

  const kilit = anahtarSatir('ses-kilit-etkin', 'Yalnız benim sesime yanıt ver', 'Kayıtlı ses profiline uymayan konuşmalar yok sayılır.', profil.etkin, async (v) => {
    try {
      profil = await api.asistanSesProfiliAyar({ etkin: v });
      asistan.sesProfiliGuncelle(profil);
      profilCiz();
      bildir(profil.etkin ? 'Kişisel ses kilidi açıldı' : 'Kişisel ses kilidi kapatıldı');
    } catch (h) {
      kilitKutu.checked = profil.etkin;
      hataBildir(h);
    }
  });
  const kilitKutu = kilit.kutu;

  const esikSecici = segment('ses-esik', 'Ses eşleşme eşiği', ESIK_SECENEK, profil.esik, async (deger) => {
    try {
      profil = await api.asistanSesProfiliAyar({ esik: deger });
      asistan.sesProfiliGuncelle(profil);
      profilCiz();
    } catch (h) { hataBildir(h); }
  });

  const kaydetDugme = el('button', { class: 'dugme dugme-birincil', type: 'button', on: { click: () => ornekKaydet() } }, ikon('mikrofon'), 'Ses örneği kaydet');
  const testDugme = el('button', { class: 'dugme', type: 'button', on: { click: () => sesTestEt() } }, ikon('tik'), 'Test et');
  const sifirlaDugme = el('button', { class: 'dugme as-dugme-sessiz', type: 'button', on: { click: () => profilSifirla() } }, ikon('tekrar'), 'Sıfırla');

  function profilCiz() {
    const n = profil.ornek_sayisi || 0;
    const siradaki = ORNEK_CUMLELER[n % ORNEK_CUMLELER.length];
    profilDurumYazi.textContent = n === 0
      ? 'Henüz tanıtılmadı · En az 2–3 kısa cümle kaydedince yalnız senin sesine kilitlenir.'
      : `${n >= 3 ? n : `${n} / 3`} örnek kayıtlı · ${profil.etkin ? 'Aktif (yabancı sesler elenir)' : 'Kapalı'}`;
    [...adimlar.children].forEach((nokta, i) => nokta.classList.toggle('dolu', i < n));
    cumleKutu.replaceChildren(
      el('span', { class: 'as-cumle-etiket', text: n < 3 ? `Örnek ${n + 1}/3 · Bunu oku` : 'İstersen ek örnek kaydet' }),
      `“${siradaki}”`);
    kilitKutu.checked = Boolean(profil.etkin);
    kilitKutu.disabled = n === 0;
    kilit.satir.classList.toggle('pasif', n === 0);
    testDugme.hidden = n === 0;
    sifirlaDugme.hidden = n === 0;
    const radio = esikSecici.querySelector(`input[value="${profil.esik}"]`);
    if (radio) radio.checked = true;
  }

  async function kisaKayitYap(dugme, etiket, beklemeYazi, ikonAdi = 'mikrofon') {
    if (aktifKayit) { aktifKayit.bitir(); return null; }
    if (!kayitVar) { bildir('Bu tarayıcı mikrofon kaydını desteklemiyor'); return null; }
    canliOlcerDurdur();
    dugme.replaceChildren(ikon('dur'), 'Konuş… (bitirmek için bas)');
    dugme.classList.add('as-kayitta');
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
      dugme.classList.remove('as-kayitta');
      dugme.replaceChildren(ikon(ikonAdi), etiket);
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
      const blob = await kisaKayitYap(testDugme, 'Test et', 'Herhangi bir cümle söyle…', 'tik');
      if (!blob) return;
      sonucYazi.textContent = 'Karşılaştırılıyor…';
      const s = await api.asistanSesProfiliTest(blob);
      const yuzde = Math.round((s.benzerlik || 0) * 100);
      const esikYuzde = Math.round((s.esik_degeri || 0.52) * 100);
      const tabanYuzde = Math.round((s.taban_degeri || 0) * 100);
      sonucYazi.textContent = s.gecti
        ? `Benzerlik %${yuzde} (eşik %${esikYuzde}) · Senin sesin ✓`
        : s.bolge === 'belirsiz'
          ? `Benzerlik %${yuzde} (eşik %${esikYuzde}, alt sınır %${tabanYuzde}) · Belirsiz: “Atlas” diyerek seslenirsen kabul edilir`
          : `Benzerlik %${yuzde} (alt sınır %${tabanYuzde}) · Dış ses olarak engellendi ✕`;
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
  // Başlıktaki durum hapı + dinleme kartındaki açıklama birlikte güncellenir.
  const durumCip = el('span', { class: 'as-cip', role: 'status' }, el('i', { class: 'as-nokta' }), el('span'));
  const servisDurum = el('span', { class: 'as-satir-not' });
  function durumYaz(askida) {
    const [kip, cip, not] = !asistan.durum.arkaDinleme
      ? ['tarayici', 'Tarayıcı kipi', 'Sistem servisi çalışmıyor; dinleme yalnız bu pencere açıkken.']
      : askida
        ? ['askida', 'Askıda', 'Uyandırmak için “Atlas selamun aleyküm” de.']
        : ['aktif', 'Dinliyor', 'Askıya almak için “Teşekkürler Atlas” de.'];
    durumCip.dataset.kip = kip;
    durumCip.lastChild.textContent = cip;
    servisDurum.textContent = not;
  }

  const aski = anahtarSatir('as-askida', 'Asistanı askıya al', 'Yalnız “Atlas selamun aleyküm” ile uyanır.', genelAyar.askida, (v) => {
    genelKaydet({ askida: v }, v ? 'Asistan askıya alındı' : 'Asistan aktifleştirildi');
    durumYaz(v);
  });
  const aec = anahtarSatir('as-aec-etkin', 'Müzik / yankı iptali', 'Hoparlörden müzik çalarken de seni duyar (WebRTC AEC).', genelAyar.yanki_iptali,
    (v) => genelKaydet({ yanki_iptali: v }, v ? 'Müzik/yankı iptali açıldı' : 'Müzik/yankı iptali kapatıldı'));
  const muzikKis = anahtarSatir('as-muzik-kis', 'Yanıt verirken müziği kıs', 'Asistan konuşurken hoparlördeki ses otomatik azalır.', genelAyar.muzik_kis,
    (v) => genelKaydet({ muzik_kis: v }, v ? 'Otomatik müzik kısma açıldı' : 'Otomatik müzik kısma kapatıldı'));
  const dogrudan = anahtarSatir('as-dogrudan-komut', '“Atlas” demeden komut algıla', 'Açıkken komutu doğrudan söyleyebilirsin.', genelAyar.dogrudan_komut, (v) => {
    asistan.siriKipiSec(!v);
    genelKaydet({ dogrudan_komut: v }, v ? 'Doğrudan komut algılama açıldı' : 'Yalnız “Atlas” ile uyandırma');
  });

  const gunOzeti = anahtarSatir('as-gun-ozeti', 'Günün özetiyle başla', 'Günün ilk “Atlas selamun aleyküm”ünde bugünün işlerini okur.', genelAyar.gun_ozeti !== false,
    (v) => genelKaydet({ gun_ozeti: v }, v ? 'Günün özeti açıldı' : 'Günün özeti kapatıldı'));

  const arayaGirme = anahtarSatir('as-araya-girme', 'Konuşurken de dinle', 'O konuşurken ya da çalışırken söze girince susar, “Dinliyorum” der ve yeni komutunu alır.', genelAyar.araya_girme !== false,
    (v) => genelKaydet({ araya_girme: v }, v ? 'Konuşurken dinleme açıldı' : 'Konuşurken dinleme kapatıldı'));

  const canliYazi = anahtarSatir('as-canli-yazi', 'Söylediğimi ekranda göster', 'Konuşurken duyduğunu imlecin yanındaki küçük kutuda yazar.', genelAyar.canli_yazi !== false,
    (v) => genelKaydet({ canli_yazi: v }, v ? 'Canlı yazı açıldı' : 'Canlı yazı kapatıldı'));

  const hatirla = anahtarSatir('as-hatira', 'Konuşmalarımızı hatırla', 'Atlas’a söylediklerin ve yanıtları bu bilgisayarda bir yıl saklanır; ilgili olanlar yeni isteğe eklenir.', genelAyar.hatira !== false,
    (v) => genelKaydet({ hatira: v }, v ? 'Konuşma hafızası açıldı' : 'Konuşma hafızası kapatıldı; eskiler duruyor'));

  // Telefondan değiştirilemez (sunucu da reddeder): yalnız bilgisayarda görünür
  const onaySecici = segment('onay-kipi', 'Onay sorma', [['az', 'Yalnız önemliler'], ['hic', 'Hiç sorma']], genelAyar.onay_kipi === 'hic' ? 'hic' : 'az',
    (deger, ad) => genelKaydet({ onay_kipi: deger }, `Onay: ${ad}`));

  const takipSecici = segment('takip-sn', 'Sohbet takip süresi', [[15, '15 sn'], [25, '25 sn'], [60, '1 dk']], Number(genelAyar.takip_sn),
    (sn, ad) => genelKaydet({ takip_sn: sn }, `Takip penceresi ${ad}`));

  const modelSecici = segment('genel-model', 'Asistan modeli', [['akilli', 'Akıllı · Sonnet'], ['hizli', 'Hızlı · Haiku']],
    genelAyar.model === 'hizli' ? 'hizli' : 'akilli',
    (deger, ad) => {
      asistan.modelSec(deger);
      genelKaydet({ model: deger }, `Model: ${ad}`);
    });

  const sesSecici = segment('tts-ses', 'Asistan sesi', SES_SECENEK, genelAyar.ses || asistan.durum.sesSesi, (deger) => {
    asistan.sesAyarla({ ses: deger });
    genelKaydet({ ses: deger });
  });
  const hizSecici = segment('tts-hiz', 'Okuma hızı', HIZ_SECENEK, String(genelAyar.hiz || asistan.durum.sesHizi), (deger) => {
    asistan.sesAyarla({ hiz: deger });
    genelKaydet({ hiz: deger });
  });

  // Atlas'ın abonelikten payı: 5 saatlik ve haftalık pencere ayrı ayrı; pencere sıfırlanınca pay da sıfırlanır
  const paySatir = (alan, baslik) => {
    const simdiki = Number(genelAyar[alan]) || 30;
    const degerler = [...new Set([10, 20, 30, 50, 100, simdiki])].sort((a, b) => a - b);
    return alanSatir(baslik, '',
      segment(alan, baslik, degerler.map((d) => [d, `%${d}`]), simdiki, async (d) => { await genelKaydet({ [alan]: Number(d) }, `${baslik}: %${d}`); tokenYenile(); }));
  };
  const token = tokenTakibi();
  token.ciz(asistan.durum.kota);
  const tokenYenile = () => api.asistanDurum().then((d) => { asistan.durum.kota = d.kota || asistan.durum.kota; token.ciz(asistan.durum.kota); }).catch(() => { /* sonraki turda yine denenir */ });
  const tokenSaat = setInterval(() => { if (!document.hidden) tokenYenile(); }, 5000); // pencere açıkken sayılar canlı

  const kapatDugme = el('button', { class: 'dugme dugme-birincil', type: 'button', text: 'Tamam', on: { click: () => pencere.close() } });
  const pencere = pencereKur(
    el('header', { class: 'as-bas' },
      el('span', { class: 'as-bas-ikon', 'aria-hidden': 'true' }, ikon('asistan')),
      el('div', { class: 'as-bas-yazi' },
        el('h2', { text: 'Asistan ayarları' }),
        durumCip),
      el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': 'Kapat', title: 'Kapat (Esc)', on: { click: () => pencere.close() } }, ikon('kapat'))),
    el('div', { class: 'as-govde' },
      kart('takvim', 'Token takibi', 'Atlas’ın Claude aboneliğinden harcadığı. Payı dolunca yeni iş almaz; anlık komutlar çalışır. ≈ olanlar tahmindir.',
        token.el,
        paySatir('kota_5s', '5 saatlik pay'),
        paySatir('kota_hafta', 'Haftalık pay')),
      kart('zil', 'Dinleme', 'Arka planda nasıl dinlediği ve müzikle nasıl başa çıktığı.',
        el('div', { class: 'as-satirlar' },
          el('div', { class: 'as-alan as-bilgi' }, servisDurum),
          aski.satir, arayaGirme.satir, canliYazi.satir, aec.satir, muzikKis.satir, dogrudan.satir, gunOzeti.satir),
        alanSatir('Sohbete devam süresi', 'Bu süre içinde tekrar “Atlas” demeden konuşabilirsin.', takipSecici)),
      !uzakMi() && kart('ayar', 'Onay', 'Ne zaman “yapayım mı?” diye soracağı.',
        alanSatir('Onay sorma', '“Yalnız önemliler”: kalıcı silme, mesaj ve arama, yönetici komutu. “Hiç sorma” bunları da sormadan yapar.', onaySecici)),
      kart('mikrofon', 'Mikrofon duyarlılığı', 'Hangi uzaklıktaki sesleri komut sayacağı.',
        duyarlilikSecici,
        el('div', { class: 'as-olcer-kap' },
          el('div', { class: 'as-olcer-etiket' }, el('span', { text: 'Canlı seviye' }), el('span', { text: 'eşik │' })),
          olcer,
          olcerNot)),
      kart('kayit', 'Benim sesim', 'Kişisel ses kilidi: yalnız senin sesine yanıt verir.',
        el('div', { class: 'as-ilerleme' }, adimlar, profilDurumYazi),
        el('div', { class: 'as-satirlar' }, kilit.satir),
        alanSatir('Eşleşme eşiği', 'Sıkı seçtikçe başkalarının sesi daha zor geçer.', esikSecici),
        cumleKutu,
        sonucYazi,
        el('div', { class: 'ses-dugmeler' }, kaydetDugme, testDugme, sifirlaDugme)),
      kart('sohbet', 'Model ve ses', 'Yanıtı kim düşünür, kim okur, ne hızda.',
        alanSatir('Model', 'Sonnet daha akıllı, Haiku daha seri.', modelSecici),
        alanSatir('Ses', '', sesSecici),
        alanSatir('Okuma hızı', '', hizSecici)),
      kart('liste', 'Hafıza', 'Oda konuşmaları, WhatsApp işleri ve parola gibi görünen sözler saklanmaz.',
        el('div', { class: 'as-satirlar' }, hatirla.satir),
        ...(uzakMi() ? [] : hatiraIcerik())),
      !uzakMi() && kart('odak', 'Öğrendikleri ve kullanım', 'Son 7 gün ve modele gitmeden çalışan kendi komutların. Bu ölçüme söylediklerin yazılmaz.',
        ...ogrenilenlerIcerik())),
    el('footer', { class: 'as-alt' },
      el('span', { class: 'as-satir-not', text: 'Değişiklikler anında kaydedilir.' }),
      kapatDugme),
  );
  pencere.classList.add('ses-ayari-pencere');
  pencere.addEventListener('close', () => {
    aktifKayit?.iptal();
    canliOlcerDurdur();
    clearInterval(tokenSaat);
    asistan.dinlemeDuraklat(false);
  });

  durumYaz(genelAyar.askida);
  esikGuncelle();
  profilCiz();
  pencere.showModal();
  canliOlcerBaslat();
  tokenYenile();
}
