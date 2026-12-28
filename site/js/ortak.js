// Ortak yardımcılar: öğe kurucu, ikonlar, biçimleyiciler, bildirim ve diyaloglar.

// tarihsecici.js de bu modülü içe aktarır; döngü zararsız, çünkü iki taraf da
// birbirini yalnız fonksiyon içinde (çağrı anında) kullanır.
import { tarihSecici } from './tarihsecici.js';

/**
 * Küçük bir hiperscript: el('button', {class: 'dugme', on: {click}}, 'Metin')
 * Kullanıcı içeriği her zaman textContent ile yazılır; innerHTML yalnız sabit ikonlar içindir.
 */
export function el(etiket, ozellikler = {}, ...cocuklar) {
  const dugum = document.createElement(etiket);
  for (const [anahtar, deger] of Object.entries(ozellikler || {})) {
    if (deger === undefined || deger === null || deger === false) continue;
    if (anahtar === 'class') dugum.className = deger;
    else if (anahtar === 'text') dugum.textContent = deger;
    else if (anahtar === 'on') for (const [olay, fn] of Object.entries(deger)) dugum.addEventListener(olay, fn);
    else if (anahtar === 'dataset') Object.assign(dugum.dataset, deger);
    else if (anahtar === 'style' && typeof deger === 'object') {
      for (const [k, v] of Object.entries(deger)) dugum.style.setProperty(k, v);
    } else if (anahtar in dugum && typeof deger !== 'string') dugum[anahtar] = deger;
    else dugum.setAttribute(anahtar, deger === true ? '' : deger);
  }
  for (const cocuk of cocuklar.flat()) {
    if (cocuk === null || cocuk === undefined || cocuk === false) continue;
    dugum.append(cocuk instanceof Node ? cocuk : document.createTextNode(String(cocuk)));
  }
  return dugum;
}

const SVG_ACIK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
const IKONLAR = {
  geri: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  arti: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  menu: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  disari: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  depo: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  telefon: '<rect x="6" y="2" width="12" height="20" rx="2" ry="2"/><path d="M12 18h.01"/>',
  sil: '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  kapat: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  ara: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
  oynat: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" fill="currentColor"/>',
  duraklat: '<rect x="6.5" y="4" width="3" height="16" rx="1" fill="currentColor"/><rect x="14.5" y="4" width="3" height="16" rx="1" fill="currentColor"/>',
  ata: '<path d="m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551"/>',
  asagi: '<path d="m6 9 6 6 6-6"/>',
  eksi: '<path d="M5 12h14"/>',
  yerimi: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
  kamera: '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
  mikrofon: '<path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/>',
  kayit: '<circle cx="12" cy="12" r="5.5" fill="currentColor"/>',
  dur: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>',
  liste: '<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>',
  asistan: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>',
  sohbet: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  yukle: '<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
  indir: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
  sol: '<path d="m15 18-6-6 6-6"/>',
  sag: '<path d="m9 18 6-6-6-6"/>',
  karistir: '<path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22"/><path d="M2 6h1.972a4 4 0 0 1 3.6 2.2"/><path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45"/>',
  tutamak: '<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>',
  kalem: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  imza: '<path d="m21 17-2.156-1.868A.5.5 0 0 0 18 15.5v.5a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1c0-2.545-3.991-3.97-8.5-4a1 1 0 0 0 0 5c4.153 0 4.745-11.295 5.708-13.5a2.5 2.5 0 1 1 3.31 3.284"/><path d="M3 21h18"/>',
  silgi: '<path d="M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21"/><path d="m5.082 11.09 8.828 8.828"/>',
  kagit: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8"/><path d="M8 12h8"/><path d="M8 16h8"/>',
  buyut: '<path d="M15 3h6v6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/><path d="M9 21H3v-6"/>',
  kucult: '<path d="m14 10 7-7"/><path d="M20 10h-6V4"/><path d="m3 21 7-7"/><path d="M4 14h6v6"/>',
  tik: '<path d="M20 6 9 17l-5-5"/>',
  odak: '<circle cx="12" cy="12" r="3"/><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>',
  zil: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  takvim: '<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/>',
  tema: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
  tekrar: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  sabitle: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  kart: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>',
  geriAl: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
  ileriAl: '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/>',
  ayar: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
};

export function ikon(ad) {
  const kap = document.createElement('span');
  kap.innerHTML = SVG_ACIK + IKONLAR[ad] + '</svg>';
  const svg = kap.firstElementChild;
  svg.dataset.ikon = ad; // ikon-hareket.css bu kancayla canlandırır
  return svg;
}

export function ikonDugme(ad, etiket, tiklama, ek = {}) {
  return el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': etiket, title: etiket, on: { click: tiklama }, ...ek }, ikon(ad));
}

// ----------------------------------------------------------- biçimleyiciler
const TARIH = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const TARIH_YILLI = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
const SAYI = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

export function tarihYaz(iso) {
  if (!iso) return '';
  const t = new Date(iso);
  return t.getFullYear() === new Date().getFullYear() ? TARIH.format(t) : TARIH_YILLI.format(t);
}

export function boyutYaz(bayt) {
  if (bayt < 1024) return `${bayt} B`;
  const birimler = ['KB', 'MB', 'GB'];
  let deger = bayt / 1024;
  let i = 0;
  while (deger >= 1024 && i < birimler.length - 1) {
    deger /= 1024;
    i += 1;
  }
  return `${SAYI.format(deger)} ${birimler[i]}`;
}

export function sureYaz(saniye) {
  if (!Number.isFinite(saniye) || saniye < 0) return '–:––';
  const s = Math.floor(saniye);
  const dk = Math.floor(s / 60);
  return `${dk}:${String(s % 60).padStart(2, '0')}`;
}

export function uzanti(ad) {
  const i = ad.lastIndexOf('.');
  return i > 0 ? ad.slice(i + 1).toLocaleUpperCase('tr').slice(0, 5) : '—';
}

export function govde(ad) {
  const i = ad.lastIndexOf('.');
  return i > 0 ? ad.slice(0, i) : ad;
}

export const azHareket = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Telefon (dar ya da dokunmatik ekran): hareketler kısa ve sıkı olur, parmak beklemez. */
export const kisaHareket = () => matchMedia('(max-width: 560px), (pointer: coarse)').matches;

/** Geçerli temanın zemin sınıfı (tema.js ile aynı anahtar; tema.js bu modülü içe aktardığı için burada okunur). */
export const zeminSinifi = () => (localStorage.getItem('tezgah:tema') === 'acik' ? 'zemin-beyaz' : 'zemin-siyah');

export function kimlik() {
  return crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0');
}

/** Gecikmeli çağrı; .hemen() bekleyen çağrıyı anında çalıştırır. */
export function geciktir(fn, ms) {
  let zamanlayici = null;
  const sarili = () => {
    clearTimeout(zamanlayici);
    zamanlayici = setTimeout(() => {
      zamanlayici = null;
      fn();
    }, ms);
  };
  sarili.hemen = (...args) => {
    if (zamanlayici === null) return;
    clearTimeout(zamanlayici);
    zamanlayici = null;
    fn(...args);
  };
  sarili.bekliyor = () => zamanlayici !== null;
  return sarili;
}

/** Yazı alanında mı? (Esc ve kısayollar için) */
export function yaziAlanindaMi(hedef = document.activeElement) {
  return !!hedef && (hedef.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(hedef.tagName));
}

// ----------------------------------------------------------------- bildirim
let bildirimKabi = null;

export function bildir(mesaj, { eylem = null, sure = 3200 } = {}) {
  if (!bildirimKabi) {
    bildirimKabi = el('div', { class: 'bildirimler', role: 'status', 'aria-live': 'polite' });
    document.body.append(bildirimKabi);
  }
  const kutu = el('div', { class: 'bildirim' }, el('span', { text: mesaj }));
  let bitti = false;
  const kapat = () => {
    if (bitti) return;
    bitti = true;
    kutu.classList.add('cikiyor');
    kutu.addEventListener('animationend', () => kutu.remove(), { once: true });
  };
  if (eylem) {
    kutu.append(el('button', { type: 'button', text: eylem.ad, on: { click: () => { eylem.fn(); kapat(); } } }));
  }
  bildirimKabi.append(kutu);
  setTimeout(kapat, eylem ? Math.max(sure, 5000) : sure);
  return kapat;
}

export function hataBildir(hata) {
  console.error(hata);
  bildir(hata?.message || 'Bir şeyler ters gitti');
}

// ---------------------------------------------------------------- diyaloglar
export function pencereKur(...icerik) {
  const pencere = el('dialog', { class: `pencere temali ${zeminSinifi()}` }, ...icerik);
  document.body.append(pencere);
  pencere.addEventListener('close', () => setTimeout(() => pencere.remove(), 0));
  return pencere;
}

/** Evet/hayır sorusu; Promise<boolean>. */
export function onayla({ baslik, metin = '', evet = 'Tamam', hayir = 'Vazgeç' }) {
  return new Promise((coz) => {
    const evetDugme = el('button', { class: 'dugme dugme-birincil', type: 'button', text: evet });
    const hayirDugme = el('button', { class: 'dugme', type: 'button', text: hayir });
    const pencere = pencereKur(
      el('h2', { text: baslik }),
      metin && el('p', { text: metin }),
      el('div', { class: 'pencere-eylemler' }, hayirDugme, evetDugme),
    );
    let sonuc = false;
    evetDugme.addEventListener('click', () => { sonuc = true; pencere.close(); });
    hayirDugme.addEventListener('click', () => pencere.close());
    pencere.addEventListener('close', () => coz(sonuc));
    pencere.showModal();
    hayirDugme.focus();
  });
}

export const TURLER = [
  ['ders', 'Ders'],
  ['proje', 'Proje'],
  ['kisisel', 'Kişisel'],
];

export function turAdi(tur) {
  return (TURLER.find(([k]) => k === tur) || TURLER[1])[1];
}

/**
 * Klasör oluşturma/düzenleme penceresi. kaydet(ad, tur) hata fırlatırsa
 * hata pencerede gösterilir ve pencere açık kalır.
 */
export function klasorPenceresi({ baslik, ad = '', tur = 'ders', sinav = null, dugme, kaydet }) {
  const kimlikEk = kimlik();
  const girdi = el('input', { class: 'girdi', id: `ad-${kimlikEk}`, name: 'ad', value: ad, maxlength: 80, autocomplete: 'off', required: true });
  const hata = el('div', { class: 'alan-hata', role: 'alert' });
  const tarih = tarihSecici({ id: `sinav-${kimlikEk}`, deger: sinav || null, bos: 'Tarih yok' });
  const secici = el('div', { class: 'secici', role: 'radiogroup', 'aria-label': 'Tür' },
    TURLER.flatMap(([deger, etiket]) => {
      const id = `tur-${deger}-${kimlikEk}`;
      return [
        el('input', { type: 'radio', name: 'tur', id, value: deger, checked: deger === tur }),
        el('label', { for: id, text: etiket }),
      ];
    }));
  const form = el('form', { method: 'dialog', class: 'alan', style: { gap: 'var(--b5)' } },
    el('div', { class: 'alan' }, el('label', { for: girdi.id, text: 'Ad' }), girdi, hata),
    el('div', { class: 'alan' }, el('span', { class: 'alan-etiket', text: 'Tür' }), secici),
    el('div', { class: 'alan' },
      el('label', { for: `sinav-${kimlikEk}`, text: 'Sınav ya da teslim tarihi' }), tarih.el,
      el('span', { class: 'mono soluk alan-not', text: 'İsteğe bağlı. Doluysa karede kalan gün görünür.' })),
    el('div', { class: 'pencere-eylemler' },
      el('button', { class: 'dugme', type: 'button', value: 'iptal', text: 'Vazgeç', on: { click: () => pencere.close() } }),
      el('button', { class: 'dugme dugme-birincil', type: 'submit', text: dugme })));
  const pencere = pencereKur(el('h2', { text: baslik }), form);
  form.addEventListener('submit', async (olay) => {
    olay.preventDefault();
    const deger = girdi.value.trim();
    if (!deger) {
      hata.textContent = 'Bir ad yaz.';
      girdi.focus();
      return;
    }
    try {
      await kaydet(deger, new FormData(form).get('tur'), tarih.deger);
      pencere.close();
    } catch (h) {
      hata.textContent = h.message;
    }
  });
  pencere.showModal();
  girdi.focus();
  girdi.select();
}

/** Küçük açılır menü: [{ad, fn, tehlikeli}] */
export function menuAc(bagli, ogeler) {
  document.querySelector('.acilir-menu')?.remove();
  const kutu = bagli.getBoundingClientRect();
  const menu = el('div', { class: `acilir-menu temali ${zeminSinifi()}`, role: 'menu' },
    ogeler.map(({ ad, fn }) => el('button', {
      type: 'button', role: 'menuitem', text: ad,
      on: { click: () => { kapat(); fn(); } },
    })));
  document.body.append(menu);
  const genislik = menu.offsetWidth;
  menu.style.left = `${Math.min(kutu.right - genislik, innerWidth - genislik - 8)}px`;
  menu.style.top = `${Math.min(kutu.bottom + 4, innerHeight - menu.offsetHeight - 8)}px`;
  const disari = (olay) => { if (!menu.contains(olay.target)) kapat(); };
  const tus = (olay) => { if (olay.key === 'Escape') { olay.stopPropagation(); kapat(); bagli.focus(); } };
  function kapat() {
    menu.remove();
    document.removeEventListener('pointerdown', disari, true);
    document.removeEventListener('keydown', tus, true);
  }
  setTimeout(() => {
    document.addEventListener('pointerdown', disari, true);
    document.addEventListener('keydown', tus, true);
  });
  menu.querySelector('button')?.focus();
}
