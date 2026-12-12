// Ses: tarayıcının konuşma tanıma (STT) ve okuma (TTS) özellikleri. Tanıma Chrome'da sesi Google'ın servisine
// gönderir (internet gerekir); okuma cihazda yapılır. Tarayıcıda yoksa asistan yazıyla çalışır.

const Tanima = window.SpeechRecognition || window.webkitSpeechRecognition;
export const tanimaVar = Boolean(Tanima);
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
