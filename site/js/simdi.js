// "Şimdi" kipi: ana ekran yerine tek cümle: en yakın sınavın sıradaki konusu.
// Ne çalışacağına karar vermek de dikkat harcar; karar sunucuda (Depo.simdi) verilip hazır gelir.

import { api } from './api.js';
import { asistan } from './asistan/cekirdek.js';
import { bildir, el, hataBildir, ikon, pencereKur } from './ortak.js';

const BOS_YAZI = {
  yok: ['Henüz konu yok', 'Bir klasörün Konular panelinde konu ekleyince burada sıradaki konu görünür.'],
  bitti: ['Bütün konular tamam', 'Açık konu kalmadı. Tekrar bekleyen varsa klasörlerin Tekrar panelinden bak.'],
};

/** Bugünün işleri tek bakışta: hatırlatma, görev ve tekrar satırları (boşsa null). */
export function bugunSatirlari(b) {
  if (!b) return [];
  return [
    ...b.hatirlatma.map((h) => ({ sol: String(h.zaman || '').slice(11, 16).replace(':', '.'), metin: h.metin, klasor: h.kid, panel: 'hatirlatma' })),
    ...b.gorev.map((g) => ({ sol: 'görev', metin: g.metin })),
    ...(b.tekrar.length ? [{
      sol: 'tekrar',
      metin: b.tekrar.length === 1 ? b.tekrar[0].konu : `${b.tekrar.length} konunun tekrar vakti geldi`,
      klasor: b.tekrar[0].kid,
      panel: 'konular',
    }] : []),
  ];
}

/** Konusu boş dersin konu listesini asistana hazırlatan istek (uydurma yerine önce klasördeki belgeler). */
export function konuIstegi(s) {
  return `"${s.ad}" kartının konu listesi boş ve sınavı ${s.sinav} tarihinde (${s.gun} gün kaldı). Konu listesini hazırla: `
    + 'önce kartın içindeki PDF, dosya ve notlara bak; ders planı ya da içindekiler varsa konuları oradan çıkar. '
    + 'Belge yoksa bu dersin yaygın müfredatından 8-14 başlıklık bir taslak yap. Konuları çalışma sırasıyla ekle, başka karta dokunma. '
    + 'Bitince hangi kaynaktan çıkardığını, taslaksa taslak olduğunu tek cümleyle söyle.';
}

/** Sınava kalan gün: "18 gün", "yarın", "bugün" (sınavı olmayan klasör için boş). */
export function gunYazisi(gun, tur = 'ders') {
  if (gun === null || gun === undefined) return '';
  const ad = tur === 'ders' ? 'sınav' : 'teslim';
  if (gun === 0) return `${ad} bugün`;
  if (gun === 1) return `${ad} yarın`;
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
  let ozet = null;
  try {
    [veri, plan, ozet] = await Promise.all([api.simdi(), api.sinavPlani().catch(() => null), api.brifing().catch(() => null)]);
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

  // Günün özeti: bugünün hatırlatmaları, görevleri ve tekrarları
  const bugunler = bugunSatirlari(ozet);
  if (bugunler.length) {
    icerik.push(el('div', { class: 'simdi-plan' },
      el('span', { class: 'simdi-etiket mono', text: 'Bugün' }),
      el('ul', { class: 'simdi-plan-liste' }, ...bugunler.map((b) => el('li', {},
        el(b.klasor ? 'button' : 'div', {
          class: 'simdi-plan-satir', ...(b.klasor ? { type: 'button', on: { click: () => { pencere?.close(); ctx.git({ seviye: 2, klasor: b.klasor, panel: b.panel }); } } } : {}),
        },
        el('span', { class: 'simdi-plan-ad', text: b.metin }),
        el('span', { class: 'mono soluk simdi-plan-bilgi', text: b.sol })))))));
  }

  // Sınav haftası dengeleyicisi: yaklaşan sınavlar varsa kalan konu ve günlük hedefi göster
  const sinavlar = (plan?.sinavlar || []).slice(0, 8);
  if (sinavlar.length) {
    const baslikMetin = plan.gunluk_toplam > 0
      ? `Sınav ve teslimler · günde ~${plan.gunluk_toplam} konu`
      : `Sınav ve teslimler (${sinavlar.length})`;
    icerik.push(el('div', { class: 'simdi-plan' },
      el('span', { class: 'simdi-etiket mono', text: baslikMetin }),
      el('ul', { class: 'simdi-plan-liste' },
        ...sinavlar.map((s) => el('li', { class: 'simdi-plan-oge' },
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
              ? `${gunYazisi(s.gun, s.tur)} · ${s.kalan} kalan (${s.gunluk_hedef}/gün)`
              : `${gunYazisi(s.gun, s.tur)} · ${s.konu_toplam ? 'tamam' : 'konu yok'}`,
          })),
          s.tur === 'ders' && !s.konu_toplam && el('button', {
            class: 'dugme simdi-hazirla', type: 'button', text: 'Konu hazırlat',
            title: `${s.ad} konularını asistana çıkarttır`, 'aria-label': `${s.ad} konularını asistana hazırlat`,
            on: {
              click: () => {
                pencere?.close();
                asistan.panelAc();
                if (asistan.durum.durum === 'bosta') asistan.yaz(konuIstegi(s), { dogrudan: true });
                else bildir('Asistan şu an meşgul; işi bitince yeniden dene');
              },
            },
          }))))));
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
