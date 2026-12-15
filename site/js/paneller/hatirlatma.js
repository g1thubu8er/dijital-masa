// Hatırlatmalar: ne, ne zaman. Vakti gelince sunucu masaüstü bildirimi gönderir
// (tezgah/gorevci.py); bu yüzden uygulama penceresi kapalıyken de çalışır.

import { api } from '../api.js';
import { bildir, el, geciktir, hataBildir, ikon, kimlik } from '../ortak.js';
import { gunFarki } from '../tekrar.js';
import { isoGun, saatSecici, tarihSecici } from '../tarihsecici.js';
import { YINELEMELER, ilkVakit, sonrakiVakit, yineleEtiketi } from '../yinele.js';

const ikiHane = (n) => String(n).padStart(2, '0');

/** Varsayılan: yarın. */
function yarin() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return isoGun(d);
}

// Saat dilimi taşımayan 'YYYY-AA-GGTSS:DD' metni tarayıcıda yerel saat olarak okunur.
const tarih = (zaman) => new Date(zaman);
const gecti = (h) => tarih(h.zaman) <= new Date();

export function zamanYaz(zaman) {
  const d = tarih(zaman);
  const saat = `${ikiHane(d.getHours())}.${ikiHane(d.getMinutes())}`;
  const gun = gunFarki(d);
  if (gun === 0) return `Bugün ${saat}`;
  if (gun === 1) return `Yarın ${saat}`;
  if (gun === -1) return `Dün ${saat}`;
  if (gun > 1 && gun < 7) return `${d.toLocaleDateString('tr-TR', { weekday: 'long' })} ${saat}`;
  const yil = d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {};
  return `${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', ...yil })} ${saat}`;
}

const acikOlanlar = (k) => (k.hatirlatmalar || []).filter((h) => !h.bitti);

export default {
  ad: 'hatirlatma',
  baslik: 'Hatırlatmalar',

  sayac(k) {
    const n = acikOlanlar(k).length;
    return n ? String(n) : '';
  },

  onizleme(k) {
    const acik = acikOlanlar(k);
    if (!acik.length) return el('span', { class: 'kart-bos', text: 'Hatırlatma yok.' });
    return el('span', { class: 'hatirlatma-onizleme' },
      ...acik.slice(0, 3).map((h) => el('span', { class: `hatirlatma-ozet${gecti(h) ? ' gecti' : ''}` },
        el('span', { class: 'mono', text: zamanYaz(h.zaman) }),
        el('span', { class: 'hatirlatma-metin', text: h.metin, lang: 'tr' }))));
  },

  kur(govde, k) {
    k.hatirlatmalar ||= [];

    const metin = el('input', {
      class: 'girdi', id: 'yeni-hatirlatma', maxlength: 300, autocomplete: 'off',
      placeholder: 'Ör. Lab raporunu teslim et',
    });
    const gun = tarihSecici({ id: 'hatirlatma-gun', deger: yarin(), temizlenebilir: false });
    const saat = saatSecici({ id: 'hatirlatma-saat', deger: '09:00' });
    let yinele = '';
    const tekrarSecici = el('div', { class: 'secici hatirlatma-tekrar', role: 'radiogroup', 'aria-label': 'Tekrar' },
      YINELEMELER.flatMap(([deger, etiket]) => [
        el('input', {
          type: 'radio', name: 'hatirlatma-yinele', id: `hatirlatma-yinele-${deger || 'yok'}`, value: deger,
          checked: deger === yinele, on: { change: () => { yinele = deger; } },
        }),
        el('label', { for: `hatirlatma-yinele-${deger || 'yok'}`, text: etiket }),
      ]));
    const liste = el('ol', { class: 'hatirlatma-liste', 'aria-label': 'Açık hatırlatmalar' });
    const bitenListe = el('ol', { class: 'hatirlatma-liste', 'aria-label': 'Tamamlanan hatırlatmalar' });
    const bitenBaslik = el('summary', { class: 'mono soluk' });
    const bitenler = el('details', { class: 'hatirlatma-bitenler' }, bitenBaslik, bitenListe);
    const bos = el('div', { class: 'bos' },
      el('strong', { text: 'Hatırlatma yok' }),
      el('span', { text: 'Ne ve ne zaman: vakti gelince masaüstüne bildirim düşer.' }));

    const kaydet = geciktir(async () => {
      try {
        const sunucu = await api.hatirlatmalar(k.id, k.hatirlatmalar);
        // Yalnız sunucunun bildiği "bildirildi" bilgisini al; yerel değişiklikleri ezme.
        const harita = new Map(sunucu.map((x) => [x.id, x]));
        k.hatirlatmalar.forEach((x) => {
          const y = harita.get(x.id);
          if (!y) return;
          if (y.zaman === x.zaman) x.bildirildi = y.bildirildi;
          else if (x.yinele && y.zaman > x.zaman) { x.zaman = y.zaman; x.bildirildi = y.bildirildi; } // sunucu ilerletmiş
        });
        ciz();
      } catch (h) {
        hataBildir(h);
      }
    }, 300);

    function satir(h) {
      const kutucuk = el('button', {
        class: 'kutucuk', type: 'button', role: 'checkbox', 'aria-checked': String(Boolean(h.bitti)),
        'aria-label': `${h.metin}: ${h.bitti ? 'yapıldı' : 'yapılmadı'}`,
        on: { click: () => (h.yinele && !h.bitti ? sonrakineGec(h) : tamamla(h)) },
      }, ikon('tik'));
      return el('li', { class: `hatirlatma${h.bitti ? ' bitti' : ''}${!h.bitti && gecti(h) ? ' gecti' : ''}`, dataset: { id: h.id } },
        kutucuk,
        el('span', { class: 'hatirlatma-metin', text: h.metin, lang: 'tr' }),
        el('span', { class: 'hatirlatma-meta' },
          el('span', { class: 'hatirlatma-zaman mono', text: zamanYaz(h.zaman) }),
          h.yinele ? el('span', { class: 'hatirlatma-yinele mono', title: 'Yinelenir' }, ikon('tekrar'), yineleEtiketi(h.yinele)) : null),
        el('button', {
          class: 'ikon-dugme', type: 'button', 'aria-label': `${h.metin} sil`, title: 'Sil',
          on: { click: () => sil(h) },
        }, ikon('sil')));
    }

    function tamamla(h) {
      h.bitti = !h.bitti;
      ciz();
      kaydet();
    }

    /** Yinelenen hatırlatma "yapıldı" diye bitmez: bu seferkini geçip sıradaki vakte kurulur. */
    function sonrakineGec(h) {
      h.zaman = sonrakiVakit(h.zaman, h.yinele);
      h.bildirildi = false;
      ciz();
      kaydet();
      bildir(`Sıradaki: ${zamanYaz(h.zaman)}`);
    }

    function ciz() {
      k.hatirlatmalar.sort((a, b) => a.zaman.localeCompare(b.zaman));
      const acik = k.hatirlatmalar.filter((h) => !h.bitti);
      const biten = k.hatirlatmalar.filter((h) => h.bitti).reverse();
      liste.replaceChildren(...acik.map(satir));
      bitenListe.replaceChildren(...biten.map(satir));
      bitenBaslik.textContent = `Tamamlananlar · ${biten.length}`;
      bitenler.hidden = !biten.length;
      bos.hidden = k.hatirlatmalar.length > 0;
    }

    function ekle() {
      const yazi = metin.value.trim();
      if (!yazi) { metin.focus(); return; }
      const deger = ilkVakit(`${gun.deger}T${saat.deger}`, yinele);
      k.hatirlatmalar.push({
        id: kimlik(), metin: yazi.slice(0, 300), zaman: deger, bitti: false, ...(yinele ? { yinele } : {}),
      });
      metin.value = '';
      ciz();
      kaydet();
      bildir(`${zamanYaz(deger)} için kuruldu${yinele ? ` · ${yineleEtiketi(yinele).toLowerCase()}` : ''}`);
      metin.focus();
    }

    function sil(h) {
      const sira = k.hatirlatmalar.indexOf(h);
      k.hatirlatmalar.splice(sira, 1);
      ciz();
      kaydet();
      bildir('Hatırlatma silindi', {
        eylem: { ad: 'Geri al', fn: () => { k.hatirlatmalar.splice(sira, 0, h); ciz(); kaydet(); } },
      });
    }

    [metin, saat.el].forEach((alan) => alan.addEventListener('keydown', (olay) => {
      if (olay.key === 'Enter') { olay.preventDefault(); ekle(); }
    }));

    govde.append(el('div', { class: 'hatirlatma-alan' },
      el('div', { class: 'hatirlatma-form' },
        el('div', { class: 'alan hatirlatma-ne' }, el('label', { for: metin.id, text: 'Ne' }), metin),
        el('div', { class: 'alan' }, el('label', { for: 'hatirlatma-gun', text: 'Gün' }), gun.el),
        el('div', { class: 'alan' }, el('label', { for: 'hatirlatma-saat', text: 'Saat' }), saat.el),
        el('button', { class: 'dugme dugme-birincil', type: 'button', on: { click: ekle } }, ikon('zil'), 'Kur'),
        el('div', { class: 'alan hatirlatma-tekrar-alan' }, el('span', { class: 'alan-etiket', text: 'Tekrar' }), tekrarSecici)),
      el('p', { class: 'mono soluk hatirlatma-not', text: 'Bildirim Dijital Masa sunucusu açıkken gelir; pencerenin açık olması gerekmez.' }),
      bos, liste, bitenler));

    ciz();
    const tazele = setInterval(ciz, 60000); // "geçti" işaretleri güncel kalsın
    return {
      odak: () => metin.focus({ preventScroll: true }),
      yenile: () => ciz(),
      yik: () => { clearInterval(tazele); kaydet.hemen(); },
    };
  },
};
