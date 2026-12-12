// PDF'ler: solda liste, sağda okuyucu. Bırak ya da Yükle ile eklenir.

import { api } from '../api.js';
import { temaSinifi } from '../tema.js';
import { boyutYaz, el, govde as adGovde, hataBildir, ikon, ikonDugme, onayla, tarihYaz } from '../ortak.js';
import { KABUL, birakmaAlani, dosyaSec, dosyalariYukle } from '../yukleyici.js';

export default {
  ad: 'pdf',
  baslik: 'PDF',
  kat: 'pdf',

  sayac(k) {
    return k.ogeler.pdf.length ? String(k.ogeler.pdf.length) : '';
  },

  onizleme(k) {
    const liste = k.ogeler.pdf;
    if (!liste.length) return el('span', { class: 'kart-bos', text: 'Ders PDF’lerini buraya bırak.' });
    return el('span', { class: 'satir-onizleme' },
      ...liste.slice(0, 4).map((o) => el('span', { class: 'onizleme-satir' },
        el('span', { class: 'satir-ad', text: adGovde(o.ad) }),
        el('span', { class: 'mono soluk', text: boyutYaz(o.boyut) }))),
      liste.length > 4 ? el('span', { class: 'mono soluk', text: `+${liste.length - 4} daha` }) : null);
  },

  kur(govde, k, ctx) {
    const anahtar = `tezgah:pdf:${k.id}`;
    let secili = sessionStorage.getItem(anahtar);

    const liste = el('ul', { class: 'dosya-listesi', 'aria-label': 'PDF listesi' });
    const okuyucuBaslik = el('span', { class: 'okuyucu-ad' });
    const okuyucuEylem = el('span', { class: 'okuyucu-eylem' });
    const cerceve = el('iframe', { class: 'okuyucu-cerceve', title: 'PDF okuyucu' });
    const okuyucu = el('section', { class: `okuyucu ${temaSinifi()}` },
      el('header', { class: 'okuyucu-ust' }, okuyucuBaslik, okuyucuEylem), cerceve);
    const bos = el('div', { class: 'bos buyuk-birakma' },
      ikon('yukle'),
      el('strong', { text: 'PDF yok' }),
      el('span', { text: 'Dosyaları bu alana bırak ya da Yükle’ye bas.' }));
    const yerlesim = el('div', { class: 'pdf-yerlesim' }, el('aside', { class: 'pdf-yan' }, liste), okuyucu);

    function ac(ad, sayfa = null) {
      secili = ad;
      sessionStorage.setItem(anahtar, ad);
      liste.querySelectorAll('[aria-current]').forEach((s) => s.removeAttribute('aria-current'));
      liste.querySelector(`[data-ad="${CSS.escape(ad)}"]`)?.setAttribute('aria-current', 'true');
      okuyucuBaslik.textContent = ad;
      okuyucuEylem.replaceChildren(
        ikonDugme('disari', 'Varsayılan PDF uygulamasında aç', () => api.ogeAc(k.id, 'pdf', ad).catch(hataBildir)),
        ikonDugme('sil', 'PDF’i sil', () => sil(ad)));
      const adres = `${api.ogeUrl(k.id, 'pdf', ad)}#${sayfa ? `page=${sayfa}&` : ''}view=FitH&navpanes=0`;
      if (sayfa && cerceve.getAttribute('src')) {
        // yalnız "#..." kısmı değişen adres belge yeniden yüklemez: sayfa atlaması için boşaltıp yeniden yükle
        cerceve.src = 'about:blank';
        requestAnimationFrame(() => { cerceve.src = adres; });
      } else {
        cerceve.src = adres;
      }
    }

    function ciz() {
      const ogeler = k.ogeler.pdf;
      bos.hidden = ogeler.length > 0;
      yerlesim.hidden = ogeler.length === 0;
      liste.replaceChildren(...ogeler.map((o) => el('li', {},
        el('button', {
          class: 'dosya-satir', type: 'button', dataset: { ad: o.ad },
          on: { click: () => ac(o.ad) },
        },
        el('span', { class: 'satir-ad', text: adGovde(o.ad) }),
        el('span', { class: 'mono soluk', text: `${boyutYaz(o.boyut)} · ${tarihYaz(o.degisme)}` })))));
      if (!ogeler.length) {
        cerceve.removeAttribute('src');
        return;
      }
      ac(ogeler.some((o) => o.ad === secili) ? secili : ogeler[0].ad);
    }

    async function yukle(dosyalar) {
      const sonuc = await dosyalariYukle(k.id, dosyalar, 'pdf');
      if (!sonuc.length) return;
      await ctx.yenile();
      secili = sonuc[sonuc.length - 1].oge.ad;
      ciz();
    }

    async function sil(ad) {
      const evet = await onayla({ baslik: `“${adGovde(ad)}” silinsin mi?`, metin: 'Dosya depodaki .cop dizinine taşınır.', evet: 'Sil' });
      if (!evet) return;
      try {
        await api.ogeSil(k.id, 'pdf', ad);
        await ctx.yenile();
        ciz();
      } catch (h) {
        hataBildir(h);
      }
    }

    ctx.ustSag.append(el('button', {
      class: 'dugme dugme-birincil', type: 'button', on: { click: () => dosyaSec(KABUL.pdf, yukle) },
    }, ikon('yukle'), 'Yükle'));
    govde.append(bos, yerlesim);
    const kaldir = birakmaAlani(govde, yukle);
    ciz();
    return {
      odak: () => liste.querySelector('[aria-current] button, [aria-current]')?.focus({ preventScroll: true }),
      /** Aramadan gelindi (panel.js): aranan PDF'i, sonuç sayfasında aç. */
      hedef: (h) => { if (h.ad && k.ogeler.pdf.some((o) => o.ad === h.ad)) ac(h.ad, h.sayfa); },
      yik: kaldir,
    };
  },
};
