// Gelen kutusu: telefonun Paylaş menüsünden gelen dosyalar burada bekler; bir klasöre eklenir ya da silinir.
// Yükleme normal yükleme yoludur (yukleyici.js): bilgisayar kapalıyken telefonda kuyruğa girer.

import { api } from '../api.js';
import { gelenListe, gelenSil } from '../gelen.js';
import { bildir, boyutYaz, el, hataBildir, ikon, ikonDugme } from '../ortak.js';
import { temaSinifi } from '../tema.js';
import { dosyalariYukle, kategoriBul } from '../yukleyici.js';

const SON_KLASOR = 'tezgah:gelen-son';
const KATEGORI_AD = { pdf: 'PDF', gorsel: 'Görsel', ses: 'Ses', dosya: 'Dosya' };

export async function gelenGorunum(ctx) {
  let liste = [];
  let klasorler = [];
  const adresler = new Map(); // id -> önizleme blob adresi
  const secici = el('select', { class: 'girdi gelen-klasor', 'aria-label': 'Hedef klasör' });
  const sayac = el('span', { class: 'mono soluk' });
  const govde = el('ul', { class: 'gelen-liste', 'aria-label': 'Gelen dosyalar' });
  const bos = el('div', { class: 'bos', hidden: true },
    ikon('yukle'),
    el('strong', { text: 'Gelen kutusu boş' }),
    el('span', { text: 'Telefonda bir dosyayı Paylaş menüsünden Dijital Masa’ya gönder; burada belirir.' }));
  const hepsiDugme = el('button', { class: 'dugme dugme-birincil', type: 'button', text: 'Hepsini ekle' });

  const kok = el('section', { class: `gorunum gelen ${temaSinifi()}`, 'aria-label': 'Gelen kutusu' },
    el('header', { class: 'ust' },
      el('button', {
        class: 'geri', type: 'button', 'aria-label': 'Ana ekrana dön', title: 'Geri (Esc)', on: { click: () => ctx.geri() },
      }, ikon('geri')),
      el('div', { class: 'baslik-grup' }, el('h1', { text: 'Gelen kutusu' }), sayac),
      el('div', { class: 'ust-sag' })),
    el('div', { class: 'gelen-arac' },
      el('label', { class: 'gelen-hedef' }, el('span', { class: 'soluk', text: 'Eklenecek klasör' }), secici), hepsiDugme),
    el('div', { class: 'gelen-govde' }, govde, bos));

  const adres = (o) => {
    if (!adresler.has(o.id)) adresler.set(o.id, URL.createObjectURL(o.dosya));
    return adresler.get(o.id);
  };

  function hedef() {
    return secici.value;
  }

  async function ekle(o, sessiz = false) {
    if (!hedef()) {
      bildir('Önce bir klasör seç');
      return false;
    }
    const sonuc = await dosyalariYukle(hedef(), [o.dosya]);
    if (!sonuc.length) return false; // hata yukleyici.js'te bildirildi; dosya kutuda kalır
    await gelenSil(o.id);
    localStorage.setItem(SON_KLASOR, hedef());
    if (!sessiz) bildir(`“${o.ad}” eklendi`);
    return true;
  }

  function satir(o) {
    const kat = kategoriBul(o.dosya);
    const onizleme = kat === 'gorsel'
      ? el('img', { class: 'gelen-kucuk', src: adres(o), alt: '', loading: 'lazy' })
      : el('span', { class: 'gelen-kucuk gelen-simge mono', text: KATEGORI_AD[kat].toUpperCase() });
    return el('li', { class: 'gelen-satir', dataset: { id: o.id } },
      onizleme,
      el('div', { class: 'gelen-bilgi' },
        el('strong', { class: 'gelen-ad', text: o.ad }),
        el('span', { class: 'mono soluk', text: `${KATEGORI_AD[kat]} · ${boyutYaz(o.boyut)}` })),
      el('button', { class: 'dugme', type: 'button', text: 'Ekle', on: { click: () => ekle(o).then((tamam) => tamam && yenile()) } }),
      ikonDugme('sil', 'Gelen kutusundan sil', async () => {
        await gelenSil(o.id);
        bildir(`“${o.ad}” silindi`);
        yenile();
      }));
  }

  async function yenile() {
    liste = await gelenListe();
    govde.replaceChildren(...liste.map(satir));
    bos.hidden = liste.length > 0;
    hepsiDugme.hidden = liste.length < 2;
    kok.querySelector('.gelen-arac').hidden = liste.length === 0;
    sayac.textContent = liste.length ? `${liste.length} dosya bekliyor` : '';
    for (const [id, a] of adresler) {
      if (!liste.some((o) => o.id === id)) {
        URL.revokeObjectURL(a);
        adresler.delete(id);
      }
    }
  }

  hepsiDugme.addEventListener('click', async () => {
    hepsiDugme.disabled = true;
    try {
      for (const o of [...liste]) await ekle(o, true);
      bildir('Hepsi eklendi');
    } catch (h) {
      hataBildir(h);
    } finally {
      hepsiDugme.disabled = false;
      yenile();
    }
  });

  try {
    klasorler = (await api.klasorler()).klasorler;
  } catch (h) {
    hataBildir(h);
  }
  const son = localStorage.getItem(SON_KLASOR);
  secici.replaceChildren(...klasorler.map((k) => el('option', { value: k.id, text: k.ad })));
  if (klasorler.some((k) => k.id === son)) secici.value = son;
  await yenile();

  return {
    el: kok,
    rota: { seviye: 1, gelen: true },
    kaynak: () => null,
    odak: () => (govde.querySelector('.dugme') || kok.querySelector('.geri'))?.focus({ preventScroll: true }),
    yik: () => adresler.forEach((a) => URL.revokeObjectURL(a)),
  };
}
