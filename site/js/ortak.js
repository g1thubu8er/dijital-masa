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

const SVG_ACIK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true">';
const IKONLAR = {
  geri: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
  arti: '<path d="M12 4v16M4 12h16"/>',
  menu: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  disari: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  depo: '<path d="M3 6h7l2 2h9v12H3z"/>',
  telefon: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  sil: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  kapat: '<path d="M6 6l12 12M18 6L6 18"/>',
  ara: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  oynat: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
  duraklat: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none"/>',
  kayit: '<circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/>',
  dur: '<path d="M6.5 6.5h11v11h-11z" fill="currentColor" stroke="none"/>',
  yukle: '<path d="M12 16V4M6 10l6-6 6 6M4 20h16"/>',
  indir: '<path d="M12 4v12M6 10l6 6 6-6M4 20h16"/>',
  sol: '<path d="M15 5l-7 7 7 7"/>',
  sag: '<path d="M9 5l7 7-7 7"/>',
  karistir: '<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  tutamak: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="2.6"/>',
  kalem: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
  tik: '<path d="M5 12.5l4.5 4.5L19 7.5" stroke-width="2"/>',
  odak: '<rect x="4" y="4" width="16" height="16"/><rect x="9" y="9" width="6" height="6" fill="currentColor" stroke="none"/>',
  zil: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4"/>',
  takvim: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  tema: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
  tekrar: '<path d="M19 12a7 7 0 1 1-2.1-5M19 4v4h-4"/>',
};

export function ikon(ad) {
  const kap = document.createElement('span');
  kap.innerHTML = SVG_ACIK + IKONLAR[ad] + '</svg>';
  return kap.firstElementChild;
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
  sarili.hemen = () => {
    if (zamanlayici === null) return;
    clearTimeout(zamanlayici);
    zamanlayici = null;
    fn();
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
