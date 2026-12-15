// Grup sayfası: ana ekrandaki grup karesine girince açılır; grubun klasörleri aynı kare düzenindedir.
// Düzenle ile seçilen klasörler gruptan çıkarılır; Ekle karesi klasörü doğrudan bu grupta kurar.

import { api } from '../api.js';
import { flip, izgaraYerlestir } from '../izgara.js';
import {
  bildir, el, hataBildir, ikon, ikonDugme, klasorPenceresi, menuAc, onayla,
} from '../ortak.js';
import { grupAdiPenceresi } from '../gruplar.js';
import { temaSinifi } from '../tema.js';
import { klasorIslemleri, kutuKur, ozetGrup } from './kutu.js';
import { secimKur } from './secim.js';

const BOSLUK = 16;

export async function grupGorunum(grupId, ctx) {
  const veri = await api.klasorler();
  let klasorler = veri.klasorler;
  let grup = (veri.gruplar || []).find((g) => g.id === grupId);
  if (!grup) throw new Error('Bu grup artık yok');

  const baslik = el('h1');
  const turYazi = el('span', { class: 'mono soluk', text: 'Grup' });
  const sayac = el('span', { class: 'mono soluk' });
  const izgara = el('div', { class: 'izgara', role: 'list' });
  const alan = el('div', { class: 'izgara-alan' }, izgara);
  const menuDugme = ikonDugme('menu', 'Grup seçenekleri', () => menuAc(menuDugme, [
    { ad: 'Yeniden adlandır', fn: adlandir },
    { ad: 'Grubu dağıt', fn: dagit },
  ]));
  const duzenleDugme = el('button', {
    class: 'dugme ana-duzenle', type: 'button', title: 'Klasörleri seçip gruptan çıkar',
    on: { click: () => secim.ac() },
  }, ikon('kalem'), 'Düzenle');
  const alt = el('footer', { class: 'ana-alt' },
    el('div', { class: 'ana-alt-normal' }, el('div', { class: 'ana-alt-sol' }, duzenleDugme)));
  const kok = el('section', { class: `gorunum ana grup-sayfa ${temaSinifi()}`, 'aria-label': grup.ad },
    el('header', { class: 'ust' },
      el('button', {
        class: 'geri', type: 'button', 'aria-label': 'Klasörlere dön', title: 'Geri (Esc)',
        on: { click: () => ctx.geri() },
      }, ikon('geri')),
      el('div', { class: 'baslik-grup' }, baslik, turYazi),
      el('div', { class: 'ust-sag' }, sayac, ikonDugme('ara', 'Ara (Ctrl+K)', () => ctx.ara()), menuDugme)),
    alan,
    alt);

  const tumKutular = () => [...izgara.querySelectorAll('.kutu')];
  const gecisle = (degistir) => flip(tumKutular, () => {
    degistir();
    ciz();
  });
  const uyeler = () => klasorler.filter((k) => k.grup === grupId);

  // ---------------------------------------------------------------- işlemler
  const islemler = {
    ...klasorIslemleri({
      guncellendi: (yeni) => {
        klasorler = klasorler.map((k) => (k.id === yeni.id ? { ...k, ...yeni } : k));
        ciz();
      },
      silindi: (ozet) => flip(tumKutular, () => {
        klasorler = klasorler.filter((k) => k.id !== ozet.id);
        ciz();
      }),
    }),
    gruptanCikar: (ozet) => cikar([ozet.id]),
  };

  /** Klasörleri gruptan çıkarır; ana ekrana, grubun bulunduğu yerin yanına döner. */
  async function cikar(idler) {
    const cikanlar = [];
    try {
      for (const id of idler) {
        await api.guncelle(id, { grup: null });
        cikanlar.push(id);
      }
    } catch (h) {
      hataBildir(h);
    }
    if (!cikanlar.length) return;
    secim.kapat();
    gecisle(() => {
      klasorler = klasorler.map((k) => (cikanlar.includes(k.id) ? { ...k, grup: null } : k));
    });
    bildir(cikanlar.length === 1 ? 'Gruptan çıkarıldı' : `${cikanlar.length} klasör gruptan çıkarıldı`);
  }

  function adlandir() {
    grupAdiPenceresi({
      baslik: 'Grubu yeniden adlandır', ad: grup.ad,
      kaydet: async (ad) => {
        grup = { ...grup, ...(await api.grupGuncelle(grupId, ad)) };
        kok.setAttribute('aria-label', grup.ad);
        document.title = `${grup.ad} · Dijital Masa`;
        ciz();
      },
    });
  }

  async function dagit() {
    const sayi = uyeler().length;
    const evet = await onayla({
      baslik: `“${grup.ad}” grubu dağıtılsın mı?`,
      metin: sayi ? `İçindeki ${sayi} klasör silinmez, ana ekrana döner.` : 'Grup boş.',
      evet: 'Dağıt',
    });
    if (!evet) return;
    try {
      await api.grupSil(grupId);
      ctx.geri();
    } catch (h) {
      hataBildir(h);
    }
  }

  // ---------------------------------------------------------------- düzenleme kipi
  const secim = secimKur({
    kok,
    izgara,
    secilebilir: (kare) => !kare.classList.contains('kutu-ekle'),
    eylemler: [{ ad: 'Gruptan çıkar', birincil: true, uygun: (s) => s.length > 0, calistir: cikar }],
  });
  alt.append(secim.bar);

  const ekleKutu = el('div', { class: 'kutu kutu-ekle', dataset: { id: 'ekle' } },
    el('button', {
      class: 'kutu-bag', type: 'button', 'aria-label': `${grup.ad} grubuna klasör ekle`,
      on: {
        click: () => klasorPenceresi({
          baslik: 'Yeni klasör', dugme: 'Oluştur',
          kaydet: async (ad, tur, sinav) => {
            const yeni = await api.olustur(ad, tur, sinav);
            const guncel = await api.guncelle(yeni.id, { grup: grupId });
            gecisle(() => {
              klasorler = [...klasorler, { ...yeni, ...guncel, grup: grupId }];
            });
          },
        }),
      },
    }, ikon('arti'), el('span', { class: 'ekle-yazi', text: 'Ekle' })));

  function boyutla() {
    izgaraYerlestir(alan, izgara, izgara.querySelectorAll(':scope > .kutu').length, { bosluk: BOSLUK });
  }

  function ciz() {
    const liste = uyeler();
    const toplam = ozetGrup(liste);
    baslik.textContent = grup.ad;
    sayac.textContent = [
      `${liste.length} klasör`,
      toplam.konu_toplam && `${toplam.konu_biten}/${toplam.konu_toplam} konu`,
    ].filter(Boolean).join(' · ');
    izgara.replaceChildren(
      ...liste.map((k) => kutuKur(k, islemler, { baglanti: `#/g/${grupId}/k/${k.id}`, surukle: false })),
      ekleKutu,
    );
    duzenleDugme.hidden = !liste.length;
    secim.yenile();
    boyutla();
  }

  const gozcu = new ResizeObserver(() => boyutla());
  gozcu.observe(alan);
  ciz();

  async function yenile() {
    const g = await api.klasorler();
    const yeniGrup = (g.gruplar || []).find((x) => x.id === grupId);
    if (!yeniGrup) { ctx.geri(); return; }
    gecisle(() => {
      klasorler = g.klasorler;
      grup = yeniGrup;
      kok.setAttribute('aria-label', grup.ad);
      document.title = `${grup.ad} · Dijital Masa`;
    });
  }

  return {
    el: kok,
    rota: { seviye: 1, grup: grupId },
    kaynak: (rota) => izgara.querySelector(`.kutu[data-id="${rota.klasor}"]`),
    odak: () => {
      const son = ctx.sonKlasor && izgara.querySelector(`.kutu[data-id="${ctx.sonKlasor}"] .kutu-bag`);
      (son || izgara.querySelector('.kutu-bag'))?.focus({ preventScroll: true });
    },
    eklendi: boyutla,
    yenile,
    yik: () => {
      gozcu.disconnect();
      secim.yik();
    },
  };
}
