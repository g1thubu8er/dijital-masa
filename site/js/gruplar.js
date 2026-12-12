// Ana ekran grupları: grup adı penceresi, "gruba taşı" penceresi ve katlanma durumu.
// Gruplar bilgisayarda (depo kök kaydında) durur; hangi grubun katlı olduğu cihaza özgüdür.

import { el, kimlik, pencereKur } from './ortak.js';

const KATLI_ANAHTAR = 'dm:katli-gruplar';
const AD_AZAMI = 40;

/** Bu cihazda katlanmış grupların kimlikleri. */
export function katliGruplar() {
  try {
    const liste = JSON.parse(localStorage.getItem(KATLI_ANAHTAR) || '[]');
    return new Set(Array.isArray(liste) ? liste.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function katlamaKaydet(katli) {
  localStorage.setItem(KATLI_ANAHTAR, JSON.stringify([...katli]));
}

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
 * Klasörü bir gruba taşıma penceresi: var olan gruplar, "Grupsuz" ve yeni grup adı.
 * sec({ grup, yeniAd }) çağrılır: grup = kimlik ya da null; yeniAd doluysa önce o grup kurulur.
 */
export function gruplaPenceresi({ klasor, gruplar, sec }) {
  const ek = kimlik();
  const YENI = '__yeni__';
  const secenek = (deger, etiket) => {
    const id = `grup-${ek}-${deger}`;
    return el('div', { class: 'grup-secenek' },
      el('input', { type: 'radio', name: 'grup', id, value: deger, checked: (klasor.grup || '') === deger }),
      el('label', { for: id, text: etiket }));
  };
  const yeniGirdi = el('input', {
    class: 'girdi', id: `grup-yeni-${ek}`, maxlength: AD_AZAMI, autocomplete: 'off', placeholder: 'Yeni grup adı',
    'aria-label': 'Yeni grup adı',
  });
  const hata = el('div', { class: 'alan-hata', role: 'alert' });
  const liste = el('div', { class: 'grup-secenekler', role: 'radiogroup', 'aria-label': 'Grup' },
    gruplar.map((g) => secenek(g.id, g.ad)),
    secenek('', 'Grupsuz'),
    el('div', { class: 'grup-secenek grup-secenek-yeni' },
      el('input', { type: 'radio', name: 'grup', id: `grup-${ek}-yeni`, value: YENI, 'aria-label': 'Yeni grup' }),
      yeniGirdi));
  const form = el('form', { method: 'dialog', class: 'alan', style: { gap: 'var(--b5)' } },
    liste, hata,
    el('div', { class: 'pencere-eylemler' },
      el('button', { class: 'dugme', type: 'button', text: 'Vazgeç', on: { click: () => pencere.close() } }),
      el('button', { class: 'dugme dugme-birincil', type: 'submit', text: 'Taşı' })));
  const pencere = pencereKur(el('h2', { text: `“${klasor.ad}” hangi grupta olsun?` }), form);

  // yeni grup adına yazmaya başlamak o seçeneği seçer
  yeniGirdi.addEventListener('input', () => {
    form.querySelector(`input[value="${YENI}"]`).checked = true;
  });
  form.addEventListener('submit', async (olay) => {
    olay.preventDefault();
    const deger = new FormData(form).get('grup');
    const yeniAd = deger === YENI ? yeniGirdi.value.trim() : null;
    if (deger === YENI && !yeniAd) {
      hata.textContent = 'Yeni grubun adını yaz.';
      yeniGirdi.focus();
      return;
    }
    if (deger !== YENI && (deger || null) === (klasor.grup || null)) {
      pencere.close();
      return;
    }
    try {
      await sec({ grup: deger === YENI ? null : deger || null, yeniAd });
      pencere.close();
    } catch (h) {
      hata.textContent = h.message;
    }
  });
  pencere.showModal();
  (form.querySelector('input[name="grup"]:checked') || yeniGirdi).focus();
}
