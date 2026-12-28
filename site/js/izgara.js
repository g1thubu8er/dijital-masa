// Kare ızgara yerleşimi ve FLIP canlandırması.

import { kisaHareket } from './ortak.js';

/**
 * n kareyi W×H alana en büyük kenarla sığdıran sütun sayısını bulur.
 * Klasör sayısı arttıkça kareler küçülür ve yüzeyin tamamına yayılır;
 * en küçük kenarın altına inilirse ızgara dikey kaydırmaya geçer.
 */
export function yerlestir(n, W, H, { bosluk = 16, enKucuk = 148, enBuyuk = 420 } = {}) {
  const sayi = Math.max(1, n);
  // Telefon: her zaman iki sütun; az kare varken de küçülüp ortada tek sıra olmaz, sığmayınca kayar.
  if (W < 560 && sayi > 1 && H > W / 2) {
    const kenar = Math.floor((W - bosluk) / 2);
    const satir = Math.ceil(sayi / 2);
    return { kenar, sutun: 2, satir, kaydirma: satir * (kenar + bosluk) - bosluk > H };
  }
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
 * Izgarayı kendi alanına göre boyutlandırır: kare kenarı ve sütun sayısı CSS değişkeni olarak yazılır.
 * n: kare sayısı (ekleme karesi dahil); ayir: dikeyde ayrılacak ek yer (boş ekrandaki ipucu için).
 */
export function izgaraYerlestir(alan, izgara, n, { bosluk = 16, ayir = 0 } = {}) {
  // clientWidth/Height: geçişteki scale() dönüşümünden etkilenmeyen yerleşim ölçüsü
  const pay = parseFloat(getComputedStyle(izgara).paddingLeft) || 48;
  const yer = yerlestir(n, alan.clientWidth - pay * 2, alan.clientHeight - pay * 2 - ayir, { bosluk });
  izgara.style.setProperty('--kenar', `${yer.kenar}px`);
  izgara.style.setProperty('--sutun', String(yer.sutun));
  izgara.style.setProperty('--bosluk', `${bosluk}px`);
  izgara.classList.toggle('kayiyor', yer.kaydirma);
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
