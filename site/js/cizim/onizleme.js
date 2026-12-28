// Kalemle yazılmış notun küçük görünümü (not kartı) ve yazdırma için resmi. Çizimler sürümüyle (r) bellekte tutulur:
// pano her tazelendiğinde kart yeniden kurulur, resim titremeden aynı anda çizilir.

import { api } from '../api.js';
import { el, zeminSinifi } from '../ortak.js';
import { EN, cizgiCiz, icerikBoyu, kagitCiz, kalemiHazirla } from './murekkep.js';

const GENISLIK = 800; // tuvalin piksel eni; kart CSS ile küçültür
const EN_UZUN = 1.3; // kartta en çok bu oranda (boy/en) görünür, devamı düzenleyicide
const bellek = new Map(); // not kimliği -> { r, ... }

export const murekkepRengi = () => (zeminSinifi() === 'zemin-beyaz' ? '#000' : '#fff');
export const bellegeAl = (nid, cizim) => bellek.set(nid, cizim);

/** Notun çizimini getirir (sürümü aynıysa bellekten). */
export async function cizimGetir(kid, not) {
  const kayitli = bellek.get(not.id);
  if (kayitli && kayitli.r === not.cizim.r) return kayitli;
  const cizim = await api.cizim(kid, not.id);
  bellek.set(not.id, cizim);
  return cizim;
}

function boya(tuval, cizim, { renk, oran, genislik = GENISLIK, kat = 1 }) {
  tuval.width = genislik;
  tuval.height = Math.max(1, Math.round(genislik * oran));
  const ctx = tuval.getContext('2d');
  const olcek = genislik / EN;
  ctx.scale(olcek, olcek);
  kalemiHazirla(ctx, renk);
  kagitCiz(ctx, cizim.kagit, 0, EN * oran, 1 / olcek);
  for (const c of cizim.cizgiler) cizgiCiz(ctx, c, { kat });
}

/** Not kartındaki küçük görünüm; tıklanınca ac() çağrılır. Görünür olunca yüklenir. */
export function cizimOnizleme(kid, not, ac) {
  const tam = not.cizim.oran;
  const oran = Math.min(tam, EN_UZUN);
  const tuval = el('canvas', { 'aria-hidden': 'true' });
  const dugme = el('button', {
    class: `cizim-onizleme${tam > EN_UZUN ? ' devami-var' : ''}`, type: 'button',
    'aria-label': 'Kalem yazısını aç', title: 'Kalemle devam et', style: { '--oran': String(oran) }, on: { click: ac },
  }, tuval);
  const ciz = (cizim) => boya(tuval, cizim, { renk: murekkepRengi(), oran, kat: 1.7 }); // küçülünce ince çizgi kaybolmasın
  const kayitli = bellek.get(not.id);
  if (kayitli && kayitli.r === not.cizim.r) {
    ciz(kayitli);
    return dugme;
  }
  const gozcu = new IntersectionObserver((girdiler) => {
    if (!girdiler.some((g) => g.isIntersecting)) return;
    gozcu.disconnect();
    cizimGetir(kid, not).then(ciz).catch(() => dugme.classList.add('yuklenemedi'));
  });
  gozcu.observe(dugme);
  return dugme;
}

/** Yazdırma için beyaz kâğıtta siyah mürekkepli PNG (data: adresi). */
export async function cizimResmi(kid, not) {
  const cizim = await cizimGetir(kid, not);
  const tuval = document.createElement('canvas');
  // ponytail: tek tuval; çok uzun yazıda tarayıcı sınırına (~16000 px) sığsın diye çözünürlük düşer, gerekirse sayfalara bölünür
  const oran = Math.max(0.03, icerikBoyu(cizim.cizgiler) / EN);
  boya(tuval, cizim, { renk: '#000', oran, genislik: Math.min(1400, Math.floor(16000 / oran)) });
  return tuval.toDataURL('image/png');
}
