// Panel görünümü: tam sayfa, ana ekranın temasında. Kartın yakınlaşarak büyümüş hali.

import { api } from '../api.js';
import { el, ikon } from '../ortak.js';
import { PANELLER } from '../paneller/index.js';
import { temaSinifi } from '../tema.js';

export async function panelGorunum(klasorId, panelAdi, ctx) {
  const panel = PANELLER[panelAdi];
  const klasor = await api.detay(klasorId);

  const ustSag = el('div', { class: 'ust-sag' });
  const govde = el('div', { class: `panel-govde panel-${panelAdi}` });
  const kok = el('section', { class: `gorunum panel ${temaSinifi()}`, 'aria-label': `${klasor.ad} · ${panel.baslik}` },
    el('header', { class: 'ust' },
      el('button', {
        class: 'geri', type: 'button', 'aria-label': `${klasor.ad} klasörüne dön`, title: 'Geri (Esc)',
        on: { click: () => ctx.geri() },
      }, ikon('geri')),
      el('div', { class: 'baslik-grup' },
        el('h1', { text: panel.baslik }),
        el('span', { class: 'mono soluk', text: klasor.ad })),
      ustSag),
    govde);

  const kurulu = panel.kur(govde, klasor, {
    ustSag,
    yenile: async () => Object.assign(klasor, await api.detay(klasorId)),
    git: ctx.git,
  });

  return {
    el: kok,
    rota: { seviye: 2, klasor: klasorId, panel: panelAdi },
    kaynak: () => null,
    odak: () => kurulu.odak?.(),
    yik: () => kurulu.yik?.(),
  };
}
