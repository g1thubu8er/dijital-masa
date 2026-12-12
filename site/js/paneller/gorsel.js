// Görsel panosu. Görseller panoda gri tonlarda durur, üzerine gelince renklenir.
// "Karşıma getir" en uzun süredir bakılmayan görseli öne çıkarır; tezgâhtaki kart da
// her girişte o görseli gösterir. Böylece pano, eski görselleri yeniden karşına getirir.

import { api } from '../api.js';
import { el, govde as adGovde, hataBildir, ikon, ikonDugme, onayla, yaziAlanindaMi } from '../ortak.js';
import { KABUL, birakmaAlani, dosyaSec, dosyalariYukle } from '../yukleyici.js';
import { dokunmatikMi, fotografCek } from '../yakala.js';

/** En uzun süredir görülmeyen (hiç görülmeyen önce) görsel. */
export function sirasiGelen(ogeler) {
  return [...ogeler].sort((a, b) => {
    const ga = a.meta?.gorulme || '';
    const gb = b.meta?.gorulme || '';
    return ga === gb ? (a.degisme < b.degisme ? -1 : 1) : ga < gb ? -1 : 1;
  })[0];
}

export default {
  ad: 'gorsel',
  baslik: 'Görseller',
  kat: 'gorsel',

  sayac(k) {
    return k.ogeler.gorsel.length ? String(k.ogeler.gorsel.length) : '';
  },

  onizleme(k) {
    const oge = sirasiGelen(k.ogeler.gorsel);
    if (!oge) return el('span', { class: 'kart-bos', text: 'Görselleri buraya bırak; pano onları zamanla yeniden karşına getirir.' });
    return el('span', { class: 'gorsel-onizleme' },
      el('img', { src: api.ogeUrl(k.id, 'gorsel', oge.ad), alt: '', loading: 'lazy', decoding: 'async' }));
  },

  kur(govde, k, ctx) {
    const pano = el('div', { class: 'gorsel-panosu' });
    const bos = el('div', { class: 'bos buyuk-birakma' },
      ikon('yukle'),
      el('strong', { text: 'Pano boş' }),
      el('span', { text: 'Görselleri bırak, Yükle’ye bas ya da panoya yapıştır (Ctrl+V).' }));
    let isik = null;

    function ciz() {
      bos.hidden = k.ogeler.gorsel.length > 0;
      pano.replaceChildren(...k.ogeler.gorsel.map((o, i) => el('figure', { class: 'gorsel', dataset: { ad: o.ad } },
        el('button', {
          type: 'button', 'aria-label': `${o.ad} görselini aç`,
          on: { click: () => isikKutusu(i) },
        }, el('img', { src: api.ogeUrl(k.id, 'gorsel', o.ad), alt: adGovde(o.ad), loading: 'lazy', decoding: 'async' })))));
    }

    async function goruldu(oge) {
      try {
        oge.meta = { ...oge.meta, ...(await api.goruldu(k.id, oge.ad)) };
      } catch { /* görülme kaydı kritik değil */ }
    }

    function isikKutusu(baslangic) {
      isik?.kapat();
      let sira = baslangic;
      const resim = el('img', { class: 'isik-resim', alt: '' });
      const ad = el('span', { class: 'mono' });
      const sayac = el('span', { class: 'mono soluk' });
      const onceki = document.activeElement;
      const kutu = el('div', { class: 'isik-kutusu zemin-siyah', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Görsel' },
        el('div', { class: 'isik-sahne', on: { click: (o) => { if (o.target === o.currentTarget) kapat(); } } }, resim),
        el('div', { class: 'isik-alt' },
          ikonDugme('sol', 'Önceki görsel', () => git(-1)),
          ikonDugme('sag', 'Sonraki görsel', () => git(1)),
          ad, sayac,
          el('span', { class: 'ust-sag' },
            ikonDugme('disari', 'Görüntüleyicide aç', () => api.ogeAc(k.id, 'gorsel', k.ogeler.gorsel[sira].ad).catch(hataBildir)),
            ikonDugme('sil', 'Görseli sil', () => sil(k.ogeler.gorsel[sira])),
            el('button', { class: 'dugme isik-kapat', type: 'button', title: 'Kapat (Esc)', on: { click: () => kapat() } }, 'Kapat'))));

      function goster() {
        const oge = k.ogeler.gorsel[sira];
        if (!oge) return kapat();
        resim.src = api.ogeUrl(k.id, 'gorsel', oge.ad);
        resim.alt = adGovde(oge.ad);
        ad.textContent = oge.ad;
        sayac.textContent = `${sira + 1}/${k.ogeler.gorsel.length}`;
        resim.animate([{ opacity: 0, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.7,.2,1)' });
        goruldu(oge);
      }
      function git(adim) {
        const n = k.ogeler.gorsel.length;
        sira = (sira + adim + n) % n;
        goster();
      }
      function tus(olay) {
        if (olay.key === 'Escape') { olay.stopPropagation(); olay.preventDefault(); kapat(); }
        if (olay.key === 'ArrowLeft') git(-1);
        if (olay.key === 'ArrowRight') git(1);
      }
      function kapat() {
        document.removeEventListener('keydown', tus, true);
        kutu.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 }).finished.then(() => kutu.remove());
        isik = null;
        onceki?.focus?.({ preventScroll: true });
      }
      document.addEventListener('keydown', tus, true);
      document.body.append(kutu);
      kutu.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
      kutu.querySelector('.isik-kapat').focus();
      goster();
      isik = { kapat, yenile: goster };
    }

    async function yukle(dosyalar) {
      const sonuc = await dosyalariYukle(k.id, dosyalar, 'gorsel');
      if (!sonuc.length) return;
      await ctx.yenile();
      ciz();
    }

    async function sil(oge) {
      const evet = await onayla({ baslik: 'Görsel silinsin mi?', metin: `${oge.ad} depodaki .cop dizinine taşınır.`, evet: 'Sil' });
      if (!evet) return;
      try {
        await api.ogeSil(k.id, 'gorsel', oge.ad);
        await ctx.yenile();
        ciz();
        if (isik) (k.ogeler.gorsel.length ? isik.yenile() : isik.kapat());
      } catch (h) {
        hataBildir(h);
      }
    }

    function yapistir(olay) {
      if (yaziAlanindaMi()) return;
      const dosyalar = [...(olay.clipboardData?.files || [])].filter((d) => d.type.startsWith('image/'));
      if (!dosyalar.length) return;
      olay.preventDefault();
      const damga = new Date().toISOString().slice(0, 19).replace('T', ' ').replace(/:/g, '.');
      yukle(dosyalar.map((d, i) => new File([d], `Yapıştırılan ${damga}${i ? ` ${i + 1}` : ''}.${d.type.split('/')[1] || 'png'}`, { type: d.type })));
    }

    const karsimaGetir = el('button', {
      class: 'dugme', type: 'button', title: 'En uzun süredir bakmadığın görseli aç',
      on: {
        click: () => {
          const oge = sirasiGelen(k.ogeler.gorsel);
          if (oge) isikKutusu(k.ogeler.gorsel.indexOf(oge));
        },
      },
    }, ikon('karistir'), 'Karşıma getir');
    const cekDugme = dokunmatikMi() && el('button', {
      class: 'dugme', type: 'button', title: 'Kamerayla fotoğraf çek',
      on: { click: async () => { if ((await fotografCek(k.id)).length) { await ctx.yenile(); ciz(); } } },
    }, ikon('kamera'), 'Çek');
    ctx.ustSag.append(karsimaGetir, cekDugme,
      el('button', { class: 'dugme dugme-birincil', type: 'button', on: { click: () => dosyaSec(KABUL.gorsel, yukle) } }, ikon('yukle'), 'Yükle'));
    govde.append(bos, pano);
    const kaldir = birakmaAlani(govde, yukle);
    document.addEventListener('paste', yapistir);
    ciz();
    return {
      odak: () => (pano.querySelector('button') || karsimaGetir).focus({ preventScroll: true }),
      yik: () => {
        kaldir();
        document.removeEventListener('paste', yapistir);
        isik?.kapat();
      },
    };
  },
};
