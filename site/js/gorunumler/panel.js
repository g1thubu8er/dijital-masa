// Panel görünümü: klasörün üstünde, ekranın ortasında açılan pencere. Çevresindeki örtü klasörü loşlaştırır.
// Altındaki klasör görünümü (alt) sahnede kalır; açılış ve kapanış hareketi gecis.js'te (pencereAc / pencereKapat).

import { api } from '../api.js';
import { hedefiGoster } from '../arama.js';
import { el, ikon, ikonDugme } from '../ortak.js';
import { PANELLER } from '../paneller/index.js';
import { temaSinifi } from '../tema.js';

/** Pencereyi büyütüp küçülten düğme (yalnız yer isteyen işlerde: PDF okuma ve kalemle yazma). */
function buyutDugmesi(pencere) {
  const dugme = ikonDugme('buyut', 'Pencereyi büyüt', () => {
    pencere.classList.toggle('genis');
    esle();
  }, { class: 'ikon-dugme buyut-dugme' });
  function esle() {
    const genis = pencere.classList.contains('genis');
    const etiket = genis ? 'Pencereyi küçült' : 'Pencereyi büyüt';
    dugme.replaceChildren(ikon(genis ? 'kucult' : 'buyut'));
    dugme.setAttribute('aria-label', etiket);
    dugme.title = etiket;
  }
  esle();
  return dugme;
}

/** alt: pencerenin altında duran klasör görünümü (yönlendirici kurar ya da açık olanı verir). */
export async function panelGorunum(klasorId, panelAdi, ctx, alt) {
  const panel = PANELLER[panelAdi];
  const klasor = await api.detay(klasorId);

  alt.guncelle(klasor);

  // Panelin kendi düğmeleri aramadan ayrı durur: dar ekranda başlığın altında ikinci satıra iner (telefon-arayuz.css).
  const araclar = el('div', { class: `panel-araclar araclar-${panelAdi}` });
  const ustSag = el('div', { class: 'ust-sag' }, araclar);
  const govde = el('div', { class: `panel-govde panel-${panelAdi}` });
  const klasorAdEl = el('span', { class: 'mono soluk', text: klasor.ad });
  const pencere = el('div', { class: `panel-pencere pencere-${panelAdi} ${temaSinifi()}`, role: 'dialog', 'aria-label': panel.baslik },
    el('header', { class: 'ust' },
      el('div', { class: 'baslik-grup' },
        el('h1', { text: panel.baslik }),
        klasorAdEl),
      ustSag,
      el('button', {
        class: 'ikon-dugme pencere-kapat', type: 'button', 'aria-label': `${panel.baslik} penceresini kapat`, title: 'Kapat (Esc)',
        on: { click: () => ctx.geri() },
      }, ikon('kapat'))),
    govde);
  const ortu = el('div', { class: 'ortu', 'aria-hidden': 'true' });
  const kok = el('section', { class: 'gorunum panel-katman', 'aria-label': `${klasor.ad} · ${panel.baslik}` }, ortu, pencere);

  // Örtüye tıklamak kapatır. Basış da örtüde başlamalı (metin seçerken dışarı taşan sürükleme kapatmasın);
  // açık menüyü kapatan tıklama pencereyi de kapatmasın.
  let ortudeBasildi = false;
  ortu.addEventListener('pointerdown', () => { ortudeBasildi = !document.querySelector('.acilir-menu'); });
  ortu.addEventListener('click', () => {
    if (ortudeBasildi && !pencere.querySelector('.kaydediyor')) ctx.geri(); // süren ses kaydı yanlış tıkla kesilmesin
    ortudeBasildi = false;
  });
  // Pencerenin dışına bırakılan dosya: tarayıcı dosyayı açıp uygulamadan çıkmasın.
  for (const olay of ['dragover', 'drop']) kok.addEventListener(olay, (o) => o.preventDefault());

  const hemenKayit = ctx.hemenKayit; // yakala.js: yalnız bu açılışa özel
  ctx.hemenKayit = false;
  const kurulu = panel.kur(govde, klasor, {
    hemenKayit,
    ustSag: araclar,
    pencere,
    yaziKipi: (acik) => pencere.classList.toggle('yaziyor', acik), // yazı yüzeyi açıkken pencere genişler
    buyutDugmesi: () => buyutDugmesi(pencere),
    yenile: async () => Object.assign(klasor, await api.detay(klasorId)),
    git: ctx.git,
    hedefAyarla: (h) => { ctx.aramaHedefi = h; }, // baglanti.js: açılacak panelde öne çıkacak öge
  });
  ustSag.prepend(ikonDugme('ara', 'Ara (Ctrl+K)', () => ctx.ara()));
  if (panelAdi === 'pdf') ustSag.append(buyutDugmesi(pencere));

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
    alt.guncelle(klasor);
  }

  return {
    el: kok,
    pencere,
    ortu,
    alt,
    klasor,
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
