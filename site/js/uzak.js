// Uzak kip: uygulama telefondan (GitHub Pages ya da tünel adresi) açıldığında bilgisayardaki
// sunucuya eşleştirme anahtarıyla bağlanır. Bilgisayarda (yerel kip) bunların hiçbiri devrede değildir.

import { SUNUCU } from './uzak-ayar.js';

const ANAHTAR = 'dm:anahtar';

/** Uygulama bilgisayarın dışından mı açıldı? */
export const uzakMi = () => Boolean(SUNUCU);
export const yerelMi = () => !uzakMi();
export const androidUygulamaMi = () => Boolean(typeof window !== 'undefined' && window.AndroidMasa);

/** API adreslerinin önüne gelen kök: yerelde ve tünel adresinde boş, Pages'te tünel adresi. */
export const sunucuKoku = () => (SUNUCU && SUNUCU !== 'self' ? SUNUCU.replace(/\/+$/, '') : '');

function androidEsle(deger) {
  try {
    if (typeof window !== 'undefined' && window.AndroidMasa?.baglantiKaydet) {
      window.AndroidMasa.baglantiKaydet(sunucuKoku() || location.origin, deger || '');
    }
  } catch { /* tarayıcıda yok */ }
}

export function anahtar() {
  try {
    const a = localStorage.getItem(ANAHTAR);
    if (a) androidEsle(a);
    return a;
  } catch {
    return null;
  }
}

export function anahtarKaydet(deger) {
  localStorage.setItem(ANAHTAR, deger);
  androidEsle(deger);
}

export function anahtarSil() {
  localStorage.removeItem(ANAHTAR);
  androidEsle('');
}

/** fetch/XHR başlıkları; yalnız uzak kipte ve anahtar varsa. */
export function yetkiBasliklari() {
  const a = uzakMi() && anahtar();
  return a ? { Authorization: `Bearer ${a}` } : {};
}

/** <img>/<audio>/<a> için dosya adresi: başlık gönderemedikleri için anahtar sorguda. */
export function dosyaAdresi(yol) {
  if (!uzakMi()) return yol;
  const a = anahtar();
  return `${sunucuKoku()}${yol}${a ? `?anahtar=${encodeURIComponent(a)}` : ''}`;
}

/** Sunucu anahtarı reddetti: anahtarı unut ve bağlanma ekranını iste. */
export function eslesmeGerekti() {
  anahtarSil();
  window.dispatchEvent(new Event('dm:eslesme-gerek'));
}
