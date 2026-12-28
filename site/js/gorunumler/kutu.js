// Ana ekran ve grup sayfasındaki kareler: klasör karesi, grup (çekmece) karesi ve klasör işlemleri.

import { api } from '../api.js';
import {
  bildir, el, hataBildir, ikon, klasorPenceresi, menuAc, onayla, turAdi,
} from '../ortak.js';
import { gunFarki, sinavYazisi, tarihOku } from '../tekrar.js';
import { yerelMi } from '../uzak.js';

function ilerlemeOrani(o) {
  // yarım konu yarım sayılır (tekrar.js ilerleme() ile aynı kural)
  return o.konu_toplam ? (o.konu_biten + (o.konu_yarim || 0) / 2) / o.konu_toplam : 0;
}

/** Karede gösterilecek kısa işaretler: [sınava kalan gün, "2 tekrar · 1 hatırlatma"]. */
function isaretler(o) {
  const bekleyen = [
    o.tekrar_bekleyen && `${o.tekrar_bekleyen} tekrar`,
    o.hatirlatma_vadeli && `${o.hatirlatma_vadeli} hatırlatma`,
  ].filter(Boolean).join(' · ');
  return [sinavYazisi(o.sinav, true, o.tur), bekleyen].filter(Boolean);
}

/** Bir grubun karesi için toplu özet: üyelerin sayıları toplanır, sınav en yakın tarihli olandır. */
export function ozetGrup(uyeler) {
  const topla = (alan) => uyeler.reduce((t, k) => t + (k[alan] || 0), 0);
  const yaklasan = uyeler.filter((k) => k.sinav && gunFarki(tarihOku(k.sinav)) >= 0)
    .sort((a, b) => a.sinav.localeCompare(b.sinav))[0] || null;
  return {
    konu_toplam: topla('konu_toplam'),
    konu_biten: topla('konu_biten'),
    konu_yarim: topla('konu_yarim'),
    tekrar_bekleyen: topla('tekrar_bekleyen'),
    hatirlatma_vadeli: topla('hatirlatma_vadeli'),
    sinav: yaklasan?.sinav || null,
    tur: yaklasan?.tur || 'ders', // tarihin adı: ders "sınav", proje/kişisel "teslim"
  };
}

/** Düzenleme kipinde görünen seçim işareti (yuvarlak, seçilince içi dolar). */
const secimIsareti = () => el('span', { class: 'kutu-secim', 'aria-hidden': 'true' }, ikon('tik'));

/**
 * Klasör karesi. islemler: { sil, duzenle, depodaGoster, gruptanCikar? } (gruptanCikar yalnız grup sayfasında).
 * baglanti: karenin açtığı rota (grup sayfasında grubun içinden açılır); surukle: ana ekranda sıralama için.
 */
export function kutuKur(ozet, islemler, { baglanti = `#/k/${ozet.id}`, surukle = true } = {}) {
  const { sil, duzenle, depodaGoster, gruptanCikar } = islemler;
  const oran = ilerlemeOrani(ozet);
  const menuDugme = el('button', {
    class: 'kutu-menu ikon-dugme', type: 'button', 'aria-label': `${ozet.ad} için seçenekler`, title: 'Seçenekler',
    on: {
      click: (olay) => {
        olay.stopPropagation();
        menuAc(menuDugme, [
          { ad: 'Düzenle', fn: () => duzenle(ozet) },
          ...(gruptanCikar ? [{ ad: 'Gruptan çıkar', fn: () => gruptanCikar(ozet) }] : []),
          ...(yerelMi() ? [{ ad: 'Depoda göster', fn: () => depodaGoster(ozet) }] : []),
          { ad: 'Sil', fn: () => sil(ozet) },
        ]);
      },
    },
  }, ikon('menu'));
  const sayac = ozet.konu_toplam
    ? `${String(ozet.konu_biten).padStart(2, '0')}/${String(ozet.konu_toplam).padStart(2, '0')}`
    : '—';
  const isaret = isaretler(ozet);
  const kalanGun = ozet.sinav ? gunFarki(tarihOku(ozet.sinav)) : -1;
  const yakin = kalanGun >= 0 && kalanGun <= 7; // geçmiş sınavın yazısı hiç çıkmaz
  const bag = el('a', {
    class: 'kutu-bag', href: baglanti, draggable: false,
    'aria-label': [`${ozet.ad}, ${turAdi(ozet.tur)}, ${ozet.konu_biten} / ${ozet.konu_toplam} konu tamam`, ...isaret].join(', '),
  },
  el('span', { class: 'kutu-tur mono', text: turAdi(ozet.tur) }),
  el('span', { class: 'kutu-ad', text: ozet.ad, lang: 'tr' }),
  isaret.length
    ? el('span', { class: 'kutu-isaret mono' },
      isaret.map((metin, i) => el('span', { class: i === 0 && yakin ? 'yakin' : null, text: metin })))
    : null,
  el('span', { class: 'kutu-alt' },
    el('span', { class: 'kutu-cubuk', style: { '--oran': String(oran) } }, el('i')),
    el('span', { class: 'kutu-sayac mono', text: sayac })));
  return el('div', {
    class: 'kutu', draggable: surukle, dataset: { id: ozet.id },
    style: { '--oran': String(oran) },
  }, bag, menuDugme, secimIsareti());
}

/**
 * Grup karesi: tek kare, ama arkasında üst üste binmiş katmanlar görünür (çekmece/yığın).
 * Katmanlar CSS'te (.kutu-grup); burada yalnız içerik. islemler: { adlandir, dagit }.
 */
export function grupKutuKur(grup, uyeler, islemler) {
  const toplam = ozetGrup(uyeler);
  const oran = ilerlemeOrani(toplam);
  const menuDugme = el('button', {
    class: 'kutu-menu ikon-dugme', type: 'button', 'aria-label': `${grup.ad} grubu için seçenekler`, title: 'Seçenekler',
    on: {
      click: (olay) => {
        olay.stopPropagation();
        menuAc(menuDugme, [
          { ad: 'Yeniden adlandır', fn: () => islemler.adlandir(grup) },
          { ad: 'Grubu dağıt', fn: () => islemler.dagit(grup) },
        ]);
      },
    },
  }, ikon('menu'));
  const isaret = isaretler(toplam);
  const sayi = uyeler.length ? `${uyeler.length} klasör` : 'Boş';
  const bag = el('a', {
    class: 'kutu-bag', href: `#/g/${grup.id}`, draggable: false,
    'aria-label': [`${grup.ad}, grup, ${sayi}`, ...isaret].join(', '),
  },
  el('span', { class: 'kutu-tur mono', text: 'Grup' }),
  el('span', { class: 'kutu-ad', text: grup.ad, lang: 'tr' }),
  isaret.length
    ? el('span', { class: 'kutu-isaret mono' }, isaret.map((metin) => el('span', { text: metin })))
    : null,
  el('span', { class: 'kutu-alt' },
    el('span', { class: 'kutu-cubuk', style: { '--oran': String(oran) } }, el('i')),
    el('span', { class: 'kutu-sayac mono', text: sayi })));
  return el('div', {
    class: 'kutu kutu-grup', draggable: true, dataset: { id: grup.id, grup: grup.id },
    style: { '--oran': String(oran) },
  }, bag, menuDugme);
}

/**
 * Klasör düzenleme/silme/dosya yöneticisi işlemleri; iki görünümde de aynı.
 * guncellendi(yeniOzet) ve silindi(ozet): görünüm kendi listesini günceller ve yeniden çizer.
 */
export function klasorIslemleri({ guncellendi, silindi }) {
  return {
    duzenle: (ozet) => klasorPenceresi({
      baslik: 'Klasörü düzenle', ad: ozet.ad, tur: ozet.tur, sinav: ozet.sinav, dugme: 'Kaydet',
      kaydet: async (ad, tur, sinav) => guncellendi(await api.guncelle(ozet.id, { ad, tur, sinav })),
    }),
    depodaGoster: (ozet) => api.klasoruAc(ozet.id).catch(hataBildir),
    sil: async (ozet) => {
      const evet = await onayla({
        baslik: `“${ozet.ad}” silinsin mi?`,
        metin: 'Klasör ve içindekiler depodaki .cop dizinine taşınır; oradan geri alabilirsin.',
        evet: 'Sil',
      });
      if (!evet) return;
      try {
        await api.sil(ozet.id);
        silindi(ozet);
        bildir(`“${ozet.ad}” .cop dizinine taşındı`);
      } catch (h) {
        hataBildir(h);
      }
    },
  };
}
