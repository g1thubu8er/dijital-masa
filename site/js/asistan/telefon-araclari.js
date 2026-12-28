// Telefon araçları: asistanın telefondaki eylemlerinin ekranı. Niyeti telefon-envanteri.js çözer.
// Arama ve mesaj hiçbir zaman kendiliğinden gitmez: pencerede kime ve ne gönderileceği görünür, düğmeye kullanıcı
// basar; son "ara"/"gönder" adımı da telefonun kendi uygulamasındadır.
// Kişiler yalnız bu telefonda (localStorage) durur; bilgisayara ya da röleye gönderilmez.

import { bildir, el, ikon, ikonDugme, pencereKur } from '../ortak.js';
import { TELEFON_UYGULAMALARI, numaraDuzelt, telefonAdresi } from './telefon-envanteri.js';

const KISI_ANAHTARI = 'tezgah:telefon-kisiler';
const KANAL_ADI = { ara: 'Ara', sms: 'SMS', whatsapp: 'WhatsApp' };
const EYLEM_ADI = { ara: 'Aramayı aç', sms: 'SMS’i aç', whatsapp: 'WhatsApp’ta aç' };

export function kisiler() {
  try {
    const liste = JSON.parse(localStorage.getItem(KISI_ANAHTARI) || '[]');
    return Array.isArray(liste) ? liste.filter((k) => typeof k?.ad === 'string' && typeof k?.no === 'string') : [];
  } catch {
    return [];
  }
}

function kisileriYaz(liste) {
  try {
    localStorage.setItem(KISI_ANAHTARI, JSON.stringify(liste));
  } catch {
    bildir('Kişi kaydedilemedi: telefonda yer kalmamış olabilir');
  }
}

function kisiKaydet(ad, no) {
  const temiz = numaraDuzelt(no);
  const isim = ad.trim().slice(0, 80);
  if (!isim || !temiz) return;
  const kalan = kisiler().filter((k) => k.ad.toLocaleLowerCase('tr-TR') !== isim.toLocaleLowerCase('tr-TR'));
  kisileriYaz([...kalan, { ad: isim, no: temiz }].sort((a, b) => a.ad.localeCompare(b.ad, 'tr')));
}

/** Telefonun kendi rehber seçicisi (Android Chrome); yoksa null. Yalnız seçilen kişi okunur. */
const rehberVar = () => Boolean(navigator.contacts?.select);
async function rehberdenSec() {
  try {
    const [k] = await navigator.contacts.select(['name', 'tel'], { multiple: false });
    return k?.tel?.length ? { ad: k.name?.[0] || '', no: k.tel[0] } : null;
  } catch {
    return null; // vazgeçildi ya da izin verilmedi
  }
}

/** Arama / mesaj penceresi. niyet: {kanal, kisi, no, metin}; eksikler burada tamamlanır. */
export function iletisimPenceresi({ kanal = 'ara', kisi = '', no = '', metin = '' } = {}) {
  let secili = kanal;
  const ad = el('input', { class: 'girdi', id: 'tel-ad', value: kisi, maxlength: 80, autocomplete: 'off', placeholder: 'Ad (kaydetmek için)' });
  const numara = el('input', { class: 'girdi mono', id: 'tel-no', type: 'tel', inputmode: 'tel', value: no, maxlength: 24, autocomplete: 'tel', placeholder: '05xx xxx xx xx' });
  const mesaj = el('textarea', { class: 'girdi tel-mesaj', id: 'tel-mesaj', rows: 3, maxlength: 1000, placeholder: 'Mesajın' });
  mesaj.value = metin;
  const mesajAlani = el('div', { class: 'alan' }, el('label', { for: 'tel-mesaj', text: 'Mesaj' }), mesaj);
  const durum = el('p', { class: 'mono soluk tel-durum', role: 'status' });
  const git = el('a', { class: 'dugme dugme-birincil', rel: 'noopener' });
  const kapat = el('button', { class: 'dugme', type: 'button', text: 'Vazgeç', on: { click: () => pencere.close() } });
  const secici = el('div', { class: 'secici tel-kanal', role: 'radiogroup', 'aria-label': 'Nasıl' },
    Object.entries(KANAL_ADI).flatMap(([deger, etiket]) => [
      el('input', { type: 'radio', name: 'tel-kanal', id: `tel-kanal-${deger}`, value: deger, checked: deger === secili, on: { change: () => { secili = deger; yenile(); } } }),
      el('label', { for: `tel-kanal-${deger}`, text: etiket }),
    ]));

  function yenile() {
    const adres = telefonAdresi({ kanal: secili, no: numara.value, metin: mesaj.value.trim() });
    mesajAlani.hidden = secili === 'ara';
    git.textContent = EYLEM_ADI[secili];
    git.classList.toggle('pasif', !adres);
    git.setAttribute('aria-disabled', String(!adres));
    if (adres) git.href = adres;
    else git.removeAttribute('href');
    if (secili === 'ara') git.removeAttribute('target');
    else git.target = '_blank';
    if (!numara.value.trim()) durum.textContent = ad.value ? `${ad.value} kayıtlı değil: numarasını yaz, bir dahakine hatırlarım.` : 'Numarayı yaz ya da kişi seç.';
    else if (!adres) durum.textContent = 'Numara eksik ya da geçersiz.';
    else durum.textContent = secili === 'ara' ? 'Telefon uygulaması numarayla açılır, aramayı sen başlatırsın.' : 'Mesaj yazılı açılır, göndermeyi sen yaparsın.';
  }

  const kayitli = kisiler();
  const liste = kayitli.length
    ? el('div', { class: 'tel-kisiler', role: 'group', 'aria-label': 'Kayıtlı kişiler' },
      kayitli.map((k) => el('button', { class: 'dugme', type: 'button', text: k.ad, on: { click: () => { ad.value = k.ad; numara.value = k.no; yenile(); } } })))
    : null;
  const rehber = rehberVar()
    ? el('button', {
      class: 'dugme', type: 'button',
      on: { click: async () => { const k = await rehberdenSec(); if (k) { ad.value = k.ad; numara.value = k.no; yenile(); } } },
    }, ikon('telefon'), 'Rehberden seç')
    : null;

  git.addEventListener('click', (olay) => {
    if (!git.hasAttribute('href')) {
      olay.preventDefault();
      numara.focus();
      return;
    }
    kisiKaydet(ad.value, numara.value);
    setTimeout(() => pencere.close(), 300); // bağlantı önce telefona devredilsin
  });
  for (const alan of [ad, numara, mesaj]) alan.addEventListener('input', yenile);

  const pencere = pencereKur(
    el('h2', { text: kisi || 'Ara ya da yaz' }),
    secici, liste, rehber,
    el('div', { class: 'tel-kim' },
      el('div', { class: 'alan' }, el('label', { for: 'tel-no', text: 'Numara' }), numara),
      el('div', { class: 'alan' }, el('label', { for: 'tel-ad', text: 'Kişi' }), ad)),
    mesajAlani, durum,
    el('div', { class: 'pencere-eylemler' }, kapat, git),
  );
  pencere.classList.add('tel-iletisim');
  yenile();
  pencere.showModal();
  (git.hasAttribute('href') ? git : kapat).focus({ preventScroll: true });
}

/** "YouTube'u aç": dokunuş gerektiği için (tarayıcı kendiliğinden uygulama açtırmaz) tek düğmeli pencere. */
function uygulamaPenceresi({ ad, adres }) {
  const git = el('a', { class: 'dugme dugme-birincil', href: adres, target: '_blank', rel: 'noopener', text: 'Aç', on: { click: () => setTimeout(() => pencere.close(), 300) } });
  const pencere = pencereKur(el('h2', { text: ad }),
    el('div', { class: 'pencere-eylemler' },
      el('button', { class: 'dugme', type: 'button', text: 'Vazgeç', on: { click: () => pencere.close() } }), git));
  pencere.showModal();
  git.focus({ preventScroll: true });
}

/** Asistanın çözdüğü telefon niyetini açar; sohbete yazılacak satırı döndürür. */
export function telefonYurut(niyet) {
  if (niyet.tur === 'tel_uygulama') {
    uygulamaPenceresi(niyet);
    return `Telefonda açılacak: ${niyet.ad}`;
  }
  iletisimPenceresi(niyet);
  return `${KANAL_ADI[niyet.kanal]} hazırlandı: ${niyet.kisi || niyet.no || 'kişi seçilecek'}`;
}

/** Telefonda yapılabileceklerin tamamı: iletişim, uygulamalar, kayıtlı kişiler. */
export function telefonAraclariAc() {
  const kisiListesi = el('ul', { class: 'tel-cihazlar' });
  const kisiBaslik = el('h3', { class: 'mono soluk tel-baslik', text: 'Kayıtlı kişiler' });
  function kisileriCiz() {
    const liste = kisiler();
    kisiBaslik.hidden = !liste.length;
    kisiListesi.replaceChildren(...liste.map((k) => el('li', { class: 'tel-cihaz' },
      el('button', { class: 'tel-kisi-ac', type: 'button', on: { click: () => { pencere.close(); iletisimPenceresi({ kisi: k.ad, no: k.no }); } } },
        el('span', { class: 'tel-cihaz-ad', text: k.ad }), el('span', { class: 'mono soluk', text: k.no })),
      ikonDugme('sil', `${k.ad} kişisini sil`, () => { kisileriYaz(kisiler().filter((x) => x.ad !== k.ad)); kisileriCiz(); }))));
  }
  const pencere = pencereKur(
    el('h2', { text: 'Telefon' }),
    el('div', { class: 'tel-eylemler' }, Object.entries(KANAL_ADI).map(([kanal, ad]) => el('button', {
      class: 'dugme', type: 'button', text: ad, on: { click: () => { pencere.close(); iletisimPenceresi({ kanal }); } },
    }))),
    el('div', { class: 'tel-uygulamalar' }, TELEFON_UYGULAMALARI.filter((u) => u.ad !== 'WhatsApp').map((u) => el('a', { class: 'dugme', href: u.adres, target: '_blank', rel: 'noopener', text: u.ad }))),
    el('div', {}, kisiBaslik, kisiListesi),
    el('p', { class: 'tel-durum mono soluk', text: 'Asistana da söyleyebilirsin: “Ahmet’i ara”, “WhatsApp’tan Ayşe’ye yaz: geliyorum”, “YouTube’u aç”.' }),
    el('div', { class: 'pencere-eylemler' }, el('button', { class: 'dugme', type: 'button', text: 'Kapat', on: { click: () => pencere.close() } })),
  );
  pencere.classList.add('tel-iletisim');
  kisileriCiz();
  pencere.showModal();
}
