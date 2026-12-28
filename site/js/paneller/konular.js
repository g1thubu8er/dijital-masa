// Konular: hangi konular bitti, hangileri kaldı. Uygulamanın asıl amacı.

import { api } from '../api.js';
import { bildir, el, geciktir, hataBildir, ikon, kimlik, menuAc, yaziAlanindaMi } from '../ortak.js';
import { baglantiPenceresi } from '../baglanti.js';
import { odakAc } from '../odak.js';
import {
  TEKRAR_ARALIK, durum, durumAyarla, ilerleme, sayim, sonrakiDurum, tekrarBekliyor, tekrarEt,
} from '../tekrar.js';

const oran = (k) => ilerleme(k.konular);
const DURUM_ADI = { yok: 'başlanmadı', yarim: 'çalışılıyor', bitti: 'tamamlandı' };
const ARIA = { yok: 'false', yarim: 'mixed', bitti: 'true' };

/** Odak için sıradaki konu: önce yarım kalan, sonra başlanmamış. */
const siradaki = (k) => k.konular.find((x) => durum(x) === 'yarim') || k.konular.find((x) => durum(x) === 'yok');

export default {
  ad: 'konular',
  baslik: 'Konular',

  sayac(k) {
    return k.konular.length ? `${sayim(k.konular).bitti}/${k.konular.length}` : '';
  },

  onizleme(k) {
    if (!k.konular.length) {
      return el('span', { class: 'kart-bos', text: 'Konu listesi boş. Aç ve ilk konuyu yaz.' });
    }
    const kalan = [
      ...k.konular.filter((x) => durum(x) === 'yarim'),
      ...k.konular.filter((x) => durum(x) === 'yok'),
    ];
    const tekrar = k.konular.filter((x) => tekrarBekliyor(x)).length;
    return el('span', { class: 'konu-onizleme' },
      el('span', { class: 'buyuk-yuzde' }, el('span', { text: String(Math.round(oran(k) * 100)) }), el('small', { text: '%' })),
      el('span', { class: 'cubuk', style: { '--oran': String(oran(k)) } }, el('i')),
      kalan.length
        ? el('span', { class: 'siradaki' },
          el('span', { class: 'mono soluk', text: 'Sıradaki' }),
          ...kalan.slice(0, 3).map((x) => el('span', { class: `siradaki-konu${durum(x) === 'yarim' ? ' yarim' : ''}`, text: x.ad })))
        : el('span', { class: 'mono', text: 'Hepsi bitti.' }),
      tekrar ? el('span', { class: 'mono tekrar-isaret', text: `${tekrar} konu tekrar bekliyor` }) : null);
  },

  kur(govde, k, ctx) {
    let filtre = sessionStorage.getItem(`tezgah:filtre:${k.id}`) || 'tumu';

    const yuzde = el('span');
    const ozetYazi = el('span', { class: 'mono soluk' });
    const cubuk = el('span', { class: 'cubuk' }, el('i'));
    const liste = el('ol', { class: 'konu-liste', 'aria-label': 'Konular' });
    const girdi = el('textarea', {
      class: 'girdi konu-girdi', id: 'yeni-konu', rows: 1,
      placeholder: window.matchMedia('(max-width: 640px)').matches
        ? 'Ör. Laplace dönüşümü'
        : 'Ör. Laplace dönüşümü (birden çok satır yapıştırabilirsin)',
    });
    const bos = el('div', { class: 'bos konu-bos' },
      el('strong', { text: 'Henüz konu yok' }),
      el('span', { text: 'Müfredatı satır satır yapıştır; her satır bir konu olur.' }));

    const kaydet = geciktir(async () => {
      try {
        // Yanıt yerel listeye yazılmaz: kayıt sürerken yapılan değişiklikleri ezerdi
        // ve satırların tuttuğu konu nesneleri bayatlardı. Odak dakikası odak yanıtından gelir.
        await api.konular(k.id, k.konular);
      } catch (h) {
        hataBildir(h);
      }
    }, 300);

    function ozetCiz() {
      const toplam = k.konular.length;
      const s = sayim(k.konular);
      const tekrar = k.konular.filter((x) => tekrarBekliyor(x)).length;
      yuzde.textContent = String(Math.round(oran(k) * 100));
      ozetYazi.textContent = toplam
        ? [`${s.bitti} / ${toplam} tamamlandı`, s.yarim && `${s.yarim} yarım`, `${s.yok} başlanmadı`].filter(Boolean).join(' · ')
        : 'Liste boş';
      cubuk.style.setProperty('--oran', String(oran(k)));
      tekrarEtiketi.textContent = tekrar ? `Tekrar ${tekrar}` : 'Tekrar';
      odakDugme.disabled = !siradaki(k);
    }

    /** Ekranda görünen (süzgeçten geçen) listede bir üstteki/alttaki konu. */
    function komsu(konu, yon) {
      const satir = liste.querySelector(`[data-id="${konu.id}"]`);
      const id = (yon < 0 ? satir?.previousElementSibling : satir?.nextElementSibling)?.dataset.id;
      return id ? k.konular.find((x) => x.id === id) : null;
    }

    function tasi(konu, yon) {
      const diger = komsu(konu, yon);
      if (!diger) return;
      const a = k.konular.findIndex((x) => x.id === konu.id);
      const b = k.konular.findIndex((x) => x.id === diger.id);
      if (a < 0 || b < 0) return;
      [k.konular[a], k.konular[b]] = [k.konular[b], k.konular[a]];
      listeCiz();
      kaydet();
    }

    function satirKur(konu) {
      const d = durum(konu);
      const ad = el('span', { class: 'konu-ad', text: konu.ad, lang: 'tr' });
      const kutucuk = el('button', {
        class: 'kutucuk', type: 'button', role: 'checkbox', 'aria-checked': ARIA[d],
        'aria-label': `${konu.ad}: ${DURUM_ADI[d]}`,
        title: 'Bir kez: çalışılıyor · iki kez: bitti',
        on: { click: () => degistir(konu) },
      }, ikon('tik'));
      const bekliyor = tekrarBekliyor(konu);
      const bilgi = el('span', { class: 'konu-bilgi mono' },
        konu.baglar?.length
          ? el('button', {
            class: 'baglanti-isaret', type: 'button', title: 'Bağlı ögeleri aç',
            'aria-label': `${konu.ad}: ${konu.baglar.length} bağlantı`, on: { click: () => baglantilar(konu) },
          }, ikon('ata'), String(konu.baglar.length))
          : null,
        konu.odak_dk ? el('span', { class: 'soluk', text: `${konu.odak_dk} dk` }) : null,
        bekliyor
          ? el('button', {
            class: 'tekrar-dugme', type: 'button',
            title: `${(konu.tekrar || 0) + 1}. tekrar (${TEKRAR_ARALIK.length} tekrarın)`,
            'aria-label': `${konu.ad}: tekrar ettim`,
            on: { click: () => tekrarlandi(konu) },
          }, ikon('tekrar'), 'Tekrar ettim')
          : null);
      // Dar ekranda dört ayrı simge yerine tek menü; sürükleme dokunmatikte çalışmadığı için taşıma da burada.
      const menuDugme = el('button', {
        class: 'ikon-dugme konu-menu', type: 'button', 'aria-label': `${konu.ad} için seçenekler`, 'aria-haspopup': 'menu',
        on: {
          click: () => menuAc(menuDugme, [
            ...(d !== 'bitti' ? [{ ad: 'Odaklan', fn: () => odaklan(konu) }] : []),
            { ad: 'Adını düzenle', fn: () => duzenle(konu, ad) },
            { ad: 'Bağlantılar', fn: () => baglantilar(konu) },
            ...(komsu(konu, -1) ? [{ ad: 'Yukarı taşı', fn: () => tasi(konu, -1) }] : []),
            ...(komsu(konu, 1) ? [{ ad: 'Aşağı taşı', fn: () => tasi(konu, 1) }] : []),
            { ad: 'Sil', fn: () => sil(konu) },
          ]),
        },
      }, ikon('menu'));
      const satir = el('li', { class: `konu ${d}${bekliyor ? ' tekrar-bekliyor' : ''}`, draggable: true, dataset: { id: konu.id } },
        el('span', { class: 'tutamak', 'aria-hidden': 'true', title: 'Sürükle' }, ikon('tutamak')),
        kutucuk, ad, bilgi,
        el('span', { class: 'konu-eylem' },
          d !== 'bitti'
            ? el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': `${konu.ad} üzerine odaklan`, title: 'Odaklan', on: { click: () => odaklan(konu) } }, ikon('odak'))
            : null,
          el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': `${konu.ad} bağlantıları`, title: 'Bağlantılar', on: { click: () => baglantilar(konu) } }, ikon('ata')),
          el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': `${konu.ad} adını düzenle`, title: 'Düzenle', on: { click: () => duzenle(konu, ad) } }, ikon('kalem')),
          el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': `${konu.ad} sil`, title: 'Sil', on: { click: () => sil(konu) } }, ikon('sil'))),
        menuDugme);
      ad.addEventListener('dblclick', () => duzenle(konu, ad));
      return satir;
    }

    function listeCiz() {
      const uyar = {
        kalan: (x) => durum(x) !== 'bitti',
        biten: (x) => durum(x) === 'bitti',
        tekrar: (x) => tekrarBekliyor(x),
      }[filtre] || (() => true);
      const gorunen = k.konular.filter(uyar);
      liste.replaceChildren(...gorunen.map(satirKur));
      bos.hidden = k.konular.length > 0;
      ozetCiz();
    }

    function satiriYenile(konu) {
      const eski = liste.querySelector(`[data-id="${konu.id}"]`);
      if (!eski) return null;
      const yeni = satirKur(konu);
      yeni.classList.add('yerinde'); // yeniden belirme animasyonu oynamasın
      eski.replaceWith(yeni);
      return yeni;
    }

    function degistir(konu) {
      durumAyarla(konu, sonrakiDurum(konu));
      const satir = satiriYenile(konu);
      const kutucuk = satir?.querySelector('.kutucuk');
      if (kutucuk) {
        kutucuk.focus({ preventScroll: true });
        kutucuk.animate([{ transform: 'scale(.82)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'cubic-bezier(.2,.7,.2,1)' });
      }
      if (filtre !== 'tumu') setTimeout(listeCiz, 260);
      ozetCiz();
      kaydet();
    }

    function tekrarlandi(konu) {
      const onceki = { tekrar: konu.tekrar, son_tekrar: konu.son_tekrar };
      tekrarEt(konu);
      if (filtre === 'tekrar') listeCiz();
      else satiriYenile(konu);
      ozetCiz();
      kaydet();
      const kalan = TEKRAR_ARALIK.length - konu.tekrar;
      bildir(kalan ? `Sonraki tekrar ${TEKRAR_ARALIK[konu.tekrar]} gün sonra` : `“${konu.ad}” tekrarları tamamlandı`, {
        eylem: { ad: 'Geri al', fn: () => { Object.assign(konu, onceki); listeCiz(); kaydet(); } },
      });
    }

    function baglantilar(konu) {
      baglantiPenceresi({ klasor: k, konu, ctx, degisti: () => { satiriYenile(konu); kaydet(); } });
    }

    function odaklan(konu) {
      odakAc({
        klasorId: k.id,
        konu,
        bitince: ({ sonuc, konuBitti }) => {
          if (sonuc?.odak_dk) konu.odak_dk = sonuc.odak_dk;
          if (konuBitti) durumAyarla(konu, 'bitti');
          else if (durum(konu) === 'yok') durumAyarla(konu, 'yarim');
          listeCiz();
          kaydet();
        },
      });
    }

    function duzenle(konu, adEl) {
      const alan = el('input', { class: 'girdi konu-duzen', value: konu.ad, maxlength: 300, 'aria-label': 'Konu adı' });
      adEl.replaceWith(alan);
      alan.focus();
      alan.select();
      let bitti = false;
      const tamamla = (kaydetsin) => {
        if (bitti) return;
        bitti = true;
        const yeni = alan.value.trim();
        if (kaydetsin && yeni && yeni !== konu.ad) {
          konu.ad = yeni;
          kaydet();
        }
        listeCiz();
      };
      alan.addEventListener('keydown', (olay) => {
        if (olay.key === 'Enter') tamamla(true);
        if (olay.key === 'Escape') { olay.stopPropagation(); tamamla(false); }
      });
      alan.addEventListener('blur', () => tamamla(true));
    }

    function sil(konu) {
      const sira = k.konular.indexOf(konu);
      k.konular.splice(sira, 1);
      listeCiz();
      kaydet();
      bildir(`“${konu.ad}” silindi`, {
        eylem: { ad: 'Geri al', fn: () => { k.konular.splice(sira, 0, konu); listeCiz(); kaydet(); } },
      });
    }

    function ekle() {
      const satirlar = girdi.value.split('\n').map((s) => s.replace(/^\s*([-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean);
      if (!satirlar.length) return;
      k.konular.push(...satirlar.map((ad) => ({ id: kimlik(), ad: ad.slice(0, 300), durum: 'yok', bitti: false, bitis: null })));
      girdi.value = '';
      girdi.style.height = '';
      if (filtre === 'biten') {
        filtre = 'tumu';
        secici.querySelector('input[value="tumu"]').checked = true;
      }
      listeCiz();
      liste.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      kaydet();
    }

    girdi.addEventListener('keydown', (olay) => {
      if (olay.key === 'Enter' && !olay.shiftKey) {
        olay.preventDefault();
        ekle();
      }
    });
    girdi.addEventListener('input', () => {
      girdi.style.height = 'auto';
      girdi.style.height = `${Math.min(girdi.scrollHeight + 2, 220)}px`;
    });

    // sürükleyerek sırala
    let suruklenen = null;
    liste.addEventListener('dragstart', (olay) => {
      const satir = olay.target.closest('.konu');
      if (!satir || yaziAlanindaMi()) return;
      suruklenen = satir.dataset.id;
      olay.dataTransfer.effectAllowed = 'move';
      olay.dataTransfer.setData('text/x-tezgah-konu', suruklenen);
      requestAnimationFrame(() => satir.classList.add('suruklenen'));
    });
    liste.addEventListener('dragover', (olay) => {
      if (!suruklenen) return;
      const hedef = olay.target.closest('.konu');
      if (!hedef || hedef.dataset.id === suruklenen) return;
      olay.preventDefault();
      const r = hedef.getBoundingClientRect();
      const kaynak = liste.querySelector(`[data-id="${suruklenen}"]`);
      if (olay.clientY < r.top + r.height / 2) hedef.before(kaynak);
      else hedef.after(kaynak);
    });
    liste.addEventListener('dragend', () => {
      if (!suruklenen) return;
      liste.querySelector('.suruklenen')?.classList.remove('suruklenen');
      suruklenen = null;
      const sira = [...liste.children].map((s) => s.dataset.id);
      const gorunen = new Set(sira);
      const yerler = k.konular.map((x, i) => (gorunen.has(x.id) ? i : -1)).filter((i) => i >= 0);
      const harita = new Map(k.konular.map((x) => [x.id, x]));
      yerler.forEach((yer, i) => { k.konular[yer] = harita.get(sira[i]); });
      kaydet();
    });

    const tekrarEtiketi = el('label', { for: 'filtre-tekrar', text: 'Tekrar' });
    const secici = el('div', { class: 'secici', role: 'radiogroup', 'aria-label': 'Göster' },
      [['tumu', 'Tümü'], ['kalan', 'Kalan'], ['biten', 'Biten'], ['tekrar', 'Tekrar']].flatMap(([deger, etiket]) => [
        el('input', {
          type: 'radio', name: 'konu-filtre', id: `filtre-${deger}`, value: deger, checked: deger === filtre,
          on: { change: () => { filtre = deger; sessionStorage.setItem(`tezgah:filtre:${k.id}`, filtre); listeCiz(); } },
        }),
        deger === 'tekrar' ? tekrarEtiketi : el('label', { for: `filtre-${deger}`, text: etiket }),
      ]));
    const odakDugme = el('button', {
      class: 'dugme odak-dugme', type: 'button', title: 'Sıradaki konu üzerine odaklan',
      on: { click: () => { const konu = siradaki(k); if (konu) odaklan(konu); } },
    }, ikon('odak'), 'Odaklan');
    ctx.ustSag.append(secici);

    govde.append(
      el('aside', { class: 'konu-ozet' },
        el('div', { class: 'buyuk-yuzde dev' }, yuzde, el('small', { text: '%' })),
        cubuk, ozetYazi, odakDugme,
        el('p', { class: 'mono soluk konu-ipucu', text: 'Kutucuk: bir kez çalışılıyor, iki kez bitti. Biten konu 1, 3, 7 ve 21 gün sonra tekrara gelir.' })),
      el('div', { class: 'konu-alan' },
        el('div', { class: 'alan konu-ekle' },
          el('label', { for: 'yeni-konu', text: 'Yeni konu' }),
          el('div', { class: 'konu-ekle-satir' }, girdi,
            el('button', { class: 'dugme dugme-birincil', type: 'button', on: { click: ekle } }, ikon('arti'), 'Ekle'))),
        bos, liste));

    listeCiz();
    return {
      odak: () => (k.konular.length ? liste.querySelector('.kutucuk') : girdi)?.focus({ preventScroll: true }),
      yenile: () => {
        if (liste.querySelector('.konu-duzen')) return;
        listeCiz();
      },
      yik: () => kaydet.hemen(),
    };
  },
};
