// Yinelenen hatırlatma kuralı. Sunucudaki tezgah/depo.py `sonraki_vakit` ile BİREBİR aynı olmalı:
// tests/test_yinele.py ikisini aynı vakitlerle karşılaştırır. Vakitler saat dilimsiz yerel metindir
// ('2026-12-14T09:30'); hesap UTC üzerinden yapılır ki yaz saati kayması araya girmesin.

export const YINELEMELER = [
  ['', 'Bir kez'],
  ['gunluk', 'Her gün'],
  ['hafta_ici', 'Hafta içi'],
  ['haftalik', 'Her hafta'],
];

const GUN_MS = 86_400_000;

function ayristir(zaman) {
  const [, y, a, g, s, d] = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(zaman) || [];
  if (!y) throw new Error(`Vakit geçersiz: ${zaman}`);
  return Date.UTC(+y, +a - 1, +g, +s, +d);
}

const ikiHane = (n) => String(n).padStart(2, '0');

function yaz(ms) {
  const t = new Date(ms);
  return `${t.getUTCFullYear()}-${ikiHane(t.getUTCMonth() + 1)}-${ikiHane(t.getUTCDate())}`
    + `T${ikiHane(t.getUTCHours())}:${ikiHane(t.getUTCMinutes())}`;
}

/** Yerel şimdiki vakit, aynı metin biçiminde. */
export function simdi() {
  const n = new Date();
  return `${n.getFullYear()}-${ikiHane(n.getMonth() + 1)}-${ikiHane(n.getDate())}T${ikiHane(n.getHours())}:${ikiHane(n.getMinutes())}`;
}

/** `zaman`ın yinelemesiyle `referans`tan KESİNLİKLE sonra gelen ilk vakit (aynı saat). */
export function sonrakiVakit(zaman, yinele, referans = simdi()) {
  let t = ayristir(zaman);
  const ref = ayristir(referans);
  const adim = yinele === 'haftalik' ? 7 : 1;
  if (t <= ref) t += Math.floor((ref - t) / GUN_MS / adim) * adim * GUN_MS; // atlayış: referansa en fazla bir adım kala
  for (;;) {
    t += adim * GUN_MS;
    const haftaSonu = new Date(t).getUTCDay() % 6 === 0; // 0 pazar, 6 cumartesi
    if (yinele === 'hafta_ici' && haftaSonu) continue;
    if (t > ref) return yaz(t);
  }
}

/** Yeni kurulan hatırlatmanın ilk vakti: "hafta içi" seçilip hafta sonu verilmişse sonraki iş günü. */
export function ilkVakit(zaman, yinele) {
  const haftaSonu = new Date(ayristir(zaman)).getUTCDay() % 6 === 0;
  return yinele === 'hafta_ici' && haftaSonu ? sonrakiVakit(zaman, yinele, zaman) : zaman;
}

export const yineleEtiketi = (yinele) => (YINELEMELER.find(([d]) => d === yinele) || YINELEMELER[0])[1];
