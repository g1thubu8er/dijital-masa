// Not panosu: kartlar halinde notlar, yazarken kendiliğinden kaydedilir.

import { api } from '../api.js';
import { bildir, el, geciktir, hataBildir, ikon, kimlik, tarihYaz } from '../ortak.js';

function ilkSatirlar(metin, adet) {
  return metin.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, adet);
}

export default {
  ad: 'notlar',
  baslik: 'Notlar',

  sayac(k) {
    return k.notlar.length ? String(k.notlar.length) : '';
  },

  onizleme(k) {
    const dolu = k.notlar.filter((n) => n.metin.trim());
    if (!dolu.length) return el('span', { class: 'kart-bos', text: 'Not panosu boş.' });
    const son = [...dolu].sort((a, b) => (b.guncelleme > a.guncelleme ? 1 : -1));
    return el('span', { class: 'not-onizleme' },
      ...son.slice(0, 2).map((n) => el('span', { class: 'not-parca' },
        ...ilkSatirlar(n.metin, 3).map((s, i) => el('span', { class: i ? '' : 'ilk', text: s })),
        el('span', { class: 'mono soluk', text: tarihYaz(n.guncelleme) }))));
  },

  kur(govde, k, ctx) {
    const durum = el('span', { class: 'mono soluk kayit-durumu', 'aria-live': 'polite' });
    const pano = el('div', { class: 'not-panosu' });
    const bos = el('div', { class: 'bos' },
      el('strong', { text: 'Pano boş' }),
      el('span', { text: 'Aklına geleni yaz; yazdıkça kaydedilir.' }));

    const kaydet = geciktir(async () => {
      durum.textContent = 'kaydediliyor…';
      try {
        await api.notlar(k.id, k.notlar);
        durum.textContent = 'kaydedildi';
      } catch (h) {
        durum.textContent = 'kaydedilemedi';
        hataBildir(h);
      }
    }, 600);

    function boyutla(alan) {
      alan.style.height = 'auto';
      alan.style.height = `${alan.scrollHeight + 2}px`;
    }

    function kartKur(not) {
      const zaman = el('span', { class: 'mono soluk', text: tarihYaz(not.guncelleme) });
      const alan = el('textarea', { class: 'not-metin', 'aria-label': 'Not', placeholder: 'Yaz…', spellcheck: true, lang: 'tr' });
      alan.value = not.metin;
      alan.addEventListener('input', () => {
        not.metin = alan.value;
        not.guncelleme = new Date().toISOString();
        zaman.textContent = tarihYaz(not.guncelleme);
        boyutla(alan);
        durum.textContent = '';
        kaydet();
      });
      const kart = el('article', { class: 'not', dataset: { id: not.id } },
        alan,
        el('footer', {}, zaman,
          el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': 'Notu sil', title: 'Sil', on: { click: () => sil(not) } }, ikon('sil'))));
      requestAnimationFrame(() => boyutla(alan));
      return kart;
    }

    function ciz() {
      pano.replaceChildren(...k.notlar.map(kartKur));
      bos.hidden = k.notlar.length > 0;
    }

    function yeni() {
      const an = new Date().toISOString();
      const not = { id: kimlik(), metin: '', olusturma: an, guncelleme: an };
      k.notlar.unshift(not);
      const kart = kartKur(not);
      pano.prepend(kart);
      bos.hidden = true;
      kart.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' });
      kart.querySelector('textarea').focus();
      kaydet();
    }

    function sil(not) {
      const sira = k.notlar.indexOf(not);
      k.notlar.splice(sira, 1);
      ciz();
      kaydet();
      if (!not.metin.trim()) return;
      bildir('Not silindi', { eylem: { ad: 'Geri al', fn: () => { k.notlar.splice(sira, 0, not); ciz(); kaydet(); } } });
    }

    ctx.ustSag.append(durum,
      el('button', { class: 'dugme dugme-birincil', type: 'button', on: { click: yeni } }, ikon('arti'), 'Not'));
    govde.append(bos, pano);
    ciz();

    const sayfaGizlendi = () => kaydet.hemen();
    window.addEventListener('pagehide', sayfaGizlendi);
    return {
      odak: () => (pano.querySelector('textarea') || ctx.ustSag.querySelector('.dugme-birincil'))?.focus({ preventScroll: true }),
      yik: () => {
        window.removeEventListener('pagehide', sayfaGizlendi);
        // boş notları bırakma
        const once = k.notlar.length;
        k.notlar = k.notlar.filter((n) => n.metin.trim());
        if (k.notlar.length !== once) kaydet();
        kaydet.hemen();
      },
    };
  },
};
