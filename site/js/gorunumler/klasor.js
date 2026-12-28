// Klasör görünümü: beyaz tezgâh, altı panel kartı. Karta tıklanınca panel ortada, tezgâhın üstünde pencerede açılır.
// Tezgâhın herhangi bir yerine bırakılan dosyalar türüne göre doğru bölüme yüklenir.

import { api } from '../api.js';
import { klasorYazdir, markdownIndir } from '../disari.js';
import { yerelMi } from '../uzak.js';
import { el, hataBildir, ikon, ikonDugme, menuAc, turAdi, bildir } from '../ortak.js';
import { PANELLER, PANEL_SIRASI } from '../paneller/index.js';
import { ilerleme, sinavYazisi } from '../tekrar.js';
import { temaSinifi } from '../tema.js';
import { birakmaAlani, dosyalariYukle } from '../yukleyici.js';
import { yakalamaCubugu } from '../yakala.js';

export async function klasorGorunum(klasorId, ctx) {
  let klasor = await api.detay(klasorId);

  const sayac = el('span', { class: 'mono soluk' });
  const turYazi = el('span', { class: 'mono soluk' });
  const baslik = el('h1');
  const izgara = el('div', { class: 'tezgah' });

  const disariDugme = ikonDugme('disari', 'Dışa aktar (Markdown / PDF yazdır)', () => menuAc(disariDugme, [
    { ad: 'Markdown olarak indir (.md)', fn: () => { markdownIndir(klasor); bildir('Markdown indirildi'); } },
    { ad: 'Yazdır / PDF kaydet', fn: () => klasorYazdir(klasor) },
  ]));
  const kok = el('section', { class: `gorunum klasor ${temaSinifi()}`, 'aria-label': klasor.ad },
    el('header', { class: 'ust' },
      el('button', {
        class: 'geri', type: 'button', 'aria-label': 'Klasörlere dön', title: 'Geri (Esc)',
        on: { click: () => ctx.geri() },
      }, ikon('geri')),
      el('div', { class: 'baslik-grup' }, baslik, turYazi),
      el('div', { class: 'ust-sag' }, sayac,
        ikonDugme('ara', 'Ara (Ctrl+K)', () => ctx.ara()),
        disariDugme,
        yerelMi() && ikonDugme('depo', 'Klasörü dosya yöneticisinde aç', () => api.klasoruAc(klasorId).catch(hataBildir)))),
    izgara,
    yakalamaCubugu(klasorId, {
      ses: () => { ctx.hemenKayit = true; ctx.git({ seviye: 2, klasor: klasorId, panel: 'ses' }); },
      yuklendi: async () => {
        try {
          klasor = await api.detay(klasorId);
          ciz();
        } catch (h) {
          hataBildir(h);
        }
      },
    }),
    el('div', { class: 'birakma-ipucu', 'aria-hidden': 'true' }, el('span', { text: 'Bırak: türüne göre yerleşir' })));

  function ciz() {
    baslik.textContent = klasor.ad;
    turYazi.textContent = [turAdi(klasor.tur), sinavYazisi(klasor.sinav, true, klasor.tur)].filter(Boolean).join(' · ');
    sayac.textContent = klasor.konu_toplam
      ? `${klasor.konu_biten}/${klasor.konu_toplam} konu · %${Math.round(ilerleme(klasor.konular) * 100)}`
      : '';
    izgara.replaceChildren(...PANEL_SIRASI.map((ad) => {
      const panel = PANELLER[ad];
      return el('button', {
        class: `kart kart-${ad}`, type: 'button', dataset: { panel: ad },
        'aria-label': `${panel.baslik} (${panel.sayac(klasor) || 'boş'})`,
        on: { click: () => ctx.git({ seviye: 2, klasor: klasorId, panel: ad }) },
      },
      el('span', { class: 'kart-ust' },
        el('span', { class: 'kart-baslik', text: panel.baslik }),
        el('span', { class: 'kart-sayac mono', text: panel.sayac(klasor) })),
      el('span', { class: 'kart-govde' }, panel.onizleme(klasor)));
    }));
  }

  const birakmaKaldir = birakmaAlani(kok, async (dosyalar) => {
    const sonuc = await dosyalariYukle(klasorId, dosyalar);
    if (!sonuc.length) return;
    bildir(sonuc.length === 1 ? `${sonuc[0].oge.ad} eklendi` : `${sonuc.length} dosya eklendi`);
    try {
      klasor = await api.detay(klasorId);
      ciz();
    } catch (h) {
      hataBildir(h);
    }
  });

  ciz();

  async function yenile() {
    try {
      klasor = await api.detay(klasorId);
    } catch {
      ctx.geri();
      return;
    }
    kok.setAttribute('aria-label', klasor.ad);
    document.title = `${klasor.ad} · Dijital Masa`;
    ciz();
  }

  return {
    el: kok,
    rota: { seviye: 1, klasor: klasorId },
    kaynak: (rota) => izgara.querySelector(`.kart[data-panel="${rota.panel}"]`),
    odak: () => {
      const son = ctx.sonPanel && izgara.querySelector(`.kart[data-panel="${ctx.sonPanel}"]`);
      (son || izgara.querySelector('.kart'))?.focus({ preventScroll: true });
    },
    yenile,
    /** Üstündeki panel penceresi klasörü tazeledi ya da değiştirdi: yeniden okumadan kartlara yansıt. */
    guncelle: (taze) => { klasor = taze; ciz(); },
    yik: () => birakmaKaldir(),
  };
}
