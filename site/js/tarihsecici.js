// Tarih ve saat seçici: tarayıcının kendi (ay/gün/yıl, mavi) takvimi yerine uygulamanın
// siyah-beyaz, yuvarlak hatlı, Türkçe takvimi. Haftalar pazartesi başlar.
//
// Açılır takvim Popover API ile üst katmanda açılır: diyalog içinde de kırpılmaz.
// Klavye: oklar gün/hafta, PageUp/PageDown ay, Home/End hafta başı/sonu, Enter seçer, Esc kapatır.

import { el, ikon } from './ortak.js';

export const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const GUNLER = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const GUNLER_KISA = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];

const ikiHane = (n) => String(n).padStart(2, '0');

/** Yerel tarih -> 'YYYY-AA-GG'. */
export const isoGun = (d) => `${d.getFullYear()}-${ikiHane(d.getMonth() + 1)}-${ikiHane(d.getDate())}`;

/** 'YYYY-AA-GG' -> yerel gece yarısı (Date.parse UTC sayardı). */
export function gunOku(iso) {
  const [y, a, g] = iso.split('-').map(Number);
  return new Date(y, a - 1, g);
}

/** Pazartesi 0 ... Pazar 6. */
export const haftaGunu = (d) => (d.getDay() + 6) % 7;

export function tarihYazisi(iso, { gunAdi = true } = {}) {
  const d = gunOku(iso);
  const temel = `${d.getDate()} ${AYLAR[d.getMonth()]} ${d.getFullYear()}`;
  return gunAdi ? `${temel}, ${GUNLER[haftaGunu(d)]}` : temel;
}

/** Ayın görünen 6 haftası: pazartesiden başlayan 42 gün. */
export function ayIzgarasi(yil, ay) {
  const ilk = new Date(yil, ay, 1);
  const bas = new Date(yil, ay, 1 - haftaGunu(ilk));
  return Array.from({ length: 42 }, (_, i) => new Date(bas.getFullYear(), bas.getMonth(), bas.getDate() + i));
}

/**
 * Tarih alanı. { el, deger, ayarla(iso|null) } döner; deger 'YYYY-AA-GG' ya da null.
 */
export function tarihSecici({ id, deger = null, temizlenebilir = true, bos = 'Tarih seç', degisince = () => {} } = {}) {
  let secili = deger;
  let gorunen = secili ? gunOku(secili) : new Date();
  let odakGun = secili ? gunOku(secili) : new Date();

  const yazi = el('span', { class: 'tarih-yazi' });
  const dugme = el('button', {
    class: 'girdi tarih-dugme', type: 'button', id, 'aria-haspopup': 'dialog', 'aria-expanded': 'false',
    on: { click: () => (acik() ? kapat() : ac()) },
  }, ikon('takvim'), yazi);

  const baslik = el('span', { class: 'tarih-baslik', 'aria-live': 'polite' });
  const izgara = el('div', { class: 'tarih-izgara', role: 'grid' });
  const acilir = el('div', {
    class: 'tarih-acilir', popover: 'manual', role: 'dialog', 'aria-label': 'Tarih seç',
  },
  el('div', { class: 'tarih-ust' },
    el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': 'Önceki ay', on: { click: () => ayKaydir(-1) } }, ikon('sol')),
    baslik,
    el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': 'Sonraki ay', on: { click: () => ayKaydir(1) } }, ikon('sag'))),
  el('div', { class: 'tarih-gunler', 'aria-hidden': 'true' }, GUNLER_KISA.map((g) => el('span', { text: g }))),
  izgara,
  el('div', { class: 'tarih-alt' },
    temizlenebilir ? el('button', { class: 'tarih-metin-dugme', type: 'button', text: 'Temizle', on: { click: () => sec(null) } }) : el('span'),
    el('button', { class: 'tarih-metin-dugme', type: 'button', text: 'Bugün', on: { click: () => sec(isoGun(new Date())) } })));

  const kok = el('div', { class: 'tarih-secici' }, dugme, acilir);

  function yaziCiz() {
    yazi.textContent = secili ? tarihYazisi(secili) : bos;
    dugme.classList.toggle('bos', !secili);
  }

  function izgaraCiz(odaklan = false) {
    const yil = gorunen.getFullYear();
    const ay = gorunen.getMonth();
    baslik.textContent = `${AYLAR[ay]} ${yil}`;
    const bugun = isoGun(new Date());
    const odak = isoGun(odakGun);
    const gunler = ayIzgarasi(yil, ay);
    const satirlar = [];
    for (let h = 0; h < 6; h += 1) {
      satirlar.push(el('div', { class: 'tarih-satir', role: 'row' }, gunler.slice(h * 7, h * 7 + 7).map((d) => {
        const iso = isoGun(d);
        return el('button', {
          class: ['tarih-gun', d.getMonth() !== ay && 'baska-ay', iso === bugun && 'bugun', iso === secili && 'secili'].filter(Boolean).join(' '),
          type: 'button', role: 'gridcell', tabindex: iso === odak ? '0' : '-1', dataset: { gun: iso },
          'aria-selected': String(iso === secili), 'aria-label': tarihYazisi(iso),
          text: String(d.getDate()),
          on: { click: () => sec(iso) },
        });
      })));
    }
    izgara.replaceChildren(...satirlar);
    if (odaklan) izgara.querySelector(`[data-gun="${odak}"]`)?.focus();
  }

  function ayKaydir(adim) {
    gorunen = new Date(gorunen.getFullYear(), gorunen.getMonth() + adim, 1);
    const sonGun = new Date(gorunen.getFullYear(), gorunen.getMonth() + 1, 0).getDate();
    odakGun = new Date(gorunen.getFullYear(), gorunen.getMonth(), Math.min(odakGun.getDate(), sonGun));
    izgaraCiz();
  }

  function gunKaydir(gun) {
    odakGun = new Date(odakGun.getFullYear(), odakGun.getMonth(), odakGun.getDate() + gun);
    gorunen = new Date(odakGun.getFullYear(), odakGun.getMonth(), 1);
    izgaraCiz(true);
  }

  function sec(iso) {
    secili = iso;
    yaziCiz();
    kapat();
    dugme.focus();
    degisince(secili);
  }

  const acik = () => acilir.matches(':popover-open');

  function yerlestir() {
    const r = dugme.getBoundingClientRect();
    const genislik = acilir.offsetWidth;
    const yukseklik = acilir.offsetHeight;
    const altta = r.bottom + 8 + yukseklik <= innerHeight || r.top - 8 - yukseklik < 0;
    acilir.style.left = `${Math.max(8, Math.min(r.left, innerWidth - genislik - 8))}px`;
    acilir.style.top = `${altta ? r.bottom + 8 : r.top - 8 - yukseklik}px`;
    acilir.dataset.yon = altta ? 'alt' : 'ust';
  }

  function disariTik(olay) {
    if (!kok.contains(olay.target)) kapat();
  }

  function ac() {
    odakGun = secili ? gunOku(secili) : new Date();
    gorunen = new Date(odakGun.getFullYear(), odakGun.getMonth(), 1);
    izgaraCiz();
    acilir.showPopover();
    yerlestir();
    dugme.setAttribute('aria-expanded', 'true');
    izgara.querySelector('[tabindex="0"]')?.focus();
    document.addEventListener('pointerdown', disariTik, true);
    addEventListener('resize', kapat, { once: true });
  }

  function kapat() {
    if (!acik()) return;
    acilir.hidePopover();
    dugme.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', disariTik, true);
  }

  acilir.addEventListener('keydown', (olay) => {
    const adimlar = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (olay.key === 'Escape') {
      olay.preventDefault();
      olay.stopPropagation(); // diyaloğu ve sayfayı kapatmasın
      kapat();
      dugme.focus();
      return;
    }
    if (!olay.target.classList?.contains('tarih-gun')) return;
    if (olay.key in adimlar) gunKaydir(adimlar[olay.key]);
    else if (olay.key === 'PageUp' || olay.key === 'PageDown') {
      const adim = olay.key === 'PageUp' ? -1 : 1;
      odakGun = new Date(odakGun.getFullYear(), odakGun.getMonth() + adim, odakGun.getDate());
      gorunen = new Date(odakGun.getFullYear(), odakGun.getMonth(), 1);
      izgaraCiz(true);
    } else if (olay.key === 'Home') gunKaydir(-haftaGunu(odakGun));
    else if (olay.key === 'End') gunKaydir(6 - haftaGunu(odakGun));
    else return;
    olay.preventDefault();
  });

  yaziCiz();
  return {
    el: kok,
    get deger() { return secili; },
    ayarla(iso) { secili = iso; yaziCiz(); },
  };
}

/** 'SS:DD' saat alanı; "9", "930", "9.30", "21" gibi yazımları düzeltir, ↑/↓ 15 dakika oynatır. */
export function saatSecici({ id, deger = '09:00' } = {}) {
  let gecerli = deger;
  const alan = el('input', {
    class: 'girdi saat-girdi', id, type: 'text', inputmode: 'numeric', maxlength: 5,
    autocomplete: 'off', placeholder: 'SS:DD', value: deger, 'aria-label': 'Saat',
  });

  function coz(metin) {
    const rakam = metin.replace(/[^\d]/g, '');
    if (!rakam) return null;
    let saat;
    let dakika;
    if (/[:.]/.test(metin)) {
      const [s, d = '0'] = metin.split(/[:.]/);
      saat = Number(s);
      dakika = Number(d.padEnd(2, '0').slice(0, 2));
    } else if (rakam.length <= 2) {
      saat = Number(rakam);
      dakika = 0;
    } else {
      saat = Number(rakam.slice(0, rakam.length - 2));
      dakika = Number(rakam.slice(-2));
    }
    if (!(saat >= 0 && saat <= 23 && dakika >= 0 && dakika <= 59)) return null;
    return `${ikiHane(saat)}:${ikiHane(dakika)}`;
  }

  function onayla() {
    const yeni = coz(alan.value);
    if (yeni) gecerli = yeni;
    alan.value = gecerli;
    alan.classList.toggle('hatali', false);
  }

  alan.addEventListener('blur', onayla);
  alan.addEventListener('input', () => alan.classList.toggle('hatali', alan.value.length >= 3 && !coz(alan.value)));
  alan.addEventListener('keydown', (olay) => {
    if (olay.key !== 'ArrowUp' && olay.key !== 'ArrowDown') return;
    olay.preventDefault();
    onayla();
    const [s, d] = gecerli.split(':').map(Number);
    const toplam = (s * 60 + d + (olay.key === 'ArrowUp' ? 15 : -15) + 1440) % 1440;
    gecerli = `${ikiHane(Math.floor(toplam / 60))}:${ikiHane(toplam % 60)}`;
    alan.value = gecerli;
  });

  return {
    el: alan,
    get deger() { onayla(); return gecerli; },
    ayarla(v) { gecerli = v; alan.value = v; },
  };
}
