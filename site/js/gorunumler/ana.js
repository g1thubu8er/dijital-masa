// Ana ekran: kare klasörler, yüzeye göre yayılan ızgara, ekleme karesi.

import { api } from '../api.js';
import { flip, yerlestir } from '../izgara.js';
import {
  bildir, el, hataBildir, ikon, ikonDugme, klasorPenceresi, menuAc, onayla, turAdi,
} from '../ortak.js';
import { gunFarki, sinavYazisi, tarihOku } from '../tekrar.js';
import { telefonPenceresi } from '../telefon.js';
import { temaAl, temaDegistir, temaSinifi } from '../tema.js';
import { yerelMi } from '../uzak.js';

const BOSLUK = 16;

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
  return [sinavYazisi(o.sinav, true), bekleyen].filter(Boolean);
}

function kutuKur(ozet, { sil, duzenle, depodaGoster }) {
  const oran = ilerlemeOrani(ozet);
  const menuDugme = el('button', {
    class: 'kutu-menu ikon-dugme', type: 'button', 'aria-label': `${ozet.ad} için seçenekler`, title: 'Seçenekler',
    on: {
      click: (olay) => {
        olay.stopPropagation();
        menuAc(menuDugme, [
          { ad: 'Düzenle', fn: () => duzenle(ozet) },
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
    class: 'kutu-bag', href: `#/k/${ozet.id}`, draggable: false,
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
    class: 'kutu', draggable: true, dataset: { id: ozet.id },
    style: { '--oran': String(oran) },
  }, bag, menuDugme);
}

export async function anaGorunum(ctx) {
  const veri = await api.klasorler();
  let klasorler = veri.klasorler;

  const toplamYazi = el('span', { class: 'mono soluk' });
  const izgara = el('div', { class: 'izgara', role: 'list' });
  const alan = el('div', { class: 'izgara-alan' }, izgara);
  const temaEtiketi = () => (temaAl() === 'koyu' ? 'Açık temaya geç' : 'Koyu temaya geç');
  const temaDugme = el('button', {
    class: 'ikon-dugme ana-tema', type: 'button', 'aria-label': temaEtiketi(), title: temaEtiketi(),
    on: {
      click: async () => {
        await temaDegistir(temaDugme);
        temaDugme.setAttribute('aria-label', temaEtiketi());
        temaDugme.title = temaEtiketi();
      },
    },
  }, ikon('tema'));
  const takvimDugme = el('button', {
    class: 'dugme ana-takvim', type: 'button', title: 'Bu ayın takvimi',
    on: { click: () => ctx.git({ seviye: 1, takvim: true }) },
  }, ikon('takvim'), 'Takvim');
  const kok = el('section', { class: `gorunum ana ${temaSinifi()}`, 'aria-label': 'Klasörler' },
    el('header', { class: 'ust' },
      el('div', { class: 'marka', text: 'Dijital Masa' }),
      el('div', { class: 'ust-sag' }, toplamYazi,
        yerelMi() && ikonDugme('telefon', 'Telefonu bağla', () => telefonPenceresi()),
        yerelMi() && ikonDugme('depo', 'Depoyu dosya yöneticisinde aç', () => api.depoyuAc().catch(hataBildir)))),
    alan,
    el('footer', { class: 'ana-alt' }, takvimDugme, temaDugme));

  const islemler = {
    duzenle: (ozet) => klasorPenceresi({
      baslik: 'Klasörü düzenle', ad: ozet.ad, tur: ozet.tur, sinav: ozet.sinav, dugme: 'Kaydet',
      kaydet: async (ad, tur, sinav) => {
        const yeni = await api.guncelle(ozet.id, { ad, tur, sinav });
        klasorler = klasorler.map((k) => (k.id === yeni.id ? yeni : k));
        ciz();
      },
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
        flip(() => [...izgara.children], () => {
          klasorler = klasorler.filter((k) => k.id !== ozet.id);
          ciz();
        });
        bildir(`“${ozet.ad}” .cop dizinine taşındı`);
      } catch (h) {
        hataBildir(h);
      }
    },
  };

  const ekleKutu = el('div', { class: 'kutu kutu-ekle', dataset: { id: 'ekle' } },
    el('button', {
      class: 'kutu-bag', type: 'button', 'aria-label': 'Klasör ekle',
      on: {
        click: () => klasorPenceresi({
          baslik: 'Yeni klasör', dugme: 'Oluştur',
          kaydet: async (ad, tur, sinav) => {
            const yeni = await api.olustur(ad, tur, sinav);
            flip(() => [...izgara.children], () => {
              klasorler = [...klasorler, yeni];
              ciz();
            });
          },
        }),
      },
    }, ikon('arti'), el('span', { class: 'ekle-yazi', text: 'Ekle' })));

  const bosNot = el('p', { class: 'ana-bos soluk', text: 'Ders, proje ya da kendine ait bir köşe. İlk klasörünü ekle.' });

  function boyutla() {
    const n = klasorler.length + 1;
    // clientWidth/Height: geçişteki scale() dönüşümünden etkilenmeyen yerleşim ölçüsü
    const width = alan.clientWidth;
    const height = alan.clientHeight;
    const pay = parseFloat(getComputedStyle(izgara).paddingLeft) || 48;
    const yer = yerlestir(n, width - pay * 2, height - pay * 2 - (klasorler.length ? 0 : 56), { bosluk: BOSLUK });
    izgara.style.setProperty('--kenar', `${yer.kenar}px`);
    izgara.style.setProperty('--sutun', String(yer.sutun));
    izgara.style.setProperty('--bosluk', `${BOSLUK}px`);
    izgara.classList.toggle('kayiyor', yer.kaydirma);
  }

  function ciz() {
    const toplam = klasorler.reduce((t, k) => t + k.konu_toplam, 0);
    const biten = klasorler.reduce((t, k) => t + k.konu_biten, 0);
    const tekrar = klasorler.reduce((t, k) => t + (k.tekrar_bekleyen || 0), 0);
    const hatirlatma = klasorler.reduce((t, k) => t + (k.hatirlatma_vadeli || 0), 0);
    const bugun = [tekrar && `${tekrar} tekrar`, hatirlatma && `${hatirlatma} hatırlatma`].filter(Boolean);
    toplamYazi.textContent = [toplam && `${biten}/${toplam} konu`, bugun.length && `bugün ${bugun.join(', ')}`]
      .filter(Boolean).join(' · ');
    izgara.replaceChildren(...klasorler.map((o) => kutuKur(o, islemler)), ekleKutu);
    if (!klasorler.length) izgara.append(bosNot);
    else bosNot.remove();
    boyutla();
  }

  // ---------------------------------------------------------------- sırala
  let suruklenen = null;
  izgara.addEventListener('dragstart', (olay) => {
    const kutu = olay.target.closest?.('.kutu:not(.kutu-ekle)');
    if (!kutu) return;
    suruklenen = kutu.dataset.id;
    olay.dataTransfer.effectAllowed = 'move';
    olay.dataTransfer.setData('text/x-tezgah', suruklenen);
    requestAnimationFrame(() => kutu.classList.add('suruklenen'));
  });
  izgara.addEventListener('dragover', (olay) => {
    if (!suruklenen) return;
    const hedef = olay.target.closest('.kutu:not(.kutu-ekle)');
    if (!hedef || hedef.dataset.id === suruklenen) return;
    olay.preventDefault();
    const r = hedef.getBoundingClientRect();
    const once = olay.clientX < r.left + r.width / 2;
    izgara.querySelectorAll('.hedef-once, .hedef-sonra').forEach((k) => k.classList.remove('hedef-once', 'hedef-sonra'));
    hedef.classList.add(once ? 'hedef-once' : 'hedef-sonra');
  });
  izgara.addEventListener('drop', async (olay) => {
    if (!suruklenen) return;
    olay.preventDefault();
    const hedef = olay.target.closest('.kutu:not(.kutu-ekle)');
    const kaynakId = suruklenen;
    suruklenen = null;
    if (!hedef || hedef.dataset.id === kaynakId) return;
    const once = hedef.classList.contains('hedef-once');
    const tasinan = klasorler.find((k) => k.id === kaynakId);
    flip(() => [...izgara.children], () => {
      const kalan = klasorler.filter((k) => k.id !== kaynakId);
      const i = kalan.findIndex((k) => k.id === hedef.dataset.id) + (once ? 0 : 1);
      kalan.splice(i, 0, tasinan);
      klasorler = kalan;
      ciz();
    });
    try {
      await api.sira(klasorler.map((k) => k.id));
    } catch (h) {
      hataBildir(h);
    }
  });
  izgara.addEventListener('dragend', () => {
    suruklenen = null;
    izgara.querySelectorAll('.suruklenen, .hedef-once, .hedef-sonra')
      .forEach((k) => k.classList.remove('suruklenen', 'hedef-once', 'hedef-sonra'));
  });

  const gozcu = new ResizeObserver(() => boyutla());
  gozcu.observe(alan);
  ciz();

  return {
    el: kok,
    rota: { seviye: 0 },
    kaynak: (rota) => (rota.takvim ? takvimDugme : izgara.querySelector(`.kutu[data-id="${rota.klasor}"]`)),
    odak: () => {
      if (ctx.sonTakvim) {
        takvimDugme.focus({ preventScroll: true });
        return;
      }
      const son = ctx.sonKlasor && izgara.querySelector(`.kutu[data-id="${ctx.sonKlasor}"] .kutu-bag`);
      (son || izgara.querySelector('.kutu-bag'))?.focus({ preventScroll: true });
    },
    eklendi: boyutla,
    yik: () => gozcu.disconnect(),
  };
}
