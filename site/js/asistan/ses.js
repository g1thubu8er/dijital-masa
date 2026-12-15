// Ses: tarayıcının konuşma tanıma (STT) ve okuma (TTS) özellikleri. Tanıma Chrome'da sesi Google'ın servisine
// gönderir (internet gerekir); okuma cihazda yapılır. Tarayıcıda yoksa asistan yazıyla çalışır.

import { uyandirmaCoz } from './komutlar.js';
import { HEDEF_HZ, onTamponEkle, rmsHesapla, wavOlustur, yenidenOrnekle } from './ses-pcm.js';

const Tanima = window.SpeechRecognition || window.webkitSpeechRecognition;
export const tanimaVar = Boolean(Tanima);
export const kayitVar = Boolean(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext || window.MediaRecorder));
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
  const m = String(metin || '').toLocaleLowerCase('tr-TR');
  if (/\b(hayır|hayir|reddet|iptal|vazgeç|vazgec|yapma|olmaz|istemiyorum|dur|yok|olmasın|olmasin)\b/.test(m)) return false;
  if (/\b(evet|onay|onayla|onaylıyorum|onayliyorum|tamam|olur|yap|sil|devam|kabul|tabi|tabii|aynen|uygula|aç|ac|kapat|başlat|baslat|peki|doğru|dogru)\b/.test(m)) return true;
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

const PCM_ISCI_KODU = `
class DmPcmAlici extends AudioWorkletProcessor {
  constructor() {
    super();
    this._biriken = [];
    this._uzunluk = 0;
  }
  process(girdiler) {
    const kanal = girdiler[0] && girdiler[0][0];
    if (kanal && kanal.length) {
      this._biriken.push(new Float32Array(kanal));
      this._uzunluk += kanal.length;
      if (this._uzunluk >= 1920) {
        const paket = new Float32Array(this._uzunluk);
        let konum = 0;
        for (const p of this._biriken) { paket.set(p, konum); konum += p.length; }
        this.port.postMessage(paket, [paket.buffer]);
        this._biriken = [];
        this._uzunluk = 0;
      }
    }
    return true;
  }
}
registerProcessor('dm-pcm-alici', DmPcmAlici);
`;

/**
 * Mikrofon akışından kesintisiz 16 kHz tek kanal Float32 PCM parçaları üretir.
 * Önce AudioWorklet (ana iş parçacığını yormaz), desteklenmezse sessiz ScriptProcessor yedeği kullanır.
 */
async function pcmAkisKur(stream, onParca) {
  const sesCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (sesCtx.state === 'suspended') await sesCtx.resume().catch(() => {});
  const kaynak = sesCtx.createMediaStreamSource(stream);
  const kaynakHz = sesCtx.sampleRate || 48000;
  const sessiz = sesCtx.createGain();
  sessiz.gain.value = 0;
  let dugum = null;
  let kapali = false;

  const ilet = (ham) => {
    if (kapali || !ham?.length) return;
    const p16 = yenidenOrnekle(ham, kaynakHz, HEDEF_HZ);
    onParca(p16, rmsHesapla(p16));
  };

  if (sesCtx.audioWorklet && window.AudioWorkletNode) {
    const url = URL.createObjectURL(new Blob([PCM_ISCI_KODU], { type: 'application/javascript' }));
    try {
      await sesCtx.audioWorklet.addModule(url);
      dugum = new AudioWorkletNode(sesCtx, 'dm-pcm-alici', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
      dugum.port.onmessage = (o) => ilet(o.data);
      kaynak.connect(dugum);
      dugum.connect(sessiz);
      sessiz.connect(sesCtx.destination);
    } catch {
      dugum = null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  if (!dugum) {
    const islemci = sesCtx.createScriptProcessor(2048, 1, 1);
    islemci.onaudioprocess = (o) => ilet(o.inputBuffer.getChannelData(0));
    kaynak.connect(islemci);
    islemci.connect(sessiz);
    sessiz.connect(sesCtx.destination);
    dugum = islemci;
  }

  return {
    kapat() {
      kapali = true;
      try { dugum?.disconnect(); } catch { /* */ }
      try { kaynak.disconnect(); } catch { /* */ }
      try { sessiz.disconnect(); } catch { /* */ }
      sesCtx.close().catch(() => {});
    },
  };
}

/** Siri tarzı hafif anlık geri bildirim tonu (WebAudio, 0 ms gecikme, ses dosyası gerektirmez). */
export function calTonu(tur = 'uyan') {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const simdi = ctx.currentTime;
    const notalar = tur === 'tamam' ? [[784, 0, 0.08]] : [[587.33, 0, 0.075], [880, 0.065, 0.095]];
    for (const [frek, bas, sure] of notalar) {
      const osc = ctx.createOscillator();
      const kaz = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frek, simdi + bas);
      kaz.gain.setValueAtTime(0.001, simdi + bas);
      kaz.gain.exponentialRampToValueAtTime(0.09, simdi + bas + 0.015);
      kaz.gain.exponentialRampToValueAtTime(0.0001, simdi + bas + sure);
      osc.connect(kaz);
      kaz.connect(ctx.destination);
      osc.start(simdi + bas);
      osc.stop(simdi + bas + sure + 0.02);
    }
    setTimeout(() => ctx.close().catch(() => {}), 300);
  } catch { /* ses çalınamasa da akış etkilenmez */ }
}

/**
 * Yüksek doğruluklu yerel Whisper dinleyici (550 ms ön-tamponlu 16 kHz WAV + VAD):
 * Konuşma başlamadan önceki yarım saniyeyi ön-tamponda tutar, böylece ilk hece asla kesilmez;
 * konuşma bitince sıkıştırmasız 16 kHz tek kanal WAV üretip `cozFn(blob)` ile çözer.
 */
export function kaydetVeCoz({
  cozFn, seviye = () => {}, ara = () => {}, bitti, hata,
  bekleMs = 20_000, sessizlikMs = 750, azamiMs = 25_000,
}) {
  let bittiMi = false;
  let iptalMi = false;
  let durduruldu = false;
  let akis = null;
  let pcm = null;
  const onTampon = [];
  let parcalar = [];
  let konustu = false;
  let baslangic = 0;
  let konusmaBasi = 0;
  let sonSes = 0;
  let tabanToplam = 0;
  let tabanSayi = 0;
  const ON_TAMPON_ORNEK = Math.round(HEDEF_HZ * 0.55);

  const temizle = () => {
    pcm?.kapat();
    akis?.getTracks().forEach((t) => t.stop());
    pcm = null;
    akis = null;
    seviye(0);
  };

  const sonlandir = (fn) => {
    if (bittiMi) return;
    bittiMi = true;
    temizle();
    if (!iptalMi) fn();
  };

  const kaydiBitir = async () => {
    if (durduruldu || bittiMi) return;
    durduruldu = true;
    const veri = parcalar.length ? parcalar : (konustu ? [...onTampon] : []);
    parcalar = [];
    temizle();
    if (iptalMi) return;
    if (!konustu || !veri.length) { sonlandir(() => hata('')); return; }
    const blob = new Blob([wavOlustur(veri, HEDEF_HZ)], { type: 'audio/wav' });
    ara('Çözülüyor…');
    try {
      const metin = await cozFn(blob);
      sonlandir(() => (metin ? bitti(metin) : hata('')));
    } catch (h) {
      sonlandir(() => hata(h?.message || 'Ses çözülemedi.'));
    }
  };

  navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  }).then(async (stream) => {
    if (iptalMi || bittiMi) { stream.getTracks().forEach((t) => t.stop()); return; }
    akis = stream;
    baslangic = performance.now();
    pcm = await pcmAkisKur(stream, (parca, rms) => {
      if (durduruldu || bittiMi || iptalMi) return;
      const simdi = performance.now();
      if (simdi - baslangic < 250) {
        tabanToplam += rms;
        tabanSayi += 1;
      }
      const taban = tabanSayi ? tabanToplam / tabanSayi : 0.01;
      const esik = Math.max(0.018, taban * 2.2);
      seviye(Math.min(1, rms * 10));
      if (!konustu) {
        onTamponEkle(onTampon, parca, ON_TAMPON_ORNEK);
        if (rms > esik) {
          konustu = true;
          konusmaBasi = simdi;
          sonSes = simdi;
          parcalar = [...onTampon];
          onTampon.length = 0;
          ara('Dinliyorum…');
        } else if (simdi - baslangic >= bekleMs) {
          kaydiBitir();
        }
        return;
      }
      parcalar.push(parca);
      if (rms > esik) sonSes = simdi;
      if (simdi - sonSes >= sessizlikMs || simdi - konusmaBasi >= azamiMs) {
        kaydiBitir();
      }
    });
  }).catch((h) => {
    sonlandir(() => hata(h?.name === 'NotAllowedError' ? HATALAR['not-allowed'] : 'Mikrofon açılamadı.'));
  });

  return {
    durdur: () => { konustu = true; kaydiBitir(); },
    iptal: () => {
      iptalMi = true;
      durduruldu = true;
      temizle();
      bittiMi = true;
    },
  };
}

/** Dış ses koruması / mikrofon duyarlılığı ön ayarları (VAD eşik, SNR çarpanı ve en kısa süre). */
export const DUYARLILIK_AYARLARI = {
  yakin: { ad: 'Yakın (Sıkı)', tabanMin: 0.032, carpan: 2.9, tepeMin: 0.042, minSure: 220, sessizlikMs: 600 },
  dengeli: { ad: 'Dengeli', tabanMin: 0.018, carpan: 2.25, tepeMin: 0.025, minSure: 190, sessizlikMs: 680 },
  hassas: { ad: 'Hassas', tabanMin: 0.011, carpan: 1.80, tepeMin: 0.016, minSure: 160, sessizlikMs: 800 },
};

/**
 * Kesintisiz akıllı dinleme ("Masa" demeden, mikrofon açık olduğu sürece sürekli dinler).
 * - Sunucuda yerel GPU Whisper varsa (`cozFn` + `kayitVar`): tek mikrofon akışı + 600 ms ön-tamponlu
 *   16 kHz tek kanal PCM/WAV yakalama (ilk hece asla kesilmez, Opus bozulması olmaz).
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
    let pcm = null;
    let kaydediyor = false;
    const onTampon = [];
    let parcalar = [];
    let taban = 0.01;
    let baslangic = 0;
    let sonSes = 0;
    let konusmaMs = 0;
    let tepeRms = 0;
    const AZAMI_MS = 20_000;
    const ON_TAMPON_ORNEK = Math.round(HEDEF_HZ * 0.60); // konuşmadan 600 ms öncesi her zaman kayda girer
    const ayar = () => DUYARLILIK_AYARLARI[duyarlilikAl()] || DUYARLILIK_AYARLARI.dengeli;

    const sifirla = () => {
      kaydediyor = false;
      parcalar = [];
      onTampon.length = 0;
      konusmaMs = 0;
      tepeRms = 0;
      seviye(0);
    };

    const parcayiCoz = async () => {
      const veri = parcalar;
      const sure = konusmaMs;
      const tepe = tepeRms;
      sifirla();
      if (!aktif || durakli || !veri.length) return;
      // Kısa tıkırtı / öksürük / uzak dış sesleri Whisper'a bile göndermeden at
      const a = ayar();
      if (sure < a.minSure || tepe < Math.max(a.tepeMin, taban * (a.carpan + 0.30))) return;
      cozuluyor = true;
      durum('cozuluyor');
      try {
        const blob = new Blob([wavOlustur(veri, HEDEF_HZ)], { type: 'audio/wav' });
        const metin = await cozFn(blob);
        if (aktif && !durakli && metin && metin.trim()) soz(metin.trim());
      } catch {
        // Geçici çözümleme hatası: dinlemeyi kapatma, sessizce devam et
      } finally {
        cozuluyor = false;
        if (aktif && !durakli) durum('hazir');
      }
    };

    navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    }).then(async (stream) => {
      if (!aktif) { stream.getTracks().forEach((t) => t.stop()); return; }
      akis = stream;
      pcm = await pcmAkisKur(stream, (parca, rms) => {
        if (!aktif || durakli || cozuluyor) { seviye(0); return; }
        const simdi = performance.now();
        const sureMs = (parca.length / HEDEF_HZ) * 1000;
        const a = ayar();
        const esik = Math.max(a.tabanMin, taban * a.carpan);

        if (!kaydediyor) {
          onTamponEkle(onTampon, parca, ON_TAMPON_ORNEK);
          if (rms < esik) taban = Math.min(0.032, Math.max(0.004, taban * 0.94 + rms * 0.06));
          if (rms > esik) {
            kaydediyor = true;
            parcalar = [...onTampon];
            onTampon.length = 0;
            baslangic = simdi;
            sonSes = simdi;
            konusmaMs = sureMs;
            tepeRms = rms;
            seviye(Math.min(1, rms * 9));
          } else {
            seviye(0);
          }
          return;
        }

        parcalar.push(parca);
        if (rms > tepeRms) tepeRms = rms;
        if (rms > esik) {
          sonSes = simdi;
          konusmaMs += sureMs;
          seviye(Math.min(1, rms * 9));
        } else {
          seviye(Math.min(0.15, rms * 4));
        }
        if (simdi - sonSes >= a.sessizlikMs || simdi - baslangic >= AZAMI_MS) {
          parcayiCoz();
        }
      });
      durum('hazir');
    }).catch((h) => {
      aktif = false;
      hata(h?.name === 'NotAllowedError' ? HATALAR['not-allowed'] : 'Mikrofon açılamadı.');
    });

    return {
      duraklat() {
        durakli = true;
        sifirla();
      },
      devam() {
        if (!aktif) return;
        sifirla();
        durakli = false;
        durum('hazir');
      },
      durdur() {
        aktif = false;
        durakli = true;
        sifirla();
        pcm?.kapat();
        akis?.getTracks().forEach((t) => t.stop());
        pcm = null;
        akis = null;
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

/** Ses tanıtma ve test için kısa (varsayılan 3,8 sn) 16 kHz WAV mikrofon kaydı alır; { bitir(), iptal(), sonuc: Promise<Blob> }. */
export function sesOrnegiKaydet({ sureMs = 3800, seviye = () => {} } = {}) {
  let akis = null;
  let pcm = null;
  let otomatik = null;
  let bittiMi = false;
  let iptalMi = false;
  const parcalar = [];

  const temizle = () => {
    clearTimeout(otomatik);
    pcm?.kapat();
    akis?.getTracks().forEach((t) => t.stop());
    pcm = null;
    akis = null;
    seviye(0);
  };

  let cozDis = null;
  let redDis = null;
  const sonuc = new Promise((coz, red) => { cozDis = coz; redDis = red; });

  const sonlandir = () => {
    if (bittiMi) return;
    bittiMi = true;
    temizle();
    if (iptalMi || !parcalar.length) { cozDis(null); return; }
    cozDis(new Blob([wavOlustur(parcalar, HEDEF_HZ)], { type: 'audio/wav' }));
  };

  navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  }).then(async (stream) => {
    if (iptalMi || bittiMi) { stream.getTracks().forEach((t) => t.stop()); cozDis(null); return; }
    akis = stream;
    pcm = await pcmAkisKur(stream, (parca, rms) => {
      if (iptalMi || bittiMi) return;
      parcalar.push(parca);
      seviye(rms);
    });
    otomatik = setTimeout(sonlandir, sureMs);
  }).catch((h) => {
    bittiMi = true;
    temizle();
    redDis(new Error(h?.name === 'NotAllowedError' ? HATALAR['not-allowed'] : 'Mikrofon açılamadı.'));
  });

  return {
    sonuc,
    bitir: sonlandir,
    iptal: () => { iptalMi = true; sonlandir(); },
  };
}
