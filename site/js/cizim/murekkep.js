// Mürekkep: kalem çizgilerinin saf hesabı ve tuvale çizimi (DOM'a dokunmaz; tests/murekkep.test.mjs).
//
// Birim: kâğıdın eni her ekranda EN = 10000 birimdir, boyu aşağı doğru uzar. Çizgi: { k: kalınlık,
// n: [x, y, basınç(0-255), ...] }; hepsi tam sayı (sunucudaki depo._cizim_dogrula ile aynı biçim).

export const EN = 10000;
export const KALINLIKLAR = [16, 28, 52]; // ince, orta, kalın
export const KAGITLAR = [['duz', 'Düz'], ['cizgili', 'Çizgili'], ['kareli', 'Kareli']];
const EN_AZ_ARALIK = 8; // bundan yakın noktalar atılır (kâğıt eninin binde birinden az)
const YUMUSAT = 0.62; // el titremesini alır: yeni nokta öncekine bu oranda yaklaşır
const SATIR = 380;
const KARE = 250;
const ALT_PAY = 300;

const kalinlik = (k, p) => k * (0.3 + 1.1 * (p / 255));

/** Çizgiye ham nokta ekler (yumuşatır, çok yakınsa atar). son: kalem kalktı, nokta aynen eklenir. Eklendi mi? */
export function noktaEkle(cizgi, x, y, p, son = false) {
  const { n } = cizgi;
  const i = n.length - 3;
  if (i >= 0) {
    if (!son) {
      x = n[i] + (x - n[i]) * YUMUSAT;
      y = n[i + 1] + (y - n[i + 1]) * YUMUSAT;
      p = n[i + 2] + (p - n[i + 2]) * YUMUSAT;
    }
    if (Math.hypot(x - n[i], y - n[i + 1]) < EN_AZ_ARALIK) return false;
  }
  n.push(Math.round(x), Math.round(y), Math.round(Math.min(255, Math.max(0, p))));
  return true;
}

/** Çizginin kapladığı alan [x0, y0, x1, y1], kalınlık payıyla. */
export function kutu({ k, n }) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n.length; i += 3) {
    x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]);
    y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]);
  }
  return [x0 - k, y0 - k, x1 + k, y1 + k];
}

/** Yazının bittiği yer (altta biraz payla); boş kâğıtta 0. */
export function icerikBoyu(cizgiler) {
  let alt = 0;
  for (const c of cizgiler) for (let i = 1; i < c.n.length; i += 3) alt = Math.max(alt, c.n[i]);
  return cizgiler.length ? Math.max(ALT_PAY, Math.round(alt + ALT_PAY)) : 0;
}

function parcayaUzaklik(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Silgi (ax,ay)-(bx,by) yolunda r yarıçapıyla geçerken çizgiye değdi mi? */
export function degdiMi({ k, n }, ax, ay, bx, by, r) {
  const e = r + k / 2;
  for (let i = 0; i < n.length; i += 3) {
    if (parcayaUzaklik(n[i], n[i + 1], ax, ay, bx, by) <= e) return true;
    if (i && (parcayaUzaklik(ax, ay, n[i - 3], n[i - 2], n[i], n[i + 1]) <= e
      || parcayaUzaklik(bx, by, n[i - 3], n[i - 2], n[i], n[i + 1]) <= e)) return true;
  }
  return false;
}

/**
 * Çizginin [bas, son) nokta aralığını çizer: her nokta, iki yanındaki orta noktaları bağlayan yumuşak bir yaydır.
 * ctx kâğıt birimine ölçeklenmiş olmalı. Canlı yazarken yalnız yeni gelen noktalar çizilir (bas > 0).
 */
export function cizgiCiz(ctx, { k, n }, { bas = 0, bitti = true, kat = 1 } = {}) {
  const adet = n.length / 3;
  if (adet === 1) {
    ctx.beginPath();
    ctx.arc(n[0], n[1], (kalinlik(k, n[2]) * kat) / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const son = bitti ? adet : adet - 1; // yazarken son nokta bir sonrakini bekler
  for (let i = bas; i < son; i += 1) {
    const j = i * 3;
    const x = n[j];
    const y = n[j + 1];
    ctx.beginPath();
    if (i === 0) ctx.moveTo(x, y);
    else ctx.moveTo((n[j - 3] + x) / 2, (n[j - 2] + y) / 2);
    if (i === adet - 1) ctx.lineTo(x, y);
    else ctx.quadraticCurveTo(x, y, (x + n[j + 3]) / 2, (y + n[j + 4]) / 2);
    ctx.lineWidth = kalinlik(k, n[j + 2]) * kat;
    ctx.stroke();
  }
}

export function kalemiHazirla(ctx, renk) {
  ctx.strokeStyle = renk;
  ctx.fillStyle = renk;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

/** Kâğıt çizgileri; [ust, alt) arası, kâğıt biriminde. ctx.globalAlpha geçici olarak kısılır. */
export function kagitCiz(ctx, kagit, ust, alt, inceUzunluk) {
  if (kagit === 'duz') return;
  const adim = kagit === 'kareli' ? KARE : SATIR;
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = inceUzunluk;
  ctx.beginPath();
  for (let y = Math.max(adim, Math.floor(ust / adim) * adim); y < alt; y += adim) {
    ctx.moveTo(0, y);
    ctx.lineTo(EN, y);
  }
  if (kagit === 'kareli') {
    for (let x = KARE; x < EN; x += KARE) {
      ctx.moveTo(x, ust);
      ctx.lineTo(x, alt);
    }
  }
  ctx.stroke();
  ctx.restore();
}
