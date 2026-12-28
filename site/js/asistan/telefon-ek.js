// Asistanın telefon eki. Asistanın kendi dosyaları (cekirdek.js, arayuz.js) bilgisayarda ayrıca geliştiriliyor;
// telefona özgü her şey bu yüzden burada durur ve dışarıdan takılır. Asistan dosyaları yenilenince yalnız
// cekirdek.js, yerelDene başındaki tek satırlık kanca (telefonKomutu) korunmalıdır.

import { el, ikonDugme } from '../ortak.js';
import { uzakMi } from '../uzak.js';
import { kisiler, telefonAraclariAc, telefonYurut } from './telefon-araclari.js';
import { telefonCoz } from './telefon-envanteri.js';

/**
 * Telefon komutuysa (arama, mesaj, uygulama) yürütür ve sohbete yazılacak satırı döndürür; değilse null.
 * Bilgisayar kapalıyken de çalışır, modele gitmez. Bilgisayardaki pencerede hiç devreye girmez.
 */
export function telefonKomutu(metin) {
  const niyet = uzakMi() ? telefonCoz(metin, kisiler()) : null;
  return niyet ? telefonYurut(niyet) : null;
}

/**
 * Kurulmuş asistan arayüzüne telefon parçalarını takar. arayuz: asistanArayuzu() sonucu {sahne, panel}.
 * dugme: küre satırına Telefon düğmesi de eklensin mi (ana ekran). Beklenen parça yoksa sessizce atlar:
 * arayüz değişse de uygulama açılmaya devam eder. Dönüş: aboneliği bırakan işlev.
 */
export function telefonEkle(asistan, arayuz, { dugme = false } = {}) {
  if (!uzakMi()) return () => {};
  if (dugme) {
    arayuz.sahne.querySelector('.as-satir')?.prepend(
      ikonDugme('telefon', 'Telefon: ara, mesaj yaz, uygulama aç', () => telefonAraclariAc(), { class: 'ikon-dugme as-yan as-telefon' }),
    );
  }
  const alan = arayuz.panel.querySelector('.as-alan');
  const gonder = arayuz.panel.querySelector('.as-gonder');
  if (alan && window.matchMedia('(max-width: 640px)').matches) alan.placeholder = 'Yaz…';

  function guncelle() {
    // Bilgisayar kapalıyken asistan alanı kilitler; telefon komutları için açık kalmalı.
    const s = asistan.durum;
    if (!s.hazir && s.durum === 'bosta') {
      if (alan) alan.disabled = false;
      if (gonder) gonder.disabled = false;
    }
    const ornekler = arayuz.panel.querySelector('.as-ornekler');
    if (ornekler && !ornekler.querySelector('.as-ornek-telefon')) {
      ornekler.append(el('button', {
        class: 'dugme as-ornek-telefon', type: 'button', text: 'Telefon: ara, yaz, uygulama aç', on: { click: () => telefonAraclariAc() },
      }));
    }
  }
  const birak = asistan.abone(guncelle); // arayüzün kendi çiziminden sonra çalışır
  guncelle();
  return birak;
}
