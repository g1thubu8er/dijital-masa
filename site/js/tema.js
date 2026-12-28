// Tema: koyu (siyah zemin) ya da açık (beyaz zemin). Bütün seviyeler aynı temada kalır;
// yalnız ana ekranın sağ alt köşesindeki düğmeyle değişir. Tercih tarayıcıda saklanır.
//
// Temaya uyan her yüzey 'temali' sınıfı taşır; tema değişince sınıfları yerinde çevrilir.
// Odak ekranı ve görsel büyütmesi bilinçli olarak hep koyudur, bu sınıfı taşımaz.

import { azHareket } from './ortak.js';

const ANAHTAR = 'tezgah:tema';
const RENK = { koyu: '#000', acik: '#fff' };
const SINIF = { koyu: 'zemin-siyah', acik: 'zemin-beyaz' };

export const temaAl = () => (localStorage.getItem(ANAHTAR) === 'acik' ? 'acik' : 'koyu');
export const zeminRengi = () => RENK[temaAl()];
/** Görünüm kökleri için: "temali zemin-siyah" gibi. */
export const temaSinifi = () => `temali ${SINIF[temaAl()]}`;

function uygula(tema) {
  localStorage.setItem(ANAHTAR, tema);
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', RENK[tema]);
  document.querySelectorAll('.temali').forEach((el) => {
    el.classList.remove(SINIF.koyu, SINIF.acik);
    el.classList.add(SINIF[tema]);
  });
}

/**
 * Temayı çevirir. Yeni zemin rengi düğmenin yuvarlak köşelerinden doğup ekranı kaplar,
 * arada gri bir bant geçer (gezinme geçişleriyle aynı perde); sonra perde söner.
 */
export async function temaDegistir(kaynak) {
  const yeni = temaAl() === 'koyu' ? 'acik' : 'koyu';
  if (azHareket() || !kaynak) {
    uygula(yeni);
    return yeni;
  }
  const r = kaynak.getBoundingClientRect();
  const yaricap = parseFloat(getComputedStyle(kaynak).borderTopLeftRadius) || 0;
  const perde = document.createElement('div');
  perde.className = 'perde';
  perde.style.setProperty('--perde-x', `${r.left + r.width / 2}px`);
  perde.style.setProperty('--perde-y', `${r.top + r.height / 2}px`);
  perde.style.setProperty('--ic', RENK[yeni]);
  perde.style.setProperty('--dis', 'transparent');
  document.body.append(perde);
  const sag = Math.max(0, innerWidth - r.right);
  const alt = Math.max(0, innerHeight - r.bottom);
  await perde.animate([
    { clipPath: `inset(${r.top}px ${sag}px ${alt}px ${r.left}px round ${yaricap}px)`, '--c': '0%' },
    { clipPath: 'inset(0px 0px 0px 0px round 0px)', '--c': '150%' },
  ], { duration: 760, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' }).finished;
  uygula(yeni);
  await perde.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 420, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards',
  }).finished;
  perde.remove();
  return yeni;
}

document.documentElement.dataset.tema = temaAl();
