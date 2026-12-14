// Çöpten geri alma: .cop/ dizinindeki silinmiş klasör ve dosyaları listeler, tek tıkla geri yükler.

import { api } from './api.js';
import { bildir, boyutYaz, el, hataBildir, ikon, onayla, pencereKur, tarihYaz } from './ortak.js';
import { yerelMi } from './uzak.js';

export async function copPenceresi({ onDegisti = () => {} } = {}) {
  let ogeler = [];
  try {
    ogeler = await api.copListele();
  } catch (h) {
    hataBildir(h);
    return;
  }

  const liste = el('ul', { class: 'cop-liste' });
  const bos = el('p', { class: 'soluk cop-bos', text: 'Çöp boş. Silinen klasör ve dosyalar burada bekler.' });
  const temizleDugme = yerelMi() ? el('button', {
    class: 'dugme', type: 'button', text: '30 günden eskileri temizle',
    on: {
      click: async () => {
        const evet = await onayla({
          baslik: 'Eski silinenler kalıcı silinsin mi?',
          metin: '30 günden eski ögeler .cop dizininden kalıcı olarak kaldırılır.',
          evet: 'Temizle',
        });
        if (!evet) return;
        try {
          const s = await api.copTemizle({ gun: 30 });
          bildir(s.silinen ? `${s.silinen} öge temizlendi` : '30 günden eski öge yok');
          await yenile();
        } catch (h) {
          hataBildir(h);
        }
      },
    },
  }) : null;
  const kapatDugme = el('button', { class: 'dugme dugme-birincil', type: 'button', text: 'Kapat', on: { click: () => pencere.close() } });

  const pencere = pencereKur(
    el('h2', { text: 'Silinenler (.cop)' }),
    bos,
    liste,
    el('div', { class: 'pencere-eylemler' }, temizleDugme, kapatDugme),
  );
  pencere.classList.add('cop-pencere');

  async function yenile() {
    ogeler = await api.copListele();
    ciz();
  }

  async function geriYukle(oge) {
    try {
      const sonuc = await api.copGeriAl(oge.ad);
      bildir(sonuc.tur === 'klasor' ? `Klasör geri yüklendi · ${sonuc.ad}` : `Dosya geri yüklendi · ${sonuc.ad}`);
      await yenile();
      onDegisti();
    } catch (h) {
      hataBildir(h);
    }
  }

  async function kaliciSil(oge) {
    const evet = await onayla({
      baslik: `“${oge.ozgun}” kalıcı silinsin mi?`,
      metin: 'Bu işlem geri alınamaz.',
      evet: 'Kalıcı sil',
    });
    if (!evet) return;
    try {
      await api.copTemizle({ ad: oge.ad });
      bildir('Kalıcı silindi');
      await yenile();
    } catch (h) {
      hataBildir(h);
    }
  }

  function ciz() {
    bos.hidden = ogeler.length > 0;
    liste.hidden = ogeler.length === 0;
    if (temizleDugme) temizleDugme.hidden = ogeler.length === 0;
    liste.replaceChildren(...ogeler.map((o) => {
      const altBilgi = [
        o.tur === 'klasor' ? 'Klasör' : `${o.hedef_klasor || 'Dosya'}${o.boyut ? ` · ${boyutYaz(o.boyut)}` : ''}`,
        tarihYaz(o.tarih),
      ].filter(Boolean).join(' · ');
      return el('li', { class: 'cop-satir' },
        el('div', { class: 'cop-bilgi' },
          el('span', { class: 'satir-ad', text: o.ozgun }),
          el('span', { class: 'mono soluk', text: altBilgi })),
        el('div', { class: 'satir-eylem' },
          el('button', { class: 'dugme', type: 'button', on: { click: () => geriYukle(o) } }, ikon('geriAl'), 'Geri al'),
          yerelMi() && el('button', {
            class: 'ikon-dugme', type: 'button', 'aria-label': 'Kalıcı sil', title: 'Kalıcı sil',
            on: { click: () => kaliciSil(o) },
          }, ikon('sil'))));
    }));
  }

  ciz();
  pencere.showModal();
  kapatDugme.focus();
}
