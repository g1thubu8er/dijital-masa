// Konuya bağlantı: bir konuya klasördeki PDF (sayfasıyla), not, görsel, ses kaydı ya da dosya bağlanır.
// Konuyu tekrar ederken kaynağı aramak dikkati dağıtır; bağlantı tek tıkla doğru yeri açar.

import { el, govde as adGovde, ikon, pencereKur } from './ortak.js';

/** Bağ türleri: depo kategorisi, görünen ad ve açılacak panel. Sunucudaki sıra (depo.KATEGORILER) + not. */
const TURLER = [
  { t: 'pdf', ad: 'PDF', panel: 'pdf' },
  { t: 'not', ad: 'Not', panel: 'notlar' },
  { t: 'gorsel', ad: 'Görsel', panel: 'gorsel' },
  { t: 'ses', ad: 'Ses', panel: 'ses' },
  { t: 'dosya', ad: 'Dosya', panel: 'dosya' },
];
const TUR = Object.fromEntries(TURLER.map((x) => [x.t, x]));
export const AZAMI_BAG = 20; // sunucudaki depo.AZAMI_BAG ile aynı
const NOT_OZETI = 48;

/** Notun ilk dolu satırı (listede etiket olarak). */
function notBasligi(not) {
  const satir = not.metin.split('\n').map((s) => s.trim()).find(Boolean) || (not.cizim ? 'El yazısı' : '(boş not)');
  return satir.length > NOT_OZETI ? `${satir.slice(0, NOT_OZETI - 1)}…` : satir;
}

/** Bağın klasördeki karşılığı: { rozet, etiket, mevcut }. Silinmiş/adı değişmiş öge mevcut:false gelir. */
export function baglantiCoz(k, bag) {
  const tur = TUR[bag.t];
  if (bag.t === 'not') {
    const not = k.notlar.find((n) => n.id === bag.i);
    return { rozet: tur.ad, etiket: not ? notBasligi(not) : 'silinmiş not', mevcut: !!not };
  }
  const mevcut = (k.ogeler[bag.t] || []).some((o) => o.ad === bag.ad);
  return { rozet: bag.sayfa ? `${tur.ad} s.${bag.sayfa}` : tur.ad, etiket: adGovde(bag.ad), mevcut };
}

/** Bağı açar: ilgili panel, arama sonucuyla aynı yoldan (öge öne çıkar, PDF sayfasında açılır). */
export function baglantiyiAc(k, bag, ctx) {
  const panel = TUR[bag.t].panel;
  ctx.hedefAyarla({ klasor: k.id, panel, i: bag.t === 'not' ? bag.i : undefined, ad: bag.ad, sayfa: bag.sayfa });
  ctx.git({ seviye: 2, klasor: k.id, panel });
}

const ayniBag = (a, b) => a.t === b.t && a.ad === b.ad && a.i === b.i && (a.sayfa || 0) === (b.sayfa || 0);

/**
 * Bir konunun bağlantı penceresi. degisti(): konu.baglar değişti (çağıran kaydeder ve satırı yeniler).
 */
export function baglantiPenceresi({ klasor: k, konu, ctx, degisti }) {
  konu.baglar ||= [];
  const liste = el('ul', { class: 'baglanti-liste', 'aria-label': 'Bağlı ögeler' });
  const turSec = el('select', { class: 'girdi', 'aria-label': 'Tür' });
  const ogeSec = el('select', { class: 'girdi', 'aria-label': 'Bağlanacak öge' });
  const sayfa = el('input', { class: 'girdi baglanti-sayfa', type: 'number', min: 1, max: 100000, placeholder: 'Sayfa', 'aria-label': 'PDF sayfası (isteğe bağlı)' });
  const baglaDugme = el('button', { class: 'dugme dugme-birincil', type: 'button', text: 'Bağla' });
  const ipucu = el('p', { class: 'soluk baglanti-ipucu' });

  const secenekler = (t) => (t === 'not'
    ? k.notlar.filter((n) => n.metin.trim() || n.cizim).map((n) => ({ deger: n.id, etiket: notBasligi(n) }))
    : (k.ogeler[t] || []).map((o) => ({ deger: o.ad, etiket: o.ad })));

  function turleriDoldur() {
    turSec.replaceChildren(...TURLER.map(({ t, ad }) => {
      const say = secenekler(t).length;
      return el('option', { value: t, text: say ? `${ad} (${say})` : `${ad} (yok)`, disabled: !say });
    }));
    turSec.value = TURLER.find(({ t }) => secenekler(t).length)?.t || 'pdf';
    ogeleriDoldur();
  }

  function ogeleriDoldur() {
    const t = turSec.value;
    const ogeler = secenekler(t);
    ogeSec.replaceChildren(...ogeler.map((o) => el('option', { value: o.deger, text: o.etiket })));
    sayfa.hidden = t !== 'pdf';
    sayfa.value = '';
    const dolu = konu.baglar.length >= AZAMI_BAG;
    baglaDugme.disabled = !ogeler.length || dolu;
    ogeSec.disabled = !ogeler.length;
    ipucu.textContent = dolu ? `Bir konuya en çok ${AZAMI_BAG} bağlantı eklenebilir.`
      : TURLER.every(({ t: x }) => !secenekler(x).length) ? 'Bağlamak için önce klasöre PDF, not, görsel ya da ses ekle.' : '';
  }

  function ciz() {
    liste.replaceChildren(...konu.baglar.map((bag) => {
      const c = baglantiCoz(k, bag);
      return el('li', { class: `baglanti-satir${c.mevcut ? '' : ' kayip'}` },
        el('button', {
          class: 'baglanti-ac', type: 'button', disabled: !c.mevcut,
          title: c.mevcut ? 'Aç' : 'Bu öge silinmiş ya da adı değişmiş',
          on: { click: () => { pencere.close(); baglantiyiAc(k, bag, ctx); } },
        }, el('span', { class: 'baglanti-rozet mono', text: c.rozet }), el('span', { class: 'baglanti-etiket', text: c.etiket })),
        el('button', {
          class: 'ikon-dugme', type: 'button', 'aria-label': `${c.etiket} bağlantısını kaldır`, title: 'Bağı kaldır',
          on: { click: () => { konu.baglar = konu.baglar.filter((x) => x !== bag); ciz(); turleriDoldur(); degisti(); } },
        }, ikon('kapat')));
    }));
    liste.hidden = !konu.baglar.length;
  }

  baglaDugme.addEventListener('click', () => {
    const t = turSec.value;
    const bag = t === 'not' ? { t, i: ogeSec.value } : { t, ad: ogeSec.value };
    const s = Number.parseInt(sayfa.value, 10);
    if (t === 'pdf' && s >= 1) bag.sayfa = s;
    if (!ogeSec.value || konu.baglar.length >= AZAMI_BAG || konu.baglar.some((x) => ayniBag(x, bag))) return;
    konu.baglar.push(bag);
    ciz();
    turleriDoldur();
    degisti();
  });
  turSec.addEventListener('change', ogeleriDoldur);

  const kapatDugme = el('button', { class: 'dugme', type: 'button', text: 'Kapat' });
  const pencere = pencereKur(
    el('h2', { text: 'Bağlantılar' }),
    el('p', { class: 'soluk baglanti-konu', text: konu.ad, lang: 'tr' }),
    liste,
    el('div', { class: 'baglanti-form' }, turSec, ogeSec, sayfa, baglaDugme),
    ipucu,
    el('div', { class: 'pencere-eylemler' }, kapatDugme));
  pencere.classList.add('baglanti');
  pencere.setAttribute('aria-label', `${konu.ad} bağlantıları`);
  kapatDugme.addEventListener('click', () => pencere.close());
  ciz();
  turleriDoldur();
  pencere.showModal();
  (konu.baglar.length ? liste.querySelector('button:not(:disabled)') : ogeSec.disabled ? kapatDugme : ogeSec)?.focus();
}
