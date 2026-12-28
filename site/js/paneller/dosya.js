// Dosyalar: her türden dosya. Satıra tıklayınca bilgisayarın varsayılan uygulamasıyla açılır.

import { api } from '../api.js';
import { yerelMi } from '../uzak.js';
import { boyutYaz, el, govde as adGovde, hataBildir, ikon, onayla, tarihYaz, uzanti } from '../ortak.js';
import { birakmaAlani, dosyaSec, dosyalariYukle } from '../yukleyici.js';

export default {
  ad: 'dosya',
  baslik: 'Dosyalar',
  kat: 'dosya',

  sayac(k) {
    return k.ogeler.dosya.length ? String(k.ogeler.dosya.length) : '';
  },

  onizleme(k) {
    const liste = k.ogeler.dosya;
    if (!liste.length) return el('span', { class: 'kart-bos', text: 'Proje dosyaları, belgeler, arşivler.' });
    return el('span', { class: 'satir-onizleme' },
      ...liste.slice(0, 4).map((o) => el('span', { class: 'onizleme-satir' },
        el('span', { class: 'uzanti-rozet mono', text: uzanti(o.ad) }),
        el('span', { class: 'satir-ad', text: adGovde(o.ad) }))),
      liste.length > 4 ? el('span', { class: 'mono soluk', text: `+${liste.length - 4} daha` }) : null);
  },

  kur(govde, k, ctx) {
    const liste = el('ul', { class: 'dosya-tablosu', 'aria-label': 'Dosyalar' });
    const bos = el('div', { class: 'bos buyuk-birakma' },
      ikon('yukle'),
      el('strong', { text: 'Dosya yok' }),
      el('span', { text: 'Her türden dosyayı bu alana bırak ya da Yükle’ye bas.' }));

    function ciz() {
      bos.hidden = k.ogeler.dosya.length > 0;
      liste.replaceChildren(...k.ogeler.dosya.map((o) => el('li', { class: 'dosya-satiri', dataset: { ad: o.ad } },
        el('button', {
          class: 'dosya-ac', type: 'button', title: 'Varsayılan uygulamayla aç',
          on: { click: () => api.ogeAc(k.id, 'dosya', o.ad).catch(hataBildir) },
        },
        el('span', { class: 'uzanti-rozet mono', text: uzanti(o.ad) }),
        el('span', { class: 'satir-ad', text: o.ad }),
        el('span', { class: 'mono soluk', text: boyutYaz(o.boyut) }),
        el('span', { class: 'mono soluk', text: tarihYaz(o.degisme) })),
        el('span', { class: 'satir-eylem' },
          el('a', { class: 'ikon-dugme', href: api.ogeUrl(k.id, 'dosya', o.ad), download: o.ad, 'aria-label': `${o.ad} indir`, title: 'İndir' }, ikon('indir')),
          el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': `${o.ad} sil`, title: 'Sil', on: { click: () => sil(o) } }, ikon('sil'))))));
    }

    async function yukle(dosyalar) {
      const sonuc = await dosyalariYukle(k.id, dosyalar, 'dosya');
      if (!sonuc.length) return;
      await ctx.yenile();
      ciz();
    }

    async function sil(oge) {
      const evet = await onayla({ baslik: `“${oge.ad}” silinsin mi?`, metin: 'Dosya depodaki .cop dizinine taşınır.', evet: 'Sil' });
      if (!evet) return;
      try {
        await api.ogeSil(k.id, 'dosya', oge.ad);
        await ctx.yenile();
        ciz();
      } catch (h) {
        hataBildir(h);
      }
    }

    ctx.ustSag.append(...[
      yerelMi() && el('button', { class: 'dugme', type: 'button', on: { click: () => api.klasoruAc(k.id, 'dosya').catch(hataBildir) } }, ikon('depo'), 'Depoda göster'),
      el('button', { class: 'dugme dugme-birincil', type: 'button', on: { click: () => dosyaSec('', yukle) } }, ikon('yukle'), 'Yükle')].filter(Boolean)); // append(false) ekrana "false" yazardı
    govde.append(bos, liste);
    const kaldir = birakmaAlani(govde, yukle);
    ciz();
    return {
      odak: () => liste.querySelector('.dosya-ac')?.focus({ preventScroll: true }),
      yenile: () => ciz(),
      yik: kaldir,
    };
  },
};
