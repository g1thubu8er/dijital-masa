// Takvime aktarma: sınav tarihleri ve hatırlatmalar sabit bir .ics adresinden yayınlanır; Google Takvim,
// telefonun takvimi ya da Thunderbird bu adrese abone olur. Adres gizli anahtar taşır; yalnız bilgisayarda gösterilir.

import { api } from './api.js';
import { bildir, el, hataBildir, onayla, pencereKur } from './ortak.js';

/** Panoya kopyalar; güvenli bağlam yoksa alanı seçili bırakır. */
async function kopyala(alan) {
  alan.select();
  try {
    await navigator.clipboard.writeText(alan.value);
    bildir('Adres kopyalandı');
  } catch {
    bildir('Adresi seçtim; Ctrl+C ile kopyala');
  }
}

function adresSatiri(baslik, aciklama, adres) {
  const alan = el('input', { class: 'girdi mono abone-adres', type: 'text', readonly: true, value: adres, 'aria-label': baslik });
  alan.addEventListener('focus', () => alan.select());
  return el('div', { class: 'abone-satir' },
    el('strong', { text: baslik }),
    el('p', { class: 'soluk', text: aciklama }),
    el('div', { class: 'abone-alan' }, alan,
      el('button', { class: 'dugme', type: 'button', text: 'Kopyala', on: { click: () => kopyala(alan) } })));
}

export async function aboneAc() {
  let adresler;
  try {
    adresler = await api.abone();
  } catch (h) {
    hataBildir(h);
    return;
  }
  const kapat = el('button', { class: 'dugme', type: 'button', text: 'Kapat' });
  const yenile = el('button', { class: 'dugme', type: 'button', text: 'Adresi yenile' });
  const govde = el('div', { class: 'abone-govde' });
  const pencere = pencereKur(
    el('h2', { text: 'Takvime aktar' }),
    el('p', { class: 'soluk', text: 'Sınav tarihlerin ve açık hatırlatmaların bir takvim adresi olarak yayınlanır. Takvim uygulaman bu adrese abone olup kendiliğinden güncellenir.' }),
    govde,
    el('div', { class: 'pencere-eylemler' }, yenile, kapat));
  pencere.classList.add('abone');
  pencere.setAttribute('aria-label', 'Takvime aktar');

  function ciz(a) {
    govde.replaceChildren(
      a.internet
        ? adresSatiri('İnternet adresi', 'Google Takvim: Diğer takvimler → URL ile ekle. Bilgisayar kapalıyken takvim son halini gösterir. Adresi bilen herkes tarihlerini görebilir; kimseyle paylaşma.', a.internet)
        : el('p', { class: 'soluk abone-uyari', text: 'Telefon bağlantısı (bulut rölesi) kurulu olmadığı için internet adresi yok; Google Takvim yalnız bu adres varken abone olabilir.' }),
      adresSatiri('Bu bilgisayarda', 'Thunderbird ya da GNOME Takvim gibi aynı bilgisayardaki uygulamalar için.', a.yerel));
  }

  yenile.addEventListener('click', async () => {
    const evet = await onayla({
      baslik: 'Adres yenilensin mi?',
      metin: 'Eski adres çalışmaz olur; takvimlerin yeni adrese yeniden abone olmalı.',
      evet: 'Yenile',
    });
    if (!evet) return;
    try {
      ciz(await api.aboneYenile());
      bildir('Adres yenilendi');
    } catch (h) {
      hataBildir(h);
    }
  });
  kapat.addEventListener('click', () => pencere.close());
  ciz(adresler);
  pencere.showModal();
  kapat.focus();
}
