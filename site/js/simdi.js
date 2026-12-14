// "Şimdi" kipi: ana ekran yerine tek cümle: en yakın sınavın sıradaki konusu.
// Ne çalışacağına karar vermek de dikkat harcar; karar sunucuda (Depo.simdi) verilip hazır gelir.

import { api } from './api.js';
import { el, hataBildir, ikon, pencereKur } from './ortak.js';

const BOS_YAZI = {
  yok: ['Henüz konu yok', 'Bir klasörün Konular panelinde konu ekleyince burada sıradaki konu görünür.'],
  bitti: ['Bütün konular tamam', 'Açık konu kalmadı. Tekrar bekleyen varsa klasörlerin Tekrar panelinden bak.'],
};

/** Sınava kalan gün: "18 gün", "yarın", "bugün" (sınavı olmayan klasör için boş). */
export function gunYazisi(gun) {
  if (gun === null || gun === undefined) return '';
  if (gun === 0) return 'sınav bugün';
  if (gun === 1) return 'sınav yarın';
  return `${gun} gün`;
}

/** Cümle parçaları: klasör · konu · kalan gün. */
export function cumleParcalari(veri) {
  return [
    { sinif: 'simdi-klasor', metin: veri.klasor.ad },
    { sinif: 'simdi-konu', metin: veri.konu.ad },
    { sinif: 'simdi-gun mono', metin: gunYazisi(veri.gun) },
  ].filter((p) => p.metin);
}

export async function simdiAc(ctx) {
  if (document.querySelector('dialog.simdi[open]')) return; // kapanış animasyonundaki eski pencere engellemesin
  let veri;
  let plan = null;
  try {
    [veri, plan] = await Promise.all([api.simdi(), api.sinavPlani().catch(() => null)]);
  } catch (h) {
    hataBildir(h);
    return;
  }
  const kapatDugme = el('button', { class: 'dugme', type: 'button', text: 'Kapat' });
  const icerik = [el('span', { class: 'simdi-etiket mono', text: 'Şimdi' })];
  let acDugme = null;
  let pencere = null;

  if (veri.bos) {
    const [baslik, metin] = BOS_YAZI[veri.bos] || BOS_YAZI.yok;
    icerik.push(el('p', { class: 'simdi-cumle simdi-bos' }, el('span', { class: 'simdi-konu', text: baslik })),
      el('p', { class: 'simdi-ipucu', text: metin }));
  } else {
    acDugme = el('button', { class: 'dugme dugme-birincil', type: 'button' }, 'Konuyu aç', ikon('sag'));
    const parcalar = cumleParcalari(veri).flatMap((p, i) => [
      i ? el('span', { class: 'simdi-ayrac', 'aria-hidden': 'true', text: ' · ' }) : null,
      el('span', { class: p.sinif, text: p.metin }),
    ]).filter(Boolean);
    icerik.push(el('p', { class: 'simdi-cumle' }, ...parcalar),
      el('p', { class: 'simdi-ipucu mono', text: veri.konu.durum === 'yarim' ? 'Yarım kalan konu' : 'Sıradaki konu' }));
  }

  // Sınav haftası dengeleyicisi: yaklaşan sınavlar varsa kalan konu ve günlük hedefi göster
  const sinavlar = (plan?.sinavlar || []).slice(0, 8);
  if (sinavlar.length) {
    const baslikMetin = plan.gunluk_toplam > 0
      ? `Yaklaşan sınavlar · günde ~${plan.gunluk_toplam} konu`
      : `Yaklaşan sınavlar (${sinavlar.length})`;
    icerik.push(el('div', { class: 'simdi-plan' },
      el('span', { class: 'simdi-etiket mono', text: baslikMetin }),
      el('ul', { class: 'simdi-plan-liste' },
        ...sinavlar.map((s) => el('li', {},
          el('button', {
            class: 'simdi-plan-satir', type: 'button',
            on: {
              click: () => {
                pencere?.close();
                if (s.siradaki) ctx.aramaHedefi = { klasor: s.id, panel: 'konular', i: s.siradaki.id };
                ctx.git({ seviye: 2, klasor: s.id, panel: 'konular' });
              },
            },
          },
          el('span', { class: 'simdi-plan-ad', text: s.ad }),
          el('span', {
            class: 'mono soluk simdi-plan-bilgi',
            text: s.kalan > 0
              ? `${gunYazisi(s.gun)} · ${s.kalan} kalan (${s.gunluk_hedef}/gün)`
              : `${gunYazisi(s.gun)} · ${s.konu_toplam ? 'tamam' : 'konu ekle'}`,
          })))))));
  }

  pencere = pencereKur(...icerik, el('div', { class: 'pencere-eylemler' }, kapatDugme, acDugme));
  pencere.classList.add('simdi');
  pencere.setAttribute('aria-label', 'Şimdi');
  kapatDugme.addEventListener('click', () => pencere.close());
  acDugme?.addEventListener('click', () => {
    pencere.close();
    // arama sonucu gibi: konu paneli açılır ve konu satırı öne çıkar
    ctx.aramaHedefi = { klasor: veri.klasor.id, panel: 'konular', i: veri.konu.id };
    ctx.git({ seviye: 2, klasor: veri.klasor.id, panel: 'konular' });
  });
  pencere.showModal();
  (acDugme || kapatDugme).focus();
}
