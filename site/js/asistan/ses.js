// Ses: tarayıcının konuşma tanıma (STT) ve okuma (TTS) özellikleri. Tanıma Chrome'da sesi Google'ın servisine
// gönderir (internet gerekir); okuma cihazda yapılır. Tarayıcıda yoksa asistan yazıyla çalışır.

import { uyandirmaCoz } from './komutlar.js';

const Tanima = window.SpeechRecognition || window.webkitSpeechRecognition;
export const tanimaVar = Boolean(Tanima);
export const kayitVar = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
export const okumaVar = 'speechSynthesis' in window;

const HATALAR = {
  'not-allowed': 'Mikrofon izni verilmedi. Adres çubuğundaki kilit simgesinden izin ver.',
  'service-not-allowed': 'Mikrofon izni verilmedi. Adres çubuğundaki kilit simgesinden izin ver.',
  'audio-capture': 'Mikrofon bulunamadı.',
  network: 'Ses tanıma servisine ulaşılamadı (internet gerekir).',
  'language-not-supported': 'Türkçe ses tanıma bu tarayıcıda yok.',
};

/**
 * Bir cümle dinler. ara(metin): ara sonuç; seviye(0..1): küre için ses şiddeti; bitti(metin): son metin;
 * hata(mesaj): hata ya da boş (sessiz kalındı: mesaj ''). Dönen nesne durdur() (o ana kadarki metinle bitirir) ve
 * iptal() (sonucu atar) taşır.
 */
export function dinle({ ara = () => {}, seviye = () => {}, bitti, hata }) {
  const t = new Tanima();
  t.lang = 'tr-TR';
  t.interimResults = true;
  t.continuous = false;
  t.maxAlternatives = 1;
  let son = '';
  let ara_ = '';
  let atildi = false;
  let sonlandi = false;
  let konusuyor = false;
  const sayac = setInterval(() => seviye(konusuyor ? 0.35 + Math.random() * 0.3 : 0.08), 90);
  const bitir = (fn) => {
    if (sonlandi) return;
    sonlandi = true;
    clearInterval(sayac);
    if (!atildi) fn();
  };
  t.onspeechstart = () => { konusuyor = true; };
  t.onspeechend = () => { konusuyor = false; };
  t.onresult = (olay) => {
    let kesin = '';
    let gecici = '';
    for (let i = 0; i < olay.results.length; i += 1) {
      (olay.results[i].isFinal ? (kesin += olay.results[i][0].transcript) : (gecici += olay.results[i][0].transcript));
    }
    son = kesin.trim();
    ara_ = (kesin + gecici).trim();
    seviye(0.7);
    ara(ara_);
  };
  t.onerror = (olay) => bitir(() => hata(olay.error === 'no-speech' || olay.error === 'aborted' ? '' : (HATALAR[olay.error] || `Ses tanıma hatası (${olay.error})`)));
  t.onend = () => bitir(() => {
    const metin = son || ara_; // kesin sonuç gelmeden kapandıysa ara sonuç yeterli
    if (metin) bitti(metin);
    else hata('');
  });
  try {
    t.start();
  } catch {
    bitir(() => hata('Mikrofon başlatılamadı.'));
  }
  return {
    durdur: () => { try { t.stop(); } catch { /* zaten durmuş */ } },
    iptal: () => { atildi = true; clearInterval(sayac); try { t.abort(); } catch { /* zaten durmuş */ } },
  };
}

/** Yanıtı sese uygun hâle getirir: biçim işaretleri gider, en çok iki cümle / 260 karakter. {metin, kisaldi}. */
export function okunacak(md) {
  const duz = md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>]+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const cumleler = duz.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [duz];
  let metin = '';
  let kisaldi = false;
  for (const c of cumleler.slice(0, 2)) {
    if ((metin + c).length > 260 && metin) { kisaldi = true; break; }
    metin += c;
  }
  if (cumleler.length > 2 || metin.length > 260 || /^\s*[-•*]\s/m.test(md)) kisaldi = true;
  return { metin: metin.slice(0, 260).trim(), kisaldi };
}

/** Küre altyazısı: biçim işaretsiz, ilk cümle (en çok 110 karakter). Listeyle başlayan yanıtta ilk satır. */
export function altyaziOzeti(md) {
  const duz = md.replace(/```[\s\S]*?```/g, ' ').replace(/[*_`#>]+/g, '').replace(/^\s*(?:[-•]|\d+[.)])\s+/gm, '').replace(/\s+/g, ' ').trim();
  const ilk = (duz.match(/^[^.!?:]+[.!?:]?/) || [duz])[0].trim();
  return ilk.length > 110 ? `${ilk.slice(0, 107)}…` : ilk;
}

let sesler = [];
const sesleriYukle = () => { sesler = speechSynthesis.getVoices(); };
if (okumaVar) {
  sesleriYukle();
  speechSynthesis.addEventListener?.('voiceschanged', sesleriYukle);
}

/** Metni okur. bitti() her durumda bir kez çağrılır; seviye(0..1) kelime sınırlarında küreyi oynatır. */
export function konus(metin, { seviye = () => {}, bitti = () => {} } = {}) {
  if (!okumaVar || !metin) { bitti(); return () => {}; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(metin);
  u.lang = 'tr-TR';
  u.voice = sesler.find((s) => s.lang?.toLowerCase().startsWith('tr')) || null;
  u.rate = 1.05;
  let bitiyor = false;
  const son = () => { if (!bitiyor) { bitiyor = true; clearInterval(nabiz); bitti(); } };
  const nabiz = setInterval(() => seviye(0.35 + Math.random() * 0.25), 110);
  u.onboundary = () => seviye(0.75);
  u.onend = son;
  u.onerror = son;
  speechSynthesis.speak(u);
  return () => { speechSynthesis.cancel(); son(); };
}

/** "evet/onayla/tamam" → true; "hayır/reddet/iptal/vazgeç" → false; anlaşılmadıysa null. */
export function evetHayir(metin) {
  const m = metin.toLocaleLowerCase('tr-TR');
  if (/\b(hayır|hayir|reddet|iptal|vazgeç|vazgec|yapma|olmaz|istemiyorum)\b/.test(m)) return false;
  if (/\b(evet|onayla|onaylıyorum|onayliyorum|tamam|olur|yap|sil|devam)\b/.test(m)) return true;
  return null;
}

/**
 * Sunucudan gelen WAV'ı çalar (Piper Türkçe sesi). seviye(0..1) çıkış şiddetiyle küreyi oynatır.
 * {bitti: Promise (çalma bitince ya da kesilince çözülür), kes()} döner; çalınamazsa bitti reddedilir.
 */
export function sesCal(blob, seviye = () => {}) {
  const adres = URL.createObjectURL(blob);
  const ses = new Audio(adres);
  let ctx = null;
  let nabiz = null;
  const temizle = () => {
    clearInterval(nabiz);
    ses.pause();
    URL.revokeObjectURL(adres);
    ctx?.close().catch(() => {});
  };
  const bitti = new Promise((coz, red) => {
    ses.onended = () => { temizle(); coz(); };
    ses.onerror = () => { temizle(); red(new Error('Ses çalınamadı')); };
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const analiz = ctx.createAnalyser();
      analiz.fftSize = 512;
      ctx.createMediaElementSource(ses).connect(analiz);
      analiz.connect(ctx.destination);
      const veri = new Uint8Array(analiz.fftSize);
      nabiz = setInterval(() => {
        analiz.getByteTimeDomainData(veri);
        let toplam = 0;
        for (const b of veri) toplam += ((b - 128) / 128) ** 2;
        seviye(Math.min(1, Math.sqrt(toplam / veri.length) * 4));
      }, 60);
    } catch { /* analiz yok: küre yine de durumuyla canlı kalır */ }
    ses.play().catch((h) => { temizle(); red(h); });
  });
  return { bitti, kes: () => { temizle(); } };
}

const SOZ_BEKLEME_MS = 650; // yalnız "masa" duyulduysa devamı beklenir; susulduysa uyanılır
const YENIDEN_MS = 250;

/**
 * Uyandırma sözü ("Masa") dinleyicisi: sürekli tanıma; yalnız "Masa…" ile başlayan cümleler işlenir, gerisi
 * atılır ve saklanmaz (yine de ses tanıma servisine gider). uyan(kalan): "Masa, X" → kalan = "X", yalnız "Masa" → ''.
 * tetik(): "masa" duyulur duyulmaz (küre hemen canlansın). hata(mesaj): izin yok gibi kalıcı sorunlar (dinleme durur).
 * Chrome oturumları periyodik kapatır; kendiliğinden yeniden başlatılır. durdur() kesin bırakır.
 */
export function uyanikDinle({ uyan, tetik = () => {}, hata = () => {} }) {
  let calisiyor = true;
  let t = null;
  let aday = null;
  let islenen = -1;
  let zorlanma = 0;
  let yeniden = null;

  function baslat() {
    if (!calisiyor) return;
    t = new Tanima();
    t.lang = 'tr-TR';
    t.continuous = true;
    t.interimResults = true;
    islenen = -1;
    t.onresult = (olay) => {
      zorlanma = 0;
      for (let i = olay.resultIndex; i < olay.results.length; i += 1) {
        if (i <= islenen) continue;
        const kalan = uyandirmaCoz(olay.results[i][0].transcript);
        if (kalan === null) continue;
        if (olay.results[i].isFinal) {
          islenen = i;
          clearTimeout(aday);
          uyan(kalan);
          return;
        }
        tetik();
        clearTimeout(aday);
        if (!kalan) aday = setTimeout(() => { islenen = i; uyan(''); }, SOZ_BEKLEME_MS);
      }
    };
    t.onerror = (olay) => {
      if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(olay.error)) {
        calisiyor = false;
        hata(HATALAR[olay.error] || 'Mikrofon kullanılamıyor.');
      } else if (olay.error === 'network') {
        zorlanma += 1;
      }
    };
    t.onend = () => {
      clearTimeout(aday);
      if (!calisiyor) return;
      yeniden = setTimeout(baslat, YENIDEN_MS + Math.min(zorlanma, 6) * 1500); // ağ yoksa yavaşla
    };
    try {
      t.start();
    } catch {
      yeniden = setTimeout(baslat, 1000);
    }
  }
  baslat();
  return {
    durdur() {
      calisiyor = false;
      clearTimeout(aday);
      clearTimeout(yeniden);
      try { t?.abort(); } catch { /* zaten durmuş */ }
    },
  };
}

function kayitTuru() {
  for (const t of ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm', 'audio/mp4']) {
    if (window.MediaRecorder?.isTypeSupported(t)) return t;
  }
  return '';
}

/**
 * Yüksek doğruluklu yerel Whisper dinleyici (VAD + MediaRecorder):
 * Konuşma başlayınca ses şiddetini küreye aktarır; konuşma bitip `sessizlikMs` sessizlik olunca
 * kaydı durdurur, `cozFn(blob)` (sunucudaki faster-whisper) ile metne çevirir.
 * `bekleMs` boyunca hiç konuşma başlamazsa sessizce hata('') ile kapanır.
 */
export function kaydetVeCoz({
  cozFn, seviye = () => {}, ara = () => {}, bitti, hata,
  bekleMs = 20_000, sessizlikMs = 1150, azamiMs = 25_000,
}) {
  let bittiMi = false;
  let iptalMi = false;
  let akis = null;
  let kaydedici = null;
  let sesCtx = null;
  let kare = null;
  let parcalar = [];
  let konustu = false;
  let baslangic = 0;
  let konusmaBasi = 0;
  let sonSes = 0;
  let tabanToplam = 0;
  let tabanSayi = 0;

  const temizle = () => {
    cancelAnimationFrame(kare);
    akis?.getTracks().forEach((t) => t.stop());
    sesCtx?.close().catch(() => {});
    akis = null;
    sesCtx = null;
    seviye(0);
  };

  const sonlandir = (fn) => {
    if (bittiMi) return;
    bittiMi = true;
    temizle();
    if (!iptalMi) fn();
  };

  const kaydiDurdur = () => {
    if (!kaydedici || kaydedici.state === 'inactive') return;
    try { kaydedici.stop(); } catch { sonlandir(() => hata('')); }
  };

  navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  }).then((stream) => {
    if (iptalMi || bittiMi) { stream.getTracks().forEach((t) => t.stop()); return; }
    akis = stream;
    const tur = kayitTuru();
    kaydedici = new MediaRecorder(stream, tur ? { mimeType: tur } : undefined);
    kaydedici.ondataavailable = (o) => { if (o.data.size) parcalar.push(o.data); };
    kaydedici.onstop = async () => {
      temizle();
      if (iptalMi || bittiMi) return;
      if (!konustu || !parcalar.length) { sonlandir(() => hata('')); return; }
      const blob = new Blob(parcalar, { type: kaydedici.mimeType || 'audio/webm' });
      ara('Çözülüyor…');
      try {
        const metin = await cozFn(blob);
        sonlandir(() => (metin ? bitti(metin) : hata('')));
      } catch (h) {
        sonlandir(() => hata(h?.message || 'Ses çözülemedi.'));
      }
    };
    kaydedici.start(250);
    baslangic = performance.now();
    sesCtx = new (window.AudioContext || window.webkitAudioContext)();
    const analiz = sesCtx.createAnalyser();
    analiz.fftSize = 1024;
    sesCtx.createMediaStreamSource(stream).connect(analiz);
    const veri = new Float32Array(analiz.fftSize);

    const adim = () => {
      if (bittiMi || iptalMi || !sesCtx) return;
      analiz.getFloatTimeDomainData(veri);
      let top = 0;
      for (let i = 0; i < veri.length; i += 1) top += veri[i] * veri[i];
      const rms = Math.sqrt(top / veri.length);
      const simdi = performance.now();
      // İlk 250 ms ortam gürültü tabanını ölçer
      if (simdi - baslangic < 250) {
        tabanToplam += rms;
        tabanSayi += 1;
      }
      const taban = tabanSayi ? tabanToplam / tabanSayi : 0.01;
      const esik = Math.max(0.022, taban * 2.4);
      seviye(Math.min(1, rms * 10));
      if (rms > esik) {
        if (!konustu) {
          konustu = true;
          konusmaBasi = simdi;
          ara('Dinliyorum…');
        }
        sonSes = simdi;
      }
      if (!konustu && simdi - baslangic >= bekleMs) {
        kaydiDurdur();
        return;
      }
      if (konustu && (simdi - sonSes >= sessizlikMs || simdi - konusmaBasi >= azamiMs)) {
        kaydiDurdur();
        return;
      }
      kare = requestAnimationFrame(adim);
    };
    kare = requestAnimationFrame(adim);
  }).catch((h) => {
    sonlandir(() => hata(h?.name === 'NotAllowedError' ? HATALAR['not-allowed'] : 'Mikrofon açılamadı.'));
  });

  return {
    durdur: () => { konustu = true; kaydiDurdur(); },
    iptal: () => {
      iptalMi = true;
      if (kaydedici && kaydedici.state !== 'inactive') { try { kaydedici.stop(); } catch { /* */ } }
      temizle();
      bittiMi = true;
    },
  };
}

/** Dış ses koruması / mikrofon duyarlılığı ön ayarları (VAD eşik, SNR çarpanı ve en kısa süre). */
export const DUYARLILIK_AYARLARI = {
  yakin: { ad: 'Yakın (Sıkı)', tabanMin: 0.034, carpan: 3.1, tepeMin: 0.045, minSure: 300, sessizlikMs: 850 },
  dengeli: { ad: 'Dengeli', tabanMin: 0.020, carpan: 2.35, tepeMin: 0.028, minSure: 250, sessizlikMs: 950 },
  hassas: { ad: 'Hassas', tabanMin: 0.012, carpan: 1.85, tepeMin: 0.017, minSure: 200, sessizlikMs: 1100 },
};

/**
 * Kesintisiz akıllı dinleme ("Masa" demeden, mikrofon açık olduğu sürece sürekli dinler).
 * - Sunucuda yerel GPU Whisper varsa (`cozFn` + `kayitVar`): tek mikrofon akışıyla sürekli VAD;
 *   konuşma bitince (~0.95 sn sessizlik) segmenti Whisper'a yollar, boş/gürültü gelirse hiç durmadan dinlemeye devam eder.
 * - Whisper yoksa (`tanimaVar`): sürekli SpeechRecognition, her kesin cümleyi `soz(metin)` ile iletir.
 * Döner: { duraklat(), devam(), durdur() } — asistan konuşurken/düşünürken duraklatılır, sonra eko bekleyip devam eder.
 */
export function surekliDinle({
  cozFn = null, duyarlilikAl = () => 'dengeli', soz, seviye = () => {}, durum = () => {}, hata = () => {},
}) {
  if (cozFn && kayitVar) {
    let aktif = true;
    let durakli = false;
    let cozuluyor = false;
    let akis = null;
    let sesCtx = null;
    let kaydedici = null;
    let parcalar = [];
    let zamanlayici = null;
    let taban = 0.01;
    let baslangic = 0;
    let sonSes = 0;
    let konusmaMs = 0;
    let tepeRms = 0;
    const ADIM_MS = 50;
    const AZAMI_MS = 18_000;
    const ayar = () => DUYARLILIK_AYARLARI[duyarlilikAl()] || DUYARLILIK_AYARLARI.dengeli;

    const parcayiBitir = (iptal = false) => {
      const k = kaydedici;
      kaydedici = null;
      if (!k || k.state === 'inactive') return;
      if (iptal) {
        k.onstop = null;
        try { k.stop(); } catch { /* */ }
        parcalar = [];
        return;
      }
      try { k.stop(); } catch { /* */ }
    };

    const baslatSegment = () => {
      if (!akis || kaydedici || durakli || cozuluyor || !aktif) return;
      const tur = kayitTuru();
      parcalar = [];
      konusmaMs = 0;
      tepeRms = 0;
      baslangic = performance.now();
      sonSes = baslangic;
      const k = new MediaRecorder(akis, tur ? { mimeType: tur } : undefined);
      k.ondataavailable = (o) => { if (o.data.size) parcalar.push(o.data); };
      k.onstop = async () => {
        const veri = parcalar;
        const sure = konusmaMs;
        const tepe = tepeRms;
        parcalar = [];
        seviye(0);
        if (!aktif || durakli || !veri.length) return;
        // Kısa tıkırtı / öksürük / uzak dış sesleri Whisper'a bile göndermeden at
        const a = ayar();
        if (sure < a.minSure || tepe < Math.max(a.tepeMin, taban * (a.carpan + 0.35))) return;
        cozuluyor = true;
        durum('cozuluyor');
        try {
          const blob = new Blob(veri, { type: k.mimeType || 'audio/webm' });
          const metin = await cozFn(blob);
          if (aktif && !durakli && metin && metin.trim()) soz(metin.trim());
        } catch {
          // Geçici çözümleme hatası: dinlemeyi kapatma, sessizce devam et
        } finally {
          cozuluyor = false;
          if (aktif && !durakli) durum('hazir');
        }
      };
      kaydedici = k;
      k.start(200);
    };

    navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    }).then((stream) => {
      if (!aktif) { stream.getTracks().forEach((t) => t.stop()); return; }
      akis = stream;
      sesCtx = new (window.AudioContext || window.webkitAudioContext)();
      const analiz = sesCtx.createAnalyser();
      analiz.fftSize = 1024;
      sesCtx.createMediaStreamSource(stream).connect(analiz);
      const buf = new Float32Array(analiz.fftSize);
      durum('hazir');

      zamanlayici = setInterval(() => {
        if (!aktif || durakli || cozuluyor) { seviye(0); return; }
        analiz.getFloatTimeDomainData(buf);
        let top = 0;
        for (let i = 0; i < buf.length; i += 1) top += buf[i] * buf[i];
        const rms = Math.sqrt(top / buf.length);
        const simdi = performance.now();
        const a = ayar();
        const esik = Math.max(a.tabanMin, taban * a.carpan);

        if (!kaydedici) {
          // Konuşma yokken gürültü tabanını yavaşça güncelle
          if (rms < esik) taban = Math.min(0.035, Math.max(0.004, taban * 0.94 + rms * 0.06));
          if (rms > esik) {
            baslatSegment();
            konusmaMs = ADIM_MS;
            tepeRms = rms;
            seviye(Math.min(1, rms * 9));
          } else {
            seviye(0);
          }
          return;
        }

        if (rms > tepeRms) tepeRms = rms;
        if (rms > esik) {
          sonSes = simdi;
          konusmaMs += ADIM_MS;
          seviye(Math.min(1, rms * 9));
        } else {
          seviye(Math.min(0.15, rms * 4));
        }
        if (simdi - sonSes >= a.sessizlikMs || simdi - baslangic >= AZAMI_MS) {
          parcayiBitir(false);
        }
      }, ADIM_MS);
    }).catch((h) => {
      aktif = false;
      hata(h?.name === 'NotAllowedError' ? HATALAR['not-allowed'] : 'Mikrofon açılamadı.');
    });

    return {
      duraklat() {
        durakli = true;
        parcayiBitir(true);
        seviye(0);
      },
      devam() {
        if (!aktif) return;
        durakli = false;
        durum('hazir');
      },
      durdur() {
        aktif = false;
        durakli = true;
        clearInterval(zamanlayici);
        parcayiBitir(true);
        akis?.getTracks().forEach((t) => t.stop());
        sesCtx?.close().catch(() => {});
        akis = null;
        sesCtx = null;
        seviye(0);
      },
    };
  }

  // Yedek: tarayıcı SpeechRecognition ile kesintisiz dinleme ("Masa" zorunlu değil)
  let calisiyor = true;
  let durakli = false;
  let t = null;
  let yeniden = null;
  let zorlanma = 0;

  function baslat() {
    if (!calisiyor || durakli || !Tanima) return;
    t = new Tanima();
    t.lang = 'tr-TR';
    t.continuous = true;
    t.interimResults = false;
    t.onresult = (olay) => {
      zorlanma = 0;
      if (durakli || !calisiyor) return;
      for (let i = olay.resultIndex; i < olay.results.length; i += 1) {
        if (!olay.results[i].isFinal) continue;
        const metin = String(olay.results[i][0]?.transcript || '').trim();
        if (metin) soz(metin);
      }
    };
    t.onerror = (olay) => {
      if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(olay.error)) {
        calisiyor = false;
        hata(HATALAR[olay.error] || 'Mikrofon kullanılamıyor.');
      } else if (olay.error === 'network') {
        zorlanma += 1;
      }
    };
    t.onend = () => {
      if (!calisiyor || durakli) return;
      yeniden = setTimeout(baslat, YENIDEN_MS + Math.min(zorlanma, 6) * 1500);
    };
    try { t.start(); } catch { yeniden = setTimeout(baslat, 1000); }
  }
  baslat();

  return {
    duraklat() {
      durakli = true;
      clearTimeout(yeniden);
      try { t?.abort(); } catch { /* */ }
    },
    devam() {
      if (!calisiyor || !durakli) return;
      durakli = false;
      clearTimeout(yeniden);
      yeniden = setTimeout(baslat, 150);
    },
    durdur() {
      calisiyor = false;
      durakli = true;
      clearTimeout(yeniden);
      try { t?.abort(); } catch { /* */ }
    },
  };
}

/** Ses tanıtma ve test için kısa (varsayılan 3,8 sn) mikrofon kaydı alır; { bitir(), iptal(), sonuc: Promise<Blob> }. */
export function sesOrnegiKaydet({ sureMs = 3800, seviye = () => {} } = {}) {
  let akis = null;
  let sesCtx = null;
  let kaydedici = null;
  let saat = null;
  let otomatik = null;
  let iptalMi = false;
  const parcalar = [];

  const temizle = () => {
    clearInterval(saat);
    clearTimeout(otomatik);
    akis?.getTracks().forEach((t) => t.stop());
    sesCtx?.close().catch(() => {});
    akis = null;
    sesCtx = null;
    seviye(0);
  };

  let cozDis = null;
  let redDis = null;
  const sonuc = new Promise((coz, red) => { cozDis = coz; redDis = red; });

  navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  }).then((stream) => {
    if (iptalMi) { stream.getTracks().forEach((t) => t.stop()); cozDis(null); return; }
    akis = stream;
    const tur = kayitTuru();
    kaydedici = new MediaRecorder(stream, tur ? { mimeType: tur } : undefined);
    kaydedici.ondataavailable = (o) => { if (o.data.size) parcalar.push(o.data); };
    kaydedici.onstop = () => {
      temizle();
      if (iptalMi || !parcalar.length) { cozDis(null); return; }
      cozDis(new Blob(parcalar, { type: kaydedici.mimeType || 'audio/webm' }));
    };
    kaydedici.start(200);
    sesCtx = new (window.AudioContext || window.webkitAudioContext)();
    const analiz = sesCtx.createAnalyser();
    analiz.fftSize = 1024;
    sesCtx.createMediaStreamSource(stream).connect(analiz);
    const buf = new Float32Array(analiz.fftSize);
    saat = setInterval(() => {
      if (!sesCtx) return;
      analiz.getFloatTimeDomainData(buf);
      let top = 0;
      for (let i = 0; i < buf.length; i += 1) top += buf[i] * buf[i];
      seviye(Math.sqrt(top / buf.length));
    }, 50);
    otomatik = setTimeout(() => { if (kaydedici && kaydedici.state !== 'inactive') kaydedici.stop(); }, sureMs);
  }).catch((h) => {
    temizle();
    redDis(new Error(h?.name === 'NotAllowedError' ? HATALAR['not-allowed'] : 'Mikrofon açılamadı.'));
  });

  return {
    sonuc,
    bitir: () => { if (kaydedici && kaydedici.state !== 'inactive') kaydedici.stop(); },
    iptal: () => { iptalMi = true; if (kaydedici && kaydedici.state !== 'inactive') { try { kaydedici.stop(); } catch { /* */ } } else { temizle(); cozDis?.(null); } },
  };
}
