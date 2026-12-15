// Telefonda ilk açılış: bilgisayarda gösterilen 6 haneli kodla eşleşme.
// Başarınca anahtar saklanır ve uygulama baştan yüklenir.

import { api } from '../api.js';
import { el } from '../ortak.js';
import { temaSinifi } from '../tema.js';
import { anahtarKaydet, androidUygulamaMi } from '../uzak.js';

function cihazAdi() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android telefon' : 'Android tablet';
  return 'Tarayıcı';
}

export function baglanGoster(sahne) {
  const kod = el('input', {
    class: 'girdi baglan-kod mono', id: 'baglan-kod', inputmode: 'numeric', autocomplete: 'one-time-code',
    maxlength: 7, placeholder: '000 000', 'aria-describedby': 'baglan-durum',
  });
  const durum = el('p', { class: 'baglan-durum', id: 'baglan-durum', role: 'status' });
  const dugme = el('button', { class: 'dugme dugme-birincil baglan-dugme', type: 'submit', text: 'Bağlan' });

  async function gonder(olay) {
    olay.preventDefault();
    const rakam = kod.value.replace(/\D/g, '');
    if (rakam.length !== 6) {
      durum.textContent = 'Kod 6 haneli olmalı.';
      kod.focus();
      return;
    }
    dugme.disabled = true;
    durum.textContent = 'Bağlanıyor…';
    try {
      const { anahtar } = await api.eslestir(rakam, cihazAdi());
      anahtarKaydet(anahtar);
      durum.textContent = 'Bağlandı.';
      location.reload();
    } catch (hata) {
      durum.textContent = hata.message;
      dugme.disabled = false;
      kod.select();
    }
  }

  // "482913" yazılırken "482 913" görünsün
  kod.addEventListener('input', () => {
    const rakam = kod.value.replace(/\D/g, '').slice(0, 6);
    kod.value = rakam.length > 3 ? `${rakam.slice(0, 3)} ${rakam.slice(3)}` : rakam;
  });

  const kok = el('section', { class: `gorunum baglan ${temaSinifi()}`, 'aria-label': 'Bilgisayarına bağlan' },
    el('header', { class: 'ust' }, el('div', { class: 'marka', text: 'Dijital Masa' })),
    el('form', { class: 'baglan-govde', on: { submit: gonder } },
      el('div', { class: 'baglan-kare', 'aria-hidden': 'true' }),
      el('h1', { text: 'Bilgisayarına bağlan' }),
      el('ol', { class: 'baglan-adimlar' },
        el('li', { text: 'Bilgisayarda Dijital Masa’yı aç.' }),
        el('li', { text: 'Sağ üstteki telefon düğmesine bas.' }),
        el('li', { text: 'Çıkan 6 haneli kodu buraya yaz.' })),
      el('label', { class: 'gizli-etiket', for: 'baglan-kod', text: 'Eşleştirme kodu' }),
      kod, dugme, durum,
      !androidUygulamaMi() && el('a', {
        class: 'dugme', href: 'indirme/dijital-masa.apk', download: 'dijital-masa.apk',
        text: 'Android Uygulamasını (APK) İndir',
      }),
      el('p', { class: 'mono soluk baglan-not', text: 'Verilerin bilgisayarında kalır; telefon onlara Cloudflare tüneliyle ulaşır.' })));

  sahne.replaceChildren(kok);
  document.title = 'Bağlan · Dijital Masa';
  kod.focus();
}
