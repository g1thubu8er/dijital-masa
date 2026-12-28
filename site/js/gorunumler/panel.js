// Panel görünümü: tam sayfa, ana ekranın temasında. Kartın yakınlaşarak büyümüş hali.

import { api } from '../api.js';
import { hedefiGoster } from '../arama.js';
import { el, ikon, ikonDugme } from '../ortak.js';
import { PANELLER } from '../paneller/index.js';
import { temaSinifi } from '../tema.js';

export async function panelGorunum(klasorId, panelAdi, ctx) {
  const panel = PANELLER[panelAdi];
  const klasor = await api.detay(klasorId);

  // Panelin kendi düğmeleri aramadan ayrı durur: dar ekranda başlığın altında ikinci satıra iner (telefon-arayuz.css).
  const araclar = el('div', { class: `panel-araclar araclar-${panelAdi}` });
  const ustSag = el('div', { class: 'ust-sag' }, araclar);
  const govde = el('div', { class: `panel-govde panel-${panelAdi}` });
  const klasorAdEl = el('span', { class: 'mono soluk', text: klasor.ad });
  const kok = el('section', { class: `gorunum panel ${temaSinifi()}`, 'aria-label': `${klasor.ad} · ${panel.baslik}` },
    el('header', { class: 'ust' },
      el('button', {
        class: 'geri', type: 'button', 'aria-label': `${klasor.ad} klasörüne dön`, title: 'Geri (Esc)',
        on: { click: () => ctx.geri() },
      }, ikon('geri')),
      el('div', { class: 'baslik-grup' },
        el('h1', { text: panel.baslik }),
        klasorAdEl),
      ustSag),
    govde);

  const hemenKayit = ctx.hemenKayit; // yakala.js: yalnız bu açılışa özel
  ctx.hemenKayit = false;
  const kurulu = panel.kur(govde, klasor, {
    hemenKayit,
    ustSag: araclar,
    yenile: async () => Object.assign(klasor, await api.detay(klasorId)),
    git: ctx.git,
    hedefAyarla: (h) => { ctx.aramaHedefi = h; }, // baglanti.js: açılacak panelde öne çıkacak öge
  });
  ustSag.prepend(ikonDugme('ara', 'Ara (Ctrl+K)', () => ctx.ara()));

  // Arama sonucundan gelindiyse ilgili öge öne çıkar: geçiş bitince (odak) ya da zaten bu panelde
  // aranıp seçildiyse (dm:arama-hedef) hemen.
  const hedefeGit = () => {
    const h = ctx.aramaHedefi;
    if (!h || h.klasor !== klasorId || h.panel !== panelAdi) return;
    ctx.aramaHedefi = null;
    hedefiGoster(govde, h);
    kurulu.hedef?.(h); // panelin kendi ayrıntısı (ör. PDF: dosyayı ve sayfayı aç)
  };
  window.addEventListener('dm:arama-hedef', hedefeGit);

  async function yenile() {
    try {
      Object.assign(klasor, await api.detay(klasorId));
    } catch {
      ctx.geri();
      return;
    }
    klasorAdEl.textContent = klasor.ad;
    kok.setAttribute('aria-label', `${klasor.ad} · ${panel.baslik}`);
    document.title = `${klasor.ad} · ${panel.baslik} · Dijital Masa`;
    kurulu.yenile?.();
  }

  return {
    el: kok,
    rota: { seviye: 2, klasor: klasorId, panel: panelAdi },
    kaynak: () => null,
    odak: () => {
      kurulu.odak?.();
      hedefeGit();
    },
    hedefeGit,
    yenile,
    yik: () => {
      window.removeEventListener('dm:arama-hedef', hedefeGit);
      kurulu.yik?.();
    },
  };
}
