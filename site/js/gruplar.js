// Ana ekran grupları: grup adı penceresi ve seçili klasörleri gruplama penceresi.
// Gruplar bilgisayarda (depo kök kaydında) durur.

import { el, kimlik, pencereKur } from './ortak.js';

const AD_AZAMI = 40;

/** Tek alanlı ad penceresi (yeni grup, yeniden adlandırma). kaydet(ad) hata atarsa pencere açık kalır. */
export function grupAdiPenceresi({ baslik, ad = '', dugme = 'Kaydet', kaydet }) {
  const ek = kimlik();
  const girdi = el('input', {
    class: 'girdi', id: `grup-ad-${ek}`, name: 'ad', value: ad, maxlength: AD_AZAMI, autocomplete: 'off', required: true,
  });
  const hata = el('div', { class: 'alan-hata', role: 'alert' });
  const form = el('form', { method: 'dialog', class: 'alan', style: { gap: 'var(--b5)' } },
    el('div', { class: 'alan' }, el('label', { for: girdi.id, text: 'Grup adı' }), girdi, hata),
    el('div', { class: 'pencere-eylemler' },
      el('button', { class: 'dugme', type: 'button', text: 'Vazgeç', on: { click: () => pencere.close() } }),
      el('button', { class: 'dugme dugme-birincil', type: 'submit', text: dugme })));
  const pencere = pencereKur(el('h2', { text: baslik }), form);
  form.addEventListener('submit', async (olay) => {
    olay.preventDefault();
    const deger = girdi.value.trim();
    if (!deger) {
      hata.textContent = 'Bir ad yaz.';
      girdi.focus();
      return;
    }
    try {
      await kaydet(deger);
      pencere.close();
    } catch (h) {
      hata.textContent = h.message;
    }
  });
  pencere.showModal();
  girdi.focus();
  girdi.select();
}

/**
 * Seçilen klasörleri gruplama penceresi: yeni grup (ad yazılır) ya da var olan bir gruba ekleme.
 * sec({ grup, yeniAd }): grup = var olan grubun kimliği ya da null; yeniAd doluysa önce o grup kurulur.
 */
export function gruplaPenceresi({ gruplar, sayi, sec }) {
  const ek = kimlik();
  const YENI = '__yeni__';
  const yeniGirdi = el('input', {
    class: 'girdi', id: `grup-yeni-${ek}`, maxlength: AD_AZAMI, autocomplete: 'off', placeholder: 'Yeni grubun adı',
    'aria-label': 'Yeni grubun adı',
  });
  const hata = el('div', { class: 'alan-hata', role: 'alert' });
  const mevcut = gruplar.map((g) => {
    const id = `grup-${ek}-${g.id}`;
    return el('div', { class: 'grup-secenek' },
      el('input', { type: 'radio', name: 'grup', id, value: g.id }),
      el('label', { for: id, text: `${g.ad} grubuna ekle` }));
  });
  const liste = el('div', { class: 'grup-secenekler', role: 'radiogroup', 'aria-label': 'Grup' },
    el('div', { class: 'grup-secenek grup-secenek-yeni' },
      el('input', { type: 'radio', name: 'grup', id: `grup-${ek}-yeni`, value: YENI, checked: true, 'aria-label': 'Yeni grup' }),
      yeniGirdi),
    ...mevcut);
  const form = el('form', { method: 'dialog', class: 'alan', style: { gap: 'var(--b5)' } },
    liste, hata,
    el('div', { class: 'pencere-eylemler' },
      el('button', { class: 'dugme', type: 'button', text: 'Vazgeç', on: { click: () => pencere.close() } }),
      el('button', { class: 'dugme dugme-birincil', type: 'submit', text: 'Grupla' })));
  const pencere = pencereKur(el('h2', { text: `${sayi} klasör gruplansın` }), form);

  // yeni grup adına yazmaya başlamak o seçeneği seçer
  yeniGirdi.addEventListener('input', () => {
    form.querySelector(`input[value="${YENI}"]`).checked = true;
  });
  form.addEventListener('submit', async (olay) => {
    olay.preventDefault();
    const deger = new FormData(form).get('grup');
    const yeniAd = deger === YENI ? yeniGirdi.value.trim() : null;
    if (deger === YENI && !yeniAd) {
      hata.textContent = 'Grubun adını yaz.';
      yeniGirdi.focus();
      return;
    }
    try {
      await sec({ grup: deger === YENI ? null : deger, yeniAd });
      pencere.close();
    } catch (h) {
      hata.textContent = h.message;
    }
  });
  pencere.showModal();
  yeniGirdi.focus();
}
