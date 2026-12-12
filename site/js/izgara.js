// Kare ızgara yerleşimi ve FLIP canlandırması.

import { kisaHareket } from './ortak.js';

/**
 * n kareyi W×H alana en büyük kenarla sığdıran sütun sayısını bulur.
 * Klasör sayısı arttıkça kareler küçülür ve yüzeyin tamamına yayılır;
 * en küçük kenarın altına inilirse ızgara dikey kaydırmaya geçer.
 */
export function yerlestir(n, W, H, { bosluk = 16, enKucuk = 148, enBuyuk = 420 } = {}) {
  const sayi = Math.max(1, n);
  let en = { kenar: 0, sutun: 1 };
  for (let sutun = 1; sutun <= sayi; sutun += 1) {
    const satir = Math.ceil(sayi / sutun);
    const kenar = Math.min((W - (sutun - 1) * bosluk) / sutun, (H - (satir - 1) * bosluk) / satir);
    if (kenar > en.kenar + 0.5) en = { kenar, sutun };
  }
  const tavan = Math.min(enBuyuk, H * 0.62);
  let { kenar, sutun } = en;
  kenar = Math.min(kenar, tavan);
  let kaydirma = false;
  if (kenar < enKucuk) {
    sutun = Math.max(1, Math.floor((W + bosluk) / (enKucuk + bosluk)));
    kenar = (W - (sutun - 1) * bosluk) / sutun;
    kaydirma = true;
  }
  return { kenar: Math.floor(kenar), sutun, satir: Math.ceil(sayi / sutun), kaydirma };
}

/**
 * Gruplu yerleşim: her grup kendi satırından başlar, bütün gruplar aynı kenar ve sütunla hizalanır.
 * sayilar: grup başına kare sayısı; baslik: bir grubun başlık + iç boşluk yüksekliği; araBosluk: gruplar arası.
 */
export function yerlestirGruplu(sayilar, W, H, {
  bosluk = 16, baslik = 56, araBosluk = 32, enKucuk = 148, enBuyuk = 300,
} = {}) {
  const gruplar = sayilar.map((n) => Math.max(0, n));
  const dolu = gruplar.filter((n) => n > 0);
  const enCok = Math.max(1, ...dolu);
  const sabit = gruplar.length * baslik + Math.max(0, gruplar.length - 1) * araBosluk;
  let en = { kenar: 0, sutun: 1 };
  for (let sutun = 1; sutun <= enCok; sutun += 1) {
    const satir = Math.max(1, dolu.reduce((t, n) => t + Math.ceil(n / sutun), 0));
    const icBosluk = dolu.reduce((t, n) => t + (Math.ceil(n / sutun) - 1) * bosluk, 0);
    const kenar = Math.min((W - (sutun - 1) * bosluk) / sutun, (H - sabit - icBosluk) / satir);
    if (kenar > en.kenar + 0.5) en = { kenar, sutun };
  }
  let { kenar, sutun } = en;
  kenar = Math.min(kenar, enBuyuk);
  let kaydirma = false;
  if (kenar < enKucuk) {
    // hepsi sığmıyor, sayfa kayacak: kareler genişliği doldurmak için şişmesin, rahat bir boyda
    // kalsın (ekran yüksekliğinin üçte biri kadar; dar ekranda en az iki sütun)
    const hedef = Math.max(enKucuk, Math.min(220, H * 0.34, (W - bosluk) / 2));
    sutun = Math.max(1, Math.min(enCok, Math.floor((W + bosluk) / (hedef + bosluk))));
    kenar = Math.min(enBuyuk, hedef * 1.2, (W - (sutun - 1) * bosluk) / sutun);
    kaydirma = true;
  }
  return { kenar: Math.floor(kenar), sutun, kaydirma };
}

/** FLIP: değişiklikten önceki konumları ölçer, değişiklik sonrası farkı canlandırır. */
export function flip(ogeler, degistir, sure = kisaHareket() ? 320 : 420) {
  const once = new Map(ogeler().map((o) => [o.dataset.id, o.getBoundingClientRect()]));
  degistir();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const oge of ogeler()) {
    const eski = once.get(oge.dataset.id);
    if (!eski) {
      oge.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }],
        { duration: sure, easing: 'cubic-bezier(.2,.7,.2,1)' });
      continue;
    }
    const yeni = oge.getBoundingClientRect();
    const dx = eski.left - yeni.left;
    const dy = eski.top - yeni.top;
    const s = eski.width / (yeni.width || 1);
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(s - 1) < 0.005) continue;
    oge.animate(
      [{ transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${s})` },
        { transformOrigin: '0 0', transform: 'none' }],
      { duration: sure, easing: 'cubic-bezier(.2,.7,.2,1)' },
    );
  }
}
