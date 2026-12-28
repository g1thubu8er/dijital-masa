// Ayar penceresinin "Öğrendikleri ve kullanım" kartı: Şef'in öğrendiği hızlı komutlar (silinebilir) ve metinsiz
// kullanım ölçümü. Yalnız bilgisayarda görünür (uçlar uzak kapıda yoktur).

import { api } from '../api.js';
import { bildir, el, hataBildir, ikonDugme } from '../ortak.js';

const sn = (ms) => (ms < 100 ? '0,1 sn altı' : `${(ms / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} sn`);
const bin = (n) => (n >= 1000 ? `${Math.round(n / 1000).toLocaleString('tr-TR')} bin` : String(n));

/** Ölçüm özetini kısa satırlara çevirir ([[ad, değer]]); kayıt yoksa boş. */
export function olcumSatirlari(o) {
  if (!o || !o.toplam) return [];
  return [
    ['Modelsiz çözülen', `${o.modelsiz} / ${o.toplam} (%${o.modelsiz_yuzde})`],
    o.modelsiz ? ['Modelsiz süre (ortanca)', sn(o.modelsiz_ms)] : null,
    o.model_ms ? ['Model süresi (ortanca)', sn(o.model_ms)] : null,
    o.girdi || o.cikti ? ['Token', `${bin(o.girdi)} girdi · ${bin(o.cikti)} çıktı`] : null,
  ].filter(Boolean);
}

/** Kartın içeriği; veriler sonradan dolar. */
export function ogrenilenlerIcerik() {
  const olcum = el('dl', { class: 'as-olcum' });
  const liste = el('div', { class: 'as-satirlar' });
  const bos = (metin) => el('div', { class: 'as-alan as-bilgi' }, el('span', { class: 'as-satir-not', text: metin }));

  function satir(k) {
    const dug = ikonDugme('sil', `“${k.ozet}” komutunu unut`, async () => {
      try {
        await api.asistanOgrenilenSil(k.id);
        kutu.remove();
        if (!liste.children.length) liste.append(bos('Henüz öğrenilmiş komut yok.'));
        bildir('Komut unutuldu; aynı söz yeniden modele gider');
      } catch (h) { hataBildir(h); }
    });
    const kutu = el('div', { class: 'as-satir' },
      el('span', { class: 'as-satir-yazi' },
        el('span', { class: 'as-satir-baslik', text: `“${k.kaliplar[0] || k.ozet}”` }),
        el('span', { class: 'as-satir-not', text: `${k.kullanim} kez kullanıldı · ${k.adimlar.length} adım` })),
      dug);
    return kutu;
  }

  api.asistanOlcum().then((o) => {
    const satirlar = olcumSatirlari(o);
    olcum.replaceChildren(...(satirlar.length
      ? satirlar.flatMap(([ad, deger]) => [el('dt', { text: ad }), el('dd', { class: 'mono', text: deger })])
      : [el('dt', { text: 'Son 7 günde ölçülmüş istek yok.' })]));
  }).catch(() => olcum.remove());
  api.asistanOgrenilenler().then(({ komutlar }) => {
    liste.replaceChildren(...(komutlar.length ? komutlar.map(satir) : [bos('Henüz öğrenilmiş komut yok.')]));
  }).catch(() => liste.replaceChildren(bos('Liste okunamadı.')));
  return [olcum, liste];
}
