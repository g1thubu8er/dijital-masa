// Bilgisayara ulaşılamazken takvim (DOM/ağ yok; Node birim testlerinde doğrudan çalışır).
// Sunucu yalnız sorulan tarih aralığını verir; aralık her gün kaydığı için yanıtlar adresle değil GÜN GÜN
// saklanır. Hiç indirilmemiş aylar da açılır: sınav, hatırlatma, tekrar ve biten konu klasörlerden türetilir.

import { durum, tekrarVadesi } from './tekrar.js';

const iki = (n) => String(n).padStart(2, '0');
const isoGun = (d) => `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
const TURLER = ['sinav', 'hatirlatma', 'tekrar', 'biten'];

export const bosGun = () => ({
  sinav: [], hatirlatma: [], tekrar: [], biten: [], odak: {}, odak_dk: 0, not: '', gorev: [],
});

/** Sunucudan gelen aralığı gün haritasına işler; aralıkta artık boş olan günlerin eski kaydı silinir. */
export function gunleriSakla(harita, veri) {
  for (const iso of Object.keys(harita)) if (iso >= veri.bas && iso <= veri.bit) delete harita[iso];
  Object.assign(harita, structuredClone(veri.gunler || {}));
  return harita;
}

/** Saklanan günlerden bir aralık (sunucunun GET /api/takvim yanıtıyla aynı biçim). */
export function aralikAl(harita, bas, bit) {
  const gunler = {};
  for (const [iso, g] of Object.entries(harita)) {
    if (iso >= bas && iso <= bit) gunler[iso] = { ...bosGun(), ...structuredClone(g) };
  }
  return { bas, bit, gunler };
}

/**
 * İçeriği telefonda bulunan klasörlerin takvim ögelerini yeniden kurar: çevrimdışı yapılan değişiklik
 * (biten konu, yeni sınav tarihi, hatırlatma) takvimde hemen görünür. Klasörü bulunmayan ögeye dokunmaz.
 */
export function klasorleriIsle(veri, detaylar, bugun = new Date()) {
  const bugunIso = isoGun(bugun);
  const kimlikler = new Set(detaylar.map((k) => k.id));
  for (const g of Object.values(veri.gunler)) {
    for (const tur of TURLER) g[tur] = g[tur].filter((x) => !kimlikler.has(x.kid));
  }
  const ekle = (iso, tur, oge) => {
    if (!iso || iso < veri.bas || iso > veri.bit) return;
    (veri.gunler[iso] ||= bosGun())[tur].push(oge);
  };
  for (const k of detaylar) {
    const kim = { kid: k.id, klasor: k.ad };
    if (k.sinav) ekle(String(k.sinav).slice(0, 10), 'sinav', kim);
    for (const h of k.hatirlatmalar || []) ekle(String(h.zaman).slice(0, 10), 'hatirlatma', { ...h, ...kim, bitti: Boolean(h.bitti) });
    for (const x of k.konular || []) {
      if (durum(x) !== 'bitti') continue;
      if (x.bitis) ekle(isoGun(new Date(x.bitis)), 'biten', { ...kim, id: x.id, konu: x.ad });
      const vade = tekrarVadesi(x);
      if (!vade) continue;
      const iso = isoGun(vade);
      const gecikti = iso < bugunIso; // geciken tekrar bugünün işidir
      ekle(gecikti ? bugunIso : iso, 'tekrar', { ...kim, id: x.id, konu: x.ad, gecikti });
    }
  }
  for (const g of Object.values(veri.gunler)) {
    g.hatirlatma.sort((a, b) => String(a.zaman).localeCompare(String(b.zaman)));
  }
  return veri;
}

/** Önceden indirilecek ay aralıkları: takvim ekranının istediği 6 haftalık ızgaralarla aynı boyda. */
export function indirilecekAylar(bugun = new Date(), geri = 1, ileri = 6) {
  const aylar = [];
  for (let i = -geri; i <= ileri; i += 1) {
    const ilk = new Date(bugun.getFullYear(), bugun.getMonth() + i, 1);
    const bas = new Date(ilk.getFullYear(), ilk.getMonth(), 1 - ((ilk.getDay() + 6) % 7));
    aylar.push([isoGun(bas), isoGun(new Date(bas.getFullYear(), bas.getMonth(), bas.getDate() + 41))]);
  }
  return aylar;
}
