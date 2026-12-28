// Takvim: içinde bulunulan ayın gün gün takibi. Bütün klasörlerden sınavlar, hatırlatmalar,
// tekrar vakti gelen konular, biten konular ve odak dakikaları tek bir ızgarada.
// Günün rengi o gün çalışılan süreyle griden koyulaşır (siyah-beyaz arası tek ton).
// Sağdaki sütun seçili günün ayrıntısını gösterir; oradan hatırlatma da eklenir.

import { aboneAc } from '../abone.js';
import { api } from '../api.js';
import { bildirimPenceresi } from '../bildirim.js';
import { bildir, el, hataBildir, ikon, ikonDugme, menuAc } from '../ortak.js';
import {
  AYLAR, GUNLER, GUNLER_KISA, ayIzgarasi, gunOku, haftaGunu, isoGun, saatSecici,
} from '../tarihsecici.js';
import { haftalikOzet } from '../takvim-istatistik.js';
import { temaSinifi } from '../tema.js';
import { uzakMi, yerelMi } from '../uzak.js';
import { yineleEtiketi } from '../yinele.js';

const TAM_ODAK_DK = 180; // bu kadar çalışılan gün en koyu tonu alır

const saatYaz = (zaman) => zaman.slice(11, 16).replace(':', '.');

/** Kart tarihlerinin adı: ders kartında "Sınav", proje/kişisel kartta "Teslim", karışıksa ikisi. */
function tarihAdi(liste) {
  const ders = liste.some((s) => !s.tur || s.tur === 'ders');
  const teslim = liste.some((s) => s.tur && s.tur !== 'ders');
  return ders && teslim ? 'Sınav ve teslim' : teslim ? 'Teslim' : 'Sınav';
}

export async function takvimGorunum(ctx) {
  const bugun = isoGun(new Date());
  let gorunen = new Date();
  gorunen = new Date(gorunen.getFullYear(), gorunen.getMonth(), 1);
  let secili = bugun;
  let veri = { gunler: {} };
  let istatistikGunler = {};
  let klasorler = [];

  const ayYazi = el('span', { class: 'mono soluk' });
  const haftaSerit = el('section', { class: 'takvim-hafta', 'aria-label': 'Son 7 gün özeti' });
  const ayOzet = el('p', { class: 'mono soluk takvim-ozet' });
  const izgara = el('div', { class: 'takvim-izgara', role: 'grid', 'aria-label': 'Ay' });
  const ayrinti = el('aside', { class: 'takvim-ayrinti', 'aria-live': 'polite' });

  const kok = el('section', { class: `gorunum takvim ${temaSinifi()}`, 'aria-label': 'Takvim' },
    el('header', { class: 'ust' },
      el('button', {
        class: 'geri', type: 'button', 'aria-label': 'Ana ekrana dön', title: 'Geri (Esc)',
        on: { click: () => ctx.geri() },
      }, ikon('geri')),
      el('div', { class: 'baslik-grup' }, el('h1', { text: 'Takvim' }), ayYazi),
      el('div', { class: 'ust-sag' },
        ikonDugme('ara', 'Ara (Ctrl+K)', () => ctx.ara()),
        yerelMi() && el('button', {
          class: 'dugme abone-dugme', type: 'button', title: 'Takvim uygulamana abone ol (.ics)', 'aria-label': 'Takvime aktar',
          on: { click: () => aboneAc() },
        }, ikon('disari'), el('span', { class: 'abone-etiket', text: 'Takvime aktar' })),
        uzakMi() && el('button', {
          class: 'dugme abone-dugme', type: 'button', title: 'Telefona bildirim', 'aria-label': 'Telefona bildirim',
          on: { click: () => bildirimPenceresi().catch(hataBildir) },
        }, ikon('zil'), el('span', { class: 'abone-etiket', text: 'Bildirim' })),
        ikonDugme('sol', 'Önceki ay', () => ayaGit(-1)),
        el('button', { class: 'dugme', type: 'button', text: 'Bugün', on: { click: bugune } }),
        ikonDugme('sag', 'Sonraki ay', () => ayaGit(1)))),
    el('div', { class: 'takvim-govde' },
      el('div', { class: 'takvim-ay' },
        haftaSerit,
        ayOzet,
        el('div', { class: 'takvim-gunadlari', 'aria-hidden': 'true' }, GUNLER_KISA.map((g) => el('span', { text: g }))),
        izgara),
      ayrinti));

  // ------------------------------------------------------------- veri
  async function yukle() {
    const gunler = ayIzgarasi(gorunen.getFullYear(), gorunen.getMonth());
    const dBugun = gunOku(bugun);
    const bas30 = isoGun(new Date(dBugun.getFullYear(), dBugun.getMonth(), dBugun.getDate() - 30));
    const [takvim, son30, liste] = await Promise.all([
      api.takvim(isoGun(gunler[0]), isoGun(gunler[41])),
      api.takvim(bas30, bugun),
      api.klasorler(),
    ]);
    veri = takvim;
    istatistikGunler = son30.gunler || {};
    klasorler = liste.klasorler;
  }

  const gunVerisi = (iso) => veri.gunler[iso] || { sinav: [], hatirlatma: [], tekrar: [], biten: [], odak: {}, odak_dk: 0, not: '', gorev: [] };

  // ------------------------------------------------------------- ızgara
  function hucre(d) {
    const iso = isoGun(d);
    const g = gunVerisi(iso);
    const acikHatirlatma = g.hatirlatma.filter((h) => !h.bitti);
    const gorevler = g.gorev || [];
    const bitenGorev = gorevler.filter((x) => x.bitti).length;
    const gunNotu = String(g.not || '').trim();
    const satirlar = [
      ...g.sinav.map((s) => el('span', { class: 'tg-sinav', text: `${tarihAdi([s])} · ${s.klasor}` })),
      gunNotu ? el('span', { class: 'tg-not', text: `✎ ${gunNotu.split(/\r?\n/)[0].slice(0, 32)}` }) : null,
      gorevler.length ? el('span', { class: 'tg-gorev', text: `☑ ${bitenGorev}/${gorevler.length} görev` }) : null,
      ...acikHatirlatma.slice(0, 2).map((h) => el('span', { text: `${saatYaz(h.zaman)} ${h.metin}` })),
      acikHatirlatma.length > 2 ? el('span', { class: 'soluk', text: `+${acikHatirlatma.length - 2} hatırlatma` }) : null,
      g.tekrar.length ? el('span', { text: `${g.tekrar.length} tekrar` }) : null,
      g.biten.length ? el('span', { class: 'soluk', text: `${g.biten.length} konu bitti` }) : null,
    ];
    const etiket = [
      `${d.getDate()} ${AYLAR[d.getMonth()]}, ${GUNLER[haftaGunu(d)]}`,
      gunNotu && 'günlük not var',
      gorevler.length && `${bitenGorev}/${gorevler.length} görev`,
      g.sinav.length && `${g.sinav.length} ${tarihAdi(g.sinav).toLocaleLowerCase('tr-TR')}`,
      acikHatirlatma.length && `${acikHatirlatma.length} hatırlatma`,
      g.tekrar.length && `${g.tekrar.length} tekrar`,
      g.odak_dk && `${g.odak_dk} dakika çalışıldı`,
    ].filter(Boolean).join(', ');
    return el('button', {
      class: [
        'takvim-gun',
        d.getMonth() !== gorunen.getMonth() && 'baska-ay',
        iso === bugun && 'bugun',
        iso === secili && 'secili',
        g.sinav.length && 'sinavli',
        satirlar.some(Boolean) && 'dolu',
      ].filter(Boolean).join(' '),
      type: 'button', role: 'gridcell', tabindex: iso === secili ? '0' : '-1',
      'aria-selected': String(iso === secili), 'aria-label': etiket, dataset: { gun: iso },
      style: { '--yogunluk': String(Math.min(1, g.odak_dk / TAM_ODAK_DK)) },
      on: { click: () => sec(iso) },
    },
    el('span', { class: 'tg-ust' },
      el('span', { class: 'tg-no', text: String(d.getDate()) }),
      g.odak_dk ? el('span', { class: 'tg-odak mono', text: `${g.odak_dk} dk` }) : null),
    el('span', { class: 'tg-isaretler' }, satirlar));
  }

  function ayOzetiYaz() {
    const ay = gorunen.getMonth();
    const buAy = Object.entries(veri.gunler).filter(([iso]) => gunOku(iso).getMonth() === ay).map(([, g]) => g);
    const topla = (fn) => buAy.reduce((t, g) => t + fn(g), 0);
    const parcalar = [
      `${topla((g) => g.biten.length)} konu bitti`,
      `${topla((g) => g.odak_dk)} dk odak`,
      topla((g) => g.sinav.length) && `${topla((g) => g.sinav.length)} ${tarihAdi(buAy.flatMap((g) => g.sinav)).toLocaleLowerCase('tr-TR')}`,
      topla((g) => g.hatirlatma.filter((h) => !h.bitti).length) && `${topla((g) => g.hatirlatma.filter((h) => !h.bitti).length)} açık hatırlatma`,
    ].filter(Boolean);
    ayOzet.textContent = `${AYLAR[ay]} ${gorunen.getFullYear()}: ${parcalar.join(' · ')}`;
  }

  function haftaCiz() {
    const o = haftalikOzet(istatistikGunler, bugun, klasorler);
    const metinler = [
      `Son 7 gün: ${o.toplamDk} dk odak`,
      `${o.toplamBiten} konu`,
      o.seri ? `${o.seri} gün seri` : null,
    ].filter(Boolean);
    const cubuklar = el('div', { class: 'th-cubuklar', role: 'img', 'aria-label': metinler.join(', ') },
      ...o.gunler7.map((g) => el('button', {
        class: `th-gun${g.bugun ? ' bugun' : ''}${g.odakDk || g.biten ? ' dolu' : ''}`,
        type: 'button',
        title: `${g.iso}: ${g.odakDk} dk odak${g.biten ? `, ${g.biten} konu` : ''}`,
        on: { click: () => sec(g.iso) },
      },
      el('span', { class: 'th-sutun' }, el('i', { style: { '--h': String(g.oran) } })),
      el('span', { class: 'th-etiket mono', text: g.kisaGun }))));
    const dersler = o.enCok.length
      ? el('div', { class: 'th-dersler mono soluk' },
        ...o.enCok.map((d) => el('span', { class: 'th-ders', text: `${d.ad} ${d.dk} dk` })))
      : null;
    haftaSerit.replaceChildren(
      el('div', { class: 'th-sol' },
        el('span', { class: 'th-ozet mono', text: metinler.join(' · ') }),
        dersler),
      cubuklar);
  }

  function izgaraCiz(odaklan = false) {
    const gunler = ayIzgarasi(gorunen.getFullYear(), gorunen.getMonth());
    ayYazi.textContent = `${AYLAR[gorunen.getMonth()]} ${gorunen.getFullYear()}`;
    // Ayın sığdığı kadar hafta (4-6): tamamı sonraki aya düşen satır çizilmez.
    const sonGun = new Date(gorunen.getFullYear(), gorunen.getMonth() + 1, 0).getDate();
    const hafta = Math.ceil((haftaGunu(gorunen) + sonGun) / 7);
    const satirlar = [];
    for (let h = 0; h < hafta; h += 1) {
      satirlar.push(el('div', { class: 'takvim-satir', role: 'row' }, gunler.slice(h * 7, h * 7 + 7).map(hucre)));
    }
    izgara.style.setProperty('--hafta', String(hafta));
    izgara.replaceChildren(...satirlar);
    haftaCiz();
    ayOzetiYaz();
    if (odaklan) izgara.querySelector(`[data-gun="${secili}"]`)?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ ayrıntı
  function bolum(baslik, ogeler) {
    if (!ogeler.length) return null;
    return el('section', { class: 'ta-bolum' }, el('h3', { class: 'mono soluk', text: baslik }), el('ul', {}, ogeler));
  }

  const klasoreGit = (kid) => ctx.git({ seviye: 1, klasor: kid });
  const klasorBag = (kid, ad) => el('button', { class: 'ta-klasor mono', type: 'button', text: ad, on: { click: () => klasoreGit(kid) } });

  function ayrintiCiz() {
    const d = gunOku(secili);
    const g = gunVerisi(secili);
    const fark = Math.round((d - gunOku(bugun)) / 86400000);
    const goreli = { 0: 'Bugün', 1: 'Yarın', '-1': 'Dün' }[fark] || (fark > 0 ? `${fark} gün sonra` : `${-fark} gün önce`);

    const hatirlatmalar = g.hatirlatma.map((h) => {
      if (h.yinele && !h.bitti) { // yinelenen hatırlatma bu gün için "yapıldı" olmaz; klasör panelinden sıradakine geçirilir
        return el('li', { class: 'ta-satir' },
          el('span', { class: 'ta-yinele', role: 'img', 'aria-label': `Yinelenir: ${yineleEtiketi(h.yinele)}`, title: yineleEtiketi(h.yinele) }, ikon('tekrar')),
          el('span', { class: 'ta-metin' }, el('span', { class: 'mono', text: saatYaz(h.zaman) }), ' ', h.metin),
          klasorBag(h.kid, h.klasor));
      }
      const kutucuk = el('button', {
        class: 'kutucuk', type: 'button', role: 'checkbox', 'aria-checked': String(Boolean(h.bitti)),
        'aria-label': `${h.metin}: ${h.bitti ? 'yapıldı' : 'yapılmadı'}`,
        on: {
          click: async () => {
            try {
              await api.hatirlatmaBitti(h.kid, h.id, !h.bitti);
              h.bitti = !h.bitti;
              izgaraCiz();
              ayrintiCiz();
            } catch (hata) {
              hataBildir(hata);
            }
          },
        },
      }, ikon('tik'));
      return el('li', { class: `ta-satir${h.bitti ? ' bitti' : ''}` },
        kutucuk,
        el('span', { class: 'ta-metin' }, el('span', { class: 'mono', text: saatYaz(h.zaman) }), ' ', h.metin),
        klasorBag(h.kid, h.klasor));
    });

    const odakSatirlari = Object.entries(g.odak).map(([kid, dk]) => {
      const ad = klasorler.find((k) => k.id === kid)?.ad || 'Klasör';
      return el('li', { class: 'ta-satir' }, el('span', { class: 'ta-metin', text: `${dk} dakika` }), klasorBag(kid, ad));
    });

    // Günlük Ajanda Notu (otomatik + anında kaydetme)
    const kayitliGun = () => {
      if (!veri.gunler[secili]) veri.gunler[secili] = { sinav: [], hatirlatma: [], tekrar: [], biten: [], odak: {}, odak_dk: 0, not: '', gorev: [] };
      return veri.gunler[secili];
    };
    const notDurum = el('span', { class: 'mono soluk ta-not-durum' });
    const notAlani = el('textarea', {
      class: 'girdi ta-not-alan',
      rows: 3,
      maxlength: 12000,
      placeholder: `${d.getDate()} ${AYLAR[d.getMonth()]} için günlük notun, planın veya düşüncelerin…`,
      'aria-label': 'Günlük ajanda notu',
    });
    notAlani.value = g.not || '';
    const notBoyutla = () => {
      notAlani.style.height = 'auto';
      notAlani.style.height = `${Math.max(82, Math.min(notAlani.scrollHeight + 4, 260))}px`;
    };
    let notZaman = null;
    const gunNotKaydet = async (sessiz = true) => {
      clearTimeout(notZaman);
      const hedefGun = secili;
      const yeniMetin = notAlani.value;
      notDurum.textContent = 'Kaydediliyor…';
      try {
        const s = await api.ajandaKaydet(hedefGun, { not: yeniMetin });
        const kayit = veri.gunler[hedefGun] || kayitliGun();
        kayit.not = s.not ?? yeniMetin;
        notDurum.textContent = 'Kaydedildi';
        izgaraCiz();
        if (!sessiz) bildir('Günlük not kaydedildi');
      } catch (hata) {
        notDurum.textContent = 'Kaydedilemedi';
        hataBildir(hata);
      }
    };
    notAlani.addEventListener('input', () => {
      notBoyutla();
      notDurum.textContent = 'Değiştirildi…';
      clearTimeout(notZaman);
      notZaman = setTimeout(() => gunNotKaydet(true), 650);
    });
    notAlani.addEventListener('keydown', (olay) => {
      if ((olay.ctrlKey || olay.metaKey) && olay.key === 'Enter') {
        olay.preventDefault();
        gunNotKaydet(false);
      }
    });
    requestAnimationFrame(notBoyutla);
    const notBolumu = el('section', { class: 'ta-bolum ta-ajanda-not' },
      el('div', { class: 'ta-bolum-ust' },
        el('h3', { class: 'mono soluk', text: 'Günlük not (Ajanda)' }),
        notDurum,
        el('button', { class: 'ta-kucuk-dugme mono', type: 'button', text: 'Kaydet', on: { click: () => gunNotKaydet(false) } })),
      notAlani);

    // Günlük Görevler (yapılacaklar listesi)
    const gorevListesi = [...(g.gorev || [])];
    const gorevKaydet = async (yeniListe) => {
      const hedefGun = secili;
      try {
        const s = await api.ajandaKaydet(hedefGun, { gorevler: yeniListe });
        const kayit = veri.gunler[hedefGun] || kayitliGun();
        kayit.gorev = s.gorevler || yeniListe;
        izgaraCiz();
        ayrintiCiz();
      } catch (hata) {
        hataBildir(hata);
      }
    };
    const gorevSatirlari = gorevListesi.map((grv, idx) => {
      const kutucuk = el('button', {
        class: 'kutucuk', type: 'button', role: 'checkbox', 'aria-checked': String(Boolean(grv.bitti)),
        'aria-label': `${grv.metin}: ${grv.bitti ? 'tamamlandı' : 'yapılacak'}`,
        on: {
          click: () => {
            const guncel = gorevListesi.map((x, i) => (i === idx ? { ...x, bitti: !x.bitti } : x));
            gorevKaydet(guncel);
          },
        },
      }, ikon('tik'));
      const silDugme = el('button', {
        class: 'ta-gorev-sil', type: 'button', title: 'Görevi sil', 'aria-label': `${grv.metin} görevini sil`,
        on: { click: () => gorevKaydet(gorevListesi.filter((_, i) => i !== idx)) },
      }, ikon('kapat'));
      return el('li', { class: `ta-satir${grv.bitti ? ' bitti' : ''}` },
        kutucuk,
        el('span', { class: 'ta-metin', text: grv.metin }),
        silDugme);
    });
    const gorevGirdi = el('input', {
      class: 'girdi ta-gorev-girdi', id: 'takvim-gorev', maxlength: 300, autocomplete: 'off',
      placeholder: 'Bu güne görev ekle…', 'aria-label': 'Günlük görev ekle',
    });
    const gorevEkle = () => {
      const metin = gorevGirdi.value.trim();
      if (!metin) { gorevGirdi.focus(); return; }
      gorevGirdi.value = '';
      gorevKaydet([...gorevListesi, { metin, bitti: false }]);
    };
    gorevGirdi.addEventListener('keydown', (olay) => {
      if (olay.key === 'Enter') { olay.preventDefault(); gorevEkle(); }
    });
    const gorevBolumu = el('section', { class: 'ta-bolum ta-ajanda-gorev' },
      el('h3', { class: 'mono soluk', text: `Günlük görevler${gorevListesi.length ? ` (${gorevListesi.filter((x) => x.bitti).length}/${gorevListesi.length})` : ''}` }),
      gorevSatirlari.length ? el('ul', {}, gorevSatirlari) : null,
      el('div', { class: 'ta-gorev-ekle' },
        gorevGirdi,
        el('button', { class: 'dugme', type: 'button', text: 'Ekle', on: { click: gorevEkle } })));

    const gunAdim = (farkGun) => {
      const hedef = new Date(d.getFullYear(), d.getMonth(), d.getDate() + farkGun);
      sec(isoGun(hedef));
    };

    ayrinti.replaceChildren(...[
      el('div', { class: 'ta-baslik' },
        el('div', { class: 'ta-baslik-satir' },
          el('h2', { text: `${d.getDate()} ${AYLAR[d.getMonth()]}` }),
          el('div', { class: 'ta-gun-gezin' },
            ikonDugme('sol', 'Önceki gün', () => gunAdim(-1)),
            ikonDugme('sag', 'Sonraki gün', () => gunAdim(1)))),
        el('span', { class: 'mono soluk', text: `${GUNLER[haftaGunu(d)]} · ${goreli}` })),
      notBolumu,
      gorevBolumu,
      bolum(tarihAdi(g.sinav), g.sinav.map((s) => el('li', { class: 'ta-satir ta-sinav' }, el('span', { class: 'ta-metin', text: s.klasor }), klasorBag(s.kid, 'Aç')))),
      bolum('Hatırlatmalar', hatirlatmalar),
      bolum('Tekrar', g.tekrar.map((t) => el('li', { class: 'ta-satir ta-tekrar' },
        el('span', { class: 'ta-metin', title: t.konu, text: t.konu + (t.gecikti ? ' · gecikti' : '') }),
        el('button', {
          class: 'ta-klasor mono', type: 'button', text: t.klasor,
          on: { click: () => ctx.git({ seviye: 2, klasor: t.kid, panel: 'konular' }) },
        })))),
      bolum('Biten konular', g.biten.map((b) => el('li', { class: 'ta-satir' }, el('span', { class: 'ta-metin', text: b.konu }), klasorBag(b.kid, b.klasor)))),
      bolum('Odak', odakSatirlari),
      ekleFormu(),
    ].filter(Boolean));
  }

  // Hatırlatma ekleme: klasör seçimi uygulamanın kendi menüsüyle.
  let formKlasoru = null;
  function ekleFormu() {
    if (!klasorler.length) return el('p', { class: 'soluk ta-bos', text: 'Hatırlatma eklemek için önce bir klasör aç.' });
    if (!klasorler.some((k) => k.id === formKlasoru)) formKlasoru = klasorler[0].id;
    const metin = el('input', { class: 'girdi', id: 'takvim-metin', maxlength: 300, autocomplete: 'off', placeholder: 'Ne hatırlatılsın?' });
    const saat = saatSecici({ id: 'takvim-saat', deger: '09:00' });
    const secim = el('button', {
      class: 'girdi ta-klasor-sec', type: 'button', 'aria-haspopup': 'menu',
      text: klasorler.find((k) => k.id === formKlasoru).ad,
      on: {
        click: () => menuAc(secim, klasorler.map((k) => ({
          ad: k.ad,
          fn: () => { formKlasoru = k.id; secim.textContent = k.ad; },
        }))),
      },
    });
    async function ekle() {
      const yazi = metin.value.trim();
      if (!yazi) { metin.focus(); return; }
      try {
        await api.hatirlatmaEkle(formKlasoru, yazi, `${secili}T${saat.deger}`);
        bildir(`${gunOku(secili).getDate()} ${AYLAR[gunOku(secili).getMonth()]} ${saat.deger.replace(':', '.')} için kuruldu`);
        await yukle();
        izgaraCiz();
        ayrintiCiz();
        ayrinti.querySelector('#takvim-metin')?.focus();
      } catch (hata) {
        hataBildir(hata);
      }
    }
    [metin, saat.el].forEach((alan) => alan.addEventListener('keydown', (olay) => {
      if (olay.key === 'Enter') { olay.preventDefault(); ekle(); }
    }));
    return el('section', { class: 'ta-bolum ta-ekle' },
      el('h3', { class: 'mono soluk', text: 'Bu güne hatırlatma' }),
      metin,
      el('div', { class: 'ta-ekle-satir' },
        secim, saat.el,
        el('button', { class: 'dugme dugme-birincil', type: 'button', on: { click: ekle } }, ikon('zil'), 'Kur')));
  }

  // ------------------------------------------------------------ gezinme
  function sec(iso, odaklan = false) {
    const d = gunOku(iso);
    const ayDegisti = d.getMonth() !== gorunen.getMonth() || d.getFullYear() !== gorunen.getFullYear();
    secili = iso;
    if (ayDegisti) {
      gorunen = new Date(d.getFullYear(), d.getMonth(), 1);
      ayiYenile(true);
      return;
    }
    izgara.querySelectorAll('.takvim-gun').forEach((h) => {
      const bu = h.dataset.gun === iso;
      h.classList.toggle('secili', bu);
      h.setAttribute('aria-selected', String(bu));
      h.tabIndex = bu ? 0 : -1;
    });
    if (odaklan) izgara.querySelector(`[data-gun="${iso}"]`)?.focus({ preventScroll: true });
    ayrintiCiz();
  }

  async function ayiYenile(odaklan = false) {
    try {
      await yukle();
    } catch (hata) {
      hataBildir(hata);
    }
    izgaraCiz(odaklan);
    ayrintiCiz();
  }

  function ayaGit(adim) {
    gorunen = new Date(gorunen.getFullYear(), gorunen.getMonth() + adim, 1);
    const ayIci = gunOku(bugun).getMonth() === gorunen.getMonth() && gunOku(bugun).getFullYear() === gorunen.getFullYear();
    secili = ayIci ? bugun : isoGun(gorunen);
    ayiYenile();
  }

  function bugune() {
    sec(bugun, true);
  }

  izgara.addEventListener('keydown', (olay) => {
    const adimlar = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!(olay.key in adimlar)) return;
    olay.preventDefault();
    const d = gunOku(secili);
    sec(isoGun(new Date(d.getFullYear(), d.getMonth(), d.getDate() + adimlar[olay.key])), true);
  });

  await yukle();
  izgaraCiz();
  ayrintiCiz();

  return {
    el: kok,
    rota: { seviye: 1, takvim: true },
    kaynak: () => null,
    odak: () => izgara.querySelector(`[data-gun="${secili}"]`)?.focus({ preventScroll: true }),
    yenile: async () => {
      await yukle();
      izgaraCiz();
      const aktifEl = document.activeElement;
      if (!aktifEl || !ayrinti.contains(aktifEl) || !['INPUT', 'TEXTAREA'].includes(aktifEl.tagName)) ayrintiCiz();
    },
    yik: () => {}, // dinleyiciler kök öğeye bağlı; görünümle birlikte kalkar
  };
}
