// Konu durumu, ilerleme, aralıklı tekrar ve gün hesapları.
// Aynı kurallar sunucuda da var: tezgah/depo.py (KONU_DURUMLARI, TEKRAR_ARALIK, tekrar_vadesi).

export const TEKRAR_ARALIK = [1, 3, 7, 21];
const SIRA = { yok: 'yarim', yarim: 'bitti', bitti: 'yok' };
const GUN = 86400000;

export const durum = (konu) => konu.durum || (konu.bitti ? 'bitti' : 'yok');

/** Biten 1, yarım 0.5 sayılır. */
export function ilerleme(konular) {
  if (!konular.length) return 0;
  const puan = konular.reduce((t, x) => t + ({ bitti: 1, yarim: 0.5 }[durum(x)] || 0), 0);
  return puan / konular.length;
}

export function sayim(konular) {
  const s = { yok: 0, yarim: 0, bitti: 0 };
  konular.forEach((x) => { s[durum(x)] += 1; });
  return s;
}

export function durumAyarla(konu, yeni) {
  const onceki = durum(konu);
  konu.durum = yeni;
  konu.bitti = yeni === 'bitti';
  if (konu.bitti && onceki !== 'bitti') {
    konu.bitis = new Date().toISOString();
    konu.tekrar = 0;
    konu.son_tekrar = null;
  }
  if (!konu.bitti) {
    konu.bitis = null;
    konu.tekrar = 0;
    konu.son_tekrar = null;
  }
}

export const sonrakiDurum = (konu) => SIRA[durum(konu)];

/** Yerel gece yarısı. */
export function gunBasi(tarih = new Date()) {
  const d = new Date(tarih);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** 'YYYY-AA-GG' yerel tarih olarak okunur (Date.parse UTC sayardı). */
export function tarihOku(metin) {
  const [y, a, g] = metin.split('-').map(Number);
  return new Date(y, a - 1, g);
}

export const gunFarki = (hedef, bugun = new Date()) => Math.round((gunBasi(hedef) - gunBasi(bugun)) / GUN);

export function tekrarVadesi(konu) {
  if (durum(konu) !== 'bitti') return null;
  const adim = konu.tekrar || 0;
  if (adim >= TEKRAR_ARALIK.length) return null;
  const taban = konu.son_tekrar || konu.bitis;
  if (!taban) return null;
  const vade = gunBasi(new Date(taban));
  vade.setDate(vade.getDate() + TEKRAR_ARALIK[adim]);
  return vade;
}

export function tekrarBekliyor(konu, bugun = new Date()) {
  const vade = tekrarVadesi(konu);
  return vade !== null && vade <= gunBasi(bugun);
}

export function tekrarEt(konu) {
  konu.tekrar = (konu.tekrar || 0) + 1;
  konu.son_tekrar = new Date().toISOString();
}

/** Sınav / teslim tarihine kalan gün için kısa yazı; geçmişse null. */
export function sinavYazisi(sinav, uzun = false, tur = 'ders') {
  if (!sinav) return null;
  const gun = gunFarki(tarihOku(sinav));
  if (gun < 0) return null;
  const [ad, kadar] = tur === 'ders' ? ['Sınav', 'Sınava'] : ['Teslim', 'Teslime']; // proje/kişisel kartta sınav olmaz
  if (gun === 0) return uzun ? `${ad} bugün` : 'bugün';
  if (gun === 1) return uzun ? `${ad} yarın` : 'yarın';
  return uzun ? `${kadar} ${gun} gün` : `${gun} gün`;
}
