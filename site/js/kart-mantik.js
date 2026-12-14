// Soru kartları saf mantığı (DOM/ağ yok; Node birim testlerinde doğrudan çalışır).

import { TEKRAR_ARALIK } from './tekrar.js';

/** Kartın kararlı kısa anahtarı (notun başka yeri değişse de ilerleme korunur). */
export function kartAnahtari(soru, cevap) {
  const metin = `${soru.trim()}\n::\n${cevap.trim()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < metin.length; i += 1) {
    const c = metin.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0;
  }
  return `k_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/**
 * Not metinlerinden soru-cevap kartlarını çıkarır.
 * İki biçim desteklenir:
 *   1) Tek satır:  "Laplace dönüşümü :: $\int_0^\infty e^{-st}f(t)\,dt$"
 *   2) İki satır:  "Soru :: ..."  ardından  "Cevap :: ..."
 */
export function kartlariCikar(notlar) {
  const gorulen = new Set();
  const kartlar = [];
  for (const not of notlar || []) {
    const satirlar = String(not?.metin || '').replace(/\r\n?/g, '\n').split('\n');
    let bekleyenSoru = null;
    for (const ham of satirlar) {
      const s = ham.trim();
      if (!s) continue;
      const soruSatir = s.match(/^soru\s*::\s*(.+)$/i);
      if (soruSatir) {
        bekleyenSoru = soruSatir[1].trim();
        continue;
      }
      const cevapSatir = s.match(/^cevap\s*::\s*(.+)$/i);
      if (cevapSatir && bekleyenSoru) {
        const soru = bekleyenSoru;
        const cevap = cevapSatir[1].trim();
        bekleyenSoru = null;
        if (soru && cevap) {
          const anahtar = kartAnahtari(soru, cevap);
          if (!gorulen.has(anahtar)) {
            gorulen.add(anahtar);
            kartlar.push({ anahtar, soru, cevap, notId: not.id });
          }
        }
        continue;
      }
      bekleyenSoru = null;
      const idx = s.indexOf('::');
      if (idx > 0 && idx < s.length - 2) {
        const soru = s.slice(0, idx).replace(/^[-*+]\s+/, '').trim();
        const cevap = s.slice(idx + 2).trim();
        if (soru && cevap && !/^https?$/i.test(soru)) {
          const anahtar = kartAnahtari(soru, cevap);
          if (!gorulen.has(anahtar)) {
            gorulen.add(anahtar);
            kartlar.push({ anahtar, soru, cevap, notId: not.id });
          }
        }
      }
    }
  }
  return kartlar;
}

/** Kartın bugün çalışılması gerekiyor mu? (Yeni, bilemediği ya da tekrar günü gelmiş/geçmiş). */
export function kartVadesiGeldiMi(kayit, bugun = new Date()) {
  if (!kayit || !kayit.son_tekrar) return true;
  const adim = Number(kayit.tekrar || 0);
  if (adim <= 0) return true;
  if (adim > TEKRAR_ARALIK.length) return false;
  const taban = new Date(kayit.son_tekrar);
  if (Number.isNaN(taban.getTime())) return true;
  const vade = new Date(taban.getFullYear(), taban.getMonth(), taban.getDate() + TEKRAR_ARALIK[adim - 1]);
  const simdiGun = new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate());
  return vade <= simdiGun;
}
