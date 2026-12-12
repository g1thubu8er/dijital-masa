// Ana ekran: kare klasörler, yüzeye göre yayılan ızgara, ekleme karesi.

import { api } from '../api.js';
import {
  grupAdiPenceresi, gruplaPenceresi, katlamaKaydet, katliGruplar,
} from '../gruplar.js';
import { flip, yerlestir, yerlestirGruplu } from '../izgara.js';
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

function kutuKur(ozet, { sil, duzenle, depodaGoster, grupla }) {
  const oran = ilerlemeOrani(ozet);
  const menuDugme = el('button', {
    class: 'kutu-menu ikon-dugme', type: 'button', 'aria-label': `${ozet.ad} için seçenekler`, title: 'Seçenekler',
    on: {
      click: (olay) => {
        olay.stopPropagation();
        menuAc(menuDugme, [
          { ad: 'Düzenle', fn: () => duzenle(ozet) },
          { ad: 'Gruba taşı', fn: () => grupla(ozet) },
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
  // gruplar boşsa ana ekran eskisi gibi tek ızgaradır; en az bir grup varsa bölümlere ayrılır
  let gruplar = veri.gruplar || [];
  const katli = katliGruplar();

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
  const grupDugme = el('button', {
    class: 'dugme ana-grup', type: 'button', title: 'Klasörleri gruplamak için yeni grup',
    on: { click: () => grupIslemleri.yeni() },
  }, ikon('arti'), 'Grup');
  const kok = el('section', { class: `gorunum ana ${temaSinifi()}`, 'aria-label': 'Klasörler' },
    el('header', { class: 'ust' },
      el('div', { class: 'marka', text: 'Dijital Masa' }),
      el('div', { class: 'ust-sag' }, toplamYazi,
        yerelMi() && ikonDugme('telefon', 'Telefonu bağla', () => telefonPenceresi()),
        yerelMi() && ikonDugme('depo', 'Depoyu dosya yöneticisinde aç', () => api.depoyuAc().catch(hataBildir)))),
    alan,
    el('footer', { class: 'ana-alt' }, el('div', { class: 'ana-alt-sol' }, takvimDugme, grupDugme), temaDugme));

  const tumKutular = () => [...izgara.querySelectorAll('.kutu, .kutu-yer')];
  /** Durum değişikliğini kareler yerinden kayarak (FLIP) çizer. */
  const gecisle = (degistir) => flip(tumKutular, () => {
    degistir();
    ciz();
  });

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
    grupla: (ozet) => gruplaPenceresi({
      klasor: ozet,
      gruplar,
      sec: async ({ grup, yeniAd }) => {
        let hedef = grup;
        if (yeniAd) {
          const yeni = await api.grupOlustur(yeniAd);
          gruplar = [...gruplar, yeni];
          hedef = yeni.id;
        }
        const guncel = await api.guncelle(ozet.id, { grup: hedef });
        gecisle(() => {
          klasorler = klasorler.map((k) => (k.id === ozet.id ? { ...k, ...guncel, grup: hedef } : k));
        });
      },
    }),
    sil: async (ozet) => {
      const evet = await onayla({
        baslik: `“${ozet.ad}” silinsin mi?`,
        metin: 'Klasör ve içindekiler depodaki .cop dizinine taşınır; oradan geri alabilirsin.',
        evet: 'Sil',
      });
      if (!evet) return;
      try {
        await api.sil(ozet.id);
        flip(tumKutular, () => {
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
            flip(tumKutular, () => {
              klasorler = [...klasorler, yeni];
              ciz();
            });
          },
        }),
      },
    }, ikon('arti'), el('span', { class: 'ekle-yazi', text: 'Ekle' })));

  const bosNot = el('p', { class: 'ana-bos soluk', text: 'Ders, proje ya da kendine ait bir köşe. İlk klasörünü ekle.' });

  // ---------------------------------------------------------------- gruplar
  const grupIslemleri = {
    yeni: () => grupAdiPenceresi({
      baslik: 'Yeni grup', dugme: 'Oluştur',
      kaydet: async (ad) => {
        const grup = await api.grupOlustur(ad);
        gecisle(() => {
          gruplar = [...gruplar, grup];
        });
      },
    }),
    adlandir: (grup) => grupAdiPenceresi({
      baslik: 'Grubu yeniden adlandır', ad: grup.ad,
      kaydet: async (ad) => {
        const yeni = await api.grupGuncelle(grup.id, ad);
        gruplar = gruplar.map((g) => (g.id === grup.id ? { ...g, ad: yeni.ad } : g));
        ciz();
      },
    }),
    tasi: async (grup, yon) => {
      const i = gruplar.findIndex((g) => g.id === grup.id);
      const j = i + yon;
      if (i < 0 || j < 0 || j >= gruplar.length) return;
      const yeni = [...gruplar];
      [yeni[i], yeni[j]] = [yeni[j], yeni[i]];
      gecisle(() => {
        gruplar = yeni;
      });
      try {
        await api.grupSirasi(yeni.map((g) => g.id));
      } catch (h) {
        hataBildir(h);
      }
    },
    kaldir: async (grup) => {
      const sayi = klasorler.filter((k) => k.grup === grup.id).length;
      const evet = await onayla({
        baslik: `“${grup.ad}” grubu kaldırılsın mı?`,
        metin: sayi ? `İçindeki ${sayi} klasör silinmez, grupsuz kalır.` : 'Grup boş.',
        evet: 'Kaldır',
      });
      if (!evet) return;
      try {
        await api.grupSil(grup.id);
        katli.delete(grup.id);
        katlamaKaydet(katli);
        gecisle(() => {
          gruplar = gruplar.filter((g) => g.id !== grup.id);
          klasorler = klasorler.map((k) => (k.grup === grup.id ? { ...k, grup: null } : k));
        });
      } catch (h) {
        hataBildir(h);
      }
    },
    klasorEkle: (grup) => klasorPenceresi({
      baslik: `“${grup.ad}” grubuna klasör`, dugme: 'Oluştur',
      kaydet: async (ad, tur, sinav) => {
        const yeni = await api.olustur(ad, tur, sinav);
        const guncel = await api.guncelle(yeni.id, { grup: grup.id });
        gecisle(() => {
          klasorler = [...klasorler, { ...yeni, ...guncel, grup: grup.id }];
        });
      },
    }),
  };

  /** Grubu bu cihazda katlar/açar; katlı grubun kareleri sekme sırasından da çıkar. */
  function katla(gid, bolum) {
    const kapanacak = !katli.has(gid);
    if (kapanacak) katli.add(gid);
    else katli.delete(gid);
    katlamaKaydet(katli);
    bolum.classList.toggle('katli', kapanacak);
    bolum.querySelector('.grup-ac').setAttribute('aria-expanded', String(!kapanacak));
    bolum.querySelector('.grup-govde').inert = kapanacak;
  }

  function grupBolumu(grup, uyeler) {
    const katliMi = katli.has(grup.id);
    const govdeId = `grup-govde-${grup.id}`;
    const ac = el('button', {
      class: 'grup-ac', type: 'button', 'aria-expanded': String(!katliMi), 'aria-controls': govdeId,
      on: { click: () => katla(grup.id, bolum) },
    },
    el('span', { class: 'grup-ok', 'aria-hidden': 'true' }, ikon('sag')),
    el('span', { class: 'grup-ad', text: grup.ad, lang: 'tr' }),
    el('span', { class: 'grup-sayi mono', text: String(uyeler.length) }));
    const sira = gruplar.findIndex((g) => g.id === grup.id);
    const menu = el('button', {
      class: 'ikon-dugme grup-menu', type: 'button', 'aria-label': `${grup.ad} grubu için seçenekler`, title: 'Grup seçenekleri',
      on: {
        click: () => menuAc(menu, [
          { ad: 'Klasör ekle', fn: () => grupIslemleri.klasorEkle(grup) },
          { ad: 'Yeniden adlandır', fn: () => grupIslemleri.adlandir(grup) },
          ...(sira > 0 ? [{ ad: 'Yukarı taşı', fn: () => grupIslemleri.tasi(grup, -1) }] : []),
          ...(sira < gruplar.length - 1 ? [{ ad: 'Aşağı taşı', fn: () => grupIslemleri.tasi(grup, 1) }] : []),
          { ad: 'Grubu kaldır', fn: () => grupIslemleri.kaldir(grup), tehlikeli: true },
        ]),
      },
    }, ikon('menu'));
    const kareler = uyeler.length
      ? uyeler.map((o) => kutuKur(o, islemler))
      : [el('div', { class: 'kutu-yer', dataset: { id: `yer-${grup.id}` } },
        el('span', { class: 'kutu-yer-baslik', text: 'Boş grup' }),
        el('span', { class: 'kutu-yer-not mono soluk', text: 'Klasör menüsünden “Gruba taşı”' }))];
    const govde = el('div', { class: 'grup-govde', id: govdeId },
      el('div', { class: 'grup-izgara', role: 'list' }, ...kareler));
    govde.inert = katliMi;
    const bolum = el('section', { class: `grup${katliMi ? ' katli' : ''}`, dataset: { grup: grup.id }, 'aria-label': grup.ad },
      el('header', { class: 'grup-ust' }, ac, menu), govde);
    return bolum;
  }

  function grupsuzBolumu(uyeler) {
    return el('section', { class: 'grup grup-diger', dataset: { grup: '' }, 'aria-label': 'Grupsuz klasörler' },
      uyeler.length
        ? el('header', { class: 'grup-ust' },
          el('div', { class: 'grup-ac grup-ac-sabit' },
            el('span', { class: 'grup-ad', text: 'Grupsuz' }),
            el('span', { class: 'grup-sayi mono', text: String(uyeler.length) })))
        : null,
      el('div', { class: 'grup-govde' },
        el('div', { class: 'grup-izgara', role: 'list' }, ...uyeler.map((o) => kutuKur(o, islemler)), ekleKutu)));
  }

  /** Klasörleri gruplarına ayırır; silinmiş gruba işaret eden klasör grupsuz sayılır. */
  function bolumle() {
    const gecerli = new Set(gruplar.map((g) => g.id));
    return {
      gruplu: gruplar.map((g) => [g, klasorler.filter((k) => k.grup === g.id)]),
      grupsuz: klasorler.filter((k) => !k.grup || !gecerli.has(k.grup)),
    };
  }

  function boyutla() {
    const n = klasorler.length + 1;
    // clientWidth/Height: geçişteki scale() dönüşümünden etkilenmeyen yerleşim ölçüsü
    const width = alan.clientWidth;
    const height = alan.clientHeight;
    const pay = parseFloat(getComputedStyle(izgara).paddingLeft) || 48;
    let yer;
    if (gruplar.length) {
      // katlı gruplar da açık sayılır: katlayıp açınca kareler büyüyüp küçülmesin
      const { gruplu, grupsuz } = bolumle();
      const sayilar = [...gruplu.map(([, uyeler]) => Math.max(1, uyeler.length)), grupsuz.length + 1];
      yer = yerlestirGruplu(sayilar, width - pay * 2, height - pay * 2, { bosluk: BOSLUK });
    } else {
      yer = yerlestir(n, width - pay * 2, height - pay * 2 - (klasorler.length ? 0 : 56), { bosluk: BOSLUK });
    }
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
    izgara.classList.toggle('gruplu', gruplar.length > 0);
    if (gruplar.length) {
      const { gruplu, grupsuz } = bolumle();
      izgara.replaceChildren(...gruplu.map(([g, uyeler]) => grupBolumu(g, uyeler)), grupsuzBolumu(grupsuz));
      bosNot.remove();
    } else {
      izgara.replaceChildren(...klasorler.map((o) => kutuKur(o, islemler)), ekleKutu);
      if (!klasorler.length) izgara.append(bosNot);
      else bosNot.remove();
    }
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
  const BIRAKMA = '.kutu:not(.kutu-ekle), .kutu-yer, .grup-ust, .kutu-ekle';
  const icineMi = (hedef) => !hedef.matches('.kutu:not(.kutu-ekle)');
  izgara.addEventListener('dragover', (olay) => {
    if (!suruklenen) return;
    const hedef = olay.target.closest(BIRAKMA);
    if (!hedef || hedef.dataset.id === suruklenen) return;
    olay.preventDefault();
    izgara.querySelectorAll('.hedef-once, .hedef-sonra, .hedef-icine')
      .forEach((k) => k.classList.remove('hedef-once', 'hedef-sonra', 'hedef-icine'));
    if (icineMi(hedef)) {
      hedef.classList.add('hedef-icine');
      return;
    }
    const r = hedef.getBoundingClientRect();
    const once = olay.clientX < r.left + r.width / 2;
    hedef.classList.add(once ? 'hedef-once' : 'hedef-sonra');
  });
  izgara.addEventListener('drop', async (olay) => {
    if (!suruklenen) return;
    olay.preventDefault();
    const hedef = olay.target.closest(BIRAKMA);
    const kaynakId = suruklenen;
    suruklenen = null;
    if (!hedef || hedef.dataset.id === kaynakId) return;
    const once = hedef.classList.contains('hedef-once');
    const tasinan = klasorler.find((k) => k.id === kaynakId);
    // gruplu görünümde bırakılan bölüm klasörün yeni grubudur ("" bölümü: grupsuz)
    const hedefGrup = gruplar.length ? (hedef.closest('.grup')?.dataset.grup || null) : (tasinan.grup ?? null);
    const grupDegisti = (tasinan.grup || null) !== hedefGrup;
    flip(tumKutular, () => {
      const kalan = klasorler.filter((k) => k.id !== kaynakId);
      const yeni = { ...tasinan, grup: hedefGrup };
      if (icineMi(hedef)) kalan.push(yeni); // grubun sonuna
      else kalan.splice(kalan.findIndex((k) => k.id === hedef.dataset.id) + (once ? 0 : 1), 0, yeni);
      klasorler = kalan;
      ciz();
    });
    try {
      if (grupDegisti) await api.guncelle(kaynakId, { grup: hedefGrup });
      await api.sira(klasorler.map((k) => k.id));
    } catch (h) {
      hataBildir(h);
    }
  });
  izgara.addEventListener('dragend', () => {
    suruklenen = null;
    izgara.querySelectorAll('.suruklenen, .hedef-once, .hedef-sonra, .hedef-icine')
      .forEach((k) => k.classList.remove('suruklenen', 'hedef-once', 'hedef-sonra', 'hedef-icine'));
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
