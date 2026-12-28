// Ana ekran: kare klasörler, yüzeye göre yayılan ızgara, ekleme karesi.
// Düzenle ile klasörler tek tek seçilip bir grupta toplanır; grup, ana ekranda arkasında katmanlar
// görünen tek bir kare (çekmece) olarak durur ve tıklanınca kendi sayfasında açılır (grup.js).

import { asistanArayuzu } from '../asistan/arayuz.js';
import { asistan } from '../asistan/cekirdek.js';
import { telefonEkle } from '../asistan/telefon-ek.js';
import { api } from '../api.js';
import { copPenceresi } from '../cop.js';
import { gelenSayisi } from '../gelen.js';
import { gruplaPenceresi, grupAdiPenceresi } from '../gruplar.js';
import { flip, izgaraYerlestir } from '../izgara.js';
import {
  bildir, el, hataBildir, ikon, ikonDugme, klasorPenceresi, onayla, yaziAlanindaMi,
} from '../ortak.js';
import { simdiAc } from '../simdi.js';
import { telefonPenceresi } from '../telefon.js';
import { temaAl, temaDegistir, temaSinifi } from '../tema.js';
import { androidUygulamaMi, uzakMi, yerelMi } from '../uzak.js';
import { grupKutuKur, klasorIslemleri, kutuKur } from './kutu.js';
import { secimKur } from './secim.js';

const BOSLUK = 16;

export async function anaGorunum(ctx) {
  const veri = await api.klasorler();
  let klasorler = veri.klasorler;
  let gruplar = veri.gruplar || [];
  // ana ekran sırası: klasör ve grup kimlikleri bir arada; grubun üyeleri listede grubun hemen arkasında durur
  let sira = veri.sira || [];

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
  // Paylaş menüsünden gelen dosyalar bekliyorsa görünür (gelen.js)
  const gelenDugme = el('button', {
    class: 'dugme ana-gelen', type: 'button', hidden: true, title: 'Paylaş menüsünden gelen dosyalar',
    on: { click: () => ctx.git({ seviye: 1, gelen: true }) },
  }, ikon('yukle'), 'Gelen kutusu');
  gelenSayisi().then((n) => {
    if (!n) return;
    gelenDugme.append(el('span', { class: 'mono ana-gelen-sayi', text: String(n) }));
    gelenDugme.hidden = false;
  });
  const takvimDugme = el('button', {
    class: 'dugme ana-takvim', type: 'button', title: 'Bu ayın takvimi',
    on: { click: () => ctx.git({ seviye: 1, takvim: true }) },
  }, ikon('takvim'), 'Takvim');
  const simdiDugme = el('button', {
    class: 'dugme ana-simdi', type: 'button', title: 'Şimdi ne çalışmalı? (Boşluk)',
    on: { click: () => simdiAc(ctx) },
  }, ikon('odak'), 'Şimdi');
  const duzenleDugme = el('button', {
    class: 'dugme ana-duzenle', type: 'button', title: 'Klasörleri seçip grupla',
    on: { click: () => secim.ac() },
  }, ikon('kalem'), 'Düzenle');
  const apkDugme = (uzakMi() && !androidUygulamaMi())
    ? el('a', {
      class: 'dugme ana-apk', href: 'indirme/dijital-masa.apk', download: 'dijital-masa.apk',
      title: 'Arka planda dinleyen ve telefon ayarlarını yöneten yerel Android uygulamasını indir',
    }, ikon('telefon'), el('span', { class: 'yalniz-genis', text: 'Android APK' }), el('span', { class: 'yalniz-dar', text: 'APK' }))
    : androidUygulamaMi()
      ? (() => {
        const acikMi = () => Boolean(window.AndroidMasa?.servisAcik?.());
        const dug = el('button', {
          class: 'dugme ana-apk', type: 'button',
          on: {
            click: () => {
              const yeni = !acikMi();
              window.AndroidMasa?.servisAyarla?.(yeni);
              setTimeout(() => {
                dug.textContent = acikMi() ? 'Arka Dinleme: Açık' : 'Arka Dinleme: Kapalı';
                bildir(yeni ? 'Android arka plan dinlemesi açıldı' : 'Android arka plan dinlemesi kapatıldı');
              }, 250);
            },
          },
          text: acikMi() ? 'Arka Dinleme: Açık' : 'Arka Dinleme: Kapalı',
        });
        return dug;
      })()
      : null;
  const alt = el('footer', { class: 'ana-alt' },
    el('div', { class: 'ana-alt-normal' }, el('div', { class: 'ana-alt-sol' }, simdiDugme, takvimDugme, gelenDugme, duzenleDugme, apkDugme), temaDugme));
  const asistanKure = asistanArayuzu();
  const telefonEkiBirak = telefonEkle(asistan, asistanKure, { dugme: true });
  const kok = el('section', { class: `gorunum ana ${temaSinifi()}`, 'aria-label': 'Klasörler' },
    el('header', { class: 'ust' },
      el('div', { class: 'marka', text: 'Dijital Masa' }),
      el('div', { class: 'ust-sag' }, toplamYazi,
        ikonDugme('ara', 'Ara (Ctrl+K)', () => ctx.ara()),
        ikonDugme('geriAl', 'Silinenler (.cop)', () => copPenceresi({
          onDegisti: async () => {
            const g = await api.klasorler();
            klasorler = g.klasorler;
            gruplar = g.gruplar || [];
            sira = g.sira || [];
            ciz();
          },
        })),
        yerelMi() && ikonDugme('telefon', 'Telefonu bağla', () => telefonPenceresi()),
        yerelMi() && ikonDugme('depo', 'Depoyu dosya yöneticisinde aç', () => api.depoyuAc().catch(hataBildir)))),
    asistanKure.sahne,
    alan,
    alt,
    asistanKure.panel);

  const tumKutular = () => [...izgara.querySelectorAll('.kutu')];
  /** Durum değişikliğini kareler yerinden kayarak (FLIP) çizer. */
  const gecisle = (degistir) => flip(tumKutular, () => {
    degistir();
    ciz();
  });

  // ---------------------------------------------------------------- sıra ve gruplar
  /** Ana ekrandaki kareler: grubu olmayan klasörler ve gruplar, `sira` sırasında. */
  function anaOgeler() {
    const gecerli = new Set(gruplar.map((g) => g.id));
    const uyeler = new Map(gruplar.map((g) => [g.id, []]));
    const ogeler = [];
    for (const k of klasorler) {
      if (k.grup && gecerli.has(k.grup)) uyeler.get(k.grup).push(k);
      else ogeler.push({ tur: 'klasor', id: k.id, ozet: k });
    }
    for (const g of gruplar) ogeler.push({ tur: 'grup', id: g.id, grup: g, uyeler: uyeler.get(g.id) });
    const yer = new Map(sira.map((id, i) => [id, i]));
    return ogeler.sort((a, b) => (yer.get(a.id) ?? 1e9) - (yer.get(b.id) ?? 1e9));
  }

  /** Ana ekran sırasını (kimlik listesi) kurar; grup üyeleri grubun hemen arkasına dizilir ve `sira` olur. */
  function siraKur(anaKimlikler) {
    sira = anaKimlikler;
    sira = anaOgeler().flatMap((o) => (o.tur === 'grup' ? [o.id, ...o.uyeler.map((u) => u.id)] : [o.id]));
  }

  const siraKaydet = () => api.sira(sira).catch(hataBildir);

  const islemler = klasorIslemleri({
    guncellendi: (yeni) => {
      klasorler = klasorler.map((k) => (k.id === yeni.id ? { ...k, ...yeni } : k));
      ciz();
    },
    silindi: (ozet) => flip(tumKutular, () => {
      klasorler = klasorler.filter((k) => k.id !== ozet.id);
      ciz();
    }),
  });

  const grupIslemleri = {
    adlandir: (grup) => grupAdiPenceresi({
      baslik: 'Grubu yeniden adlandır', ad: grup.ad,
      kaydet: async (ad) => {
        const yeni = await api.grupGuncelle(grup.id, ad);
        gruplar = gruplar.map((g) => (g.id === grup.id ? { ...g, ad: yeni.ad } : g));
        ciz();
      },
    }),
    dagit: async (grup) => {
      const sayi = klasorler.filter((k) => k.grup === grup.id).length;
      const evet = await onayla({
        baslik: `“${grup.ad}” grubu dağıtılsın mı?`,
        metin: sayi ? `İçindeki ${sayi} klasör silinmez, ana ekrana döner.` : 'Grup boş.',
        evet: 'Dağıt',
      });
      if (!evet) return;
      try {
        await api.grupSil(grup.id);
        gecisle(() => {
          gruplar = gruplar.filter((g) => g.id !== grup.id);
          klasorler = klasorler.map((k) => (k.grup === grup.id ? { ...k, grup: null } : k));
          sira = sira.filter((id) => id !== grup.id); // üyeler sırada zaten grubun arkasında: olduğu yerde döner
        });
      } catch (h) {
        hataBildir(h);
      }
    },
  };

  /** Seçilen klasörleri yeni bir grupta (seçilenlerden ilkinin yerinde) ya da var olan bir grupta toplar. */
  function grupla(idler) {
    gruplaPenceresi({
      gruplar,
      sayi: idler.length,
      sec: async ({ grup, yeniAd }) => {
        const once = anaOgeler().map((o) => o.id);
        let hedef = grup;
        let yeni = null;
        if (yeniAd) {
          yeni = await api.grupOlustur(yeniAd);
          hedef = yeni.id;
        }
        for (const id of idler) await api.guncelle(id, { grup: hedef });
        secim.kapat();
        gecisle(() => {
          if (yeni) gruplar = [...gruplar, yeni];
          klasorler = klasorler.map((k) => (idler.includes(k.id) ? { ...k, grup: hedef } : k));
          const kalan = once.filter((id) => !idler.includes(id));
          if (yeni) kalan.splice(once.findIndex((id) => idler.includes(id)), 0, yeni.id);
          siraKur(kalan);
        });
        bildir(yeni ? `“${yeni.ad}” grubu kuruldu` : 'Gruba eklendi');
        await siraKaydet();
      },
    });
  }

  // ---------------------------------------------------------------- düzenleme kipi
  // yalnız klasörler seçilir; grup kareleri ve ekleme karesi düzenlemede soluk kalır
  const secim = secimKur({
    kok,
    izgara,
    secilebilir: (kare) => !kare.classList.contains('kutu-grup') && !kare.classList.contains('kutu-ekle'),
    eylemler: [{ ad: 'Grupla', birincil: true, uygun: (s) => s.length > 0, calistir: grupla }],
  });
  alt.append(secim.bar);

  const ekleKutu = el('div', { class: 'kutu kutu-ekle', dataset: { id: 'ekle' } },
    el('button', {
      class: 'kutu-bag', type: 'button', 'aria-label': 'Klasör ekle',
      on: {
        click: () => klasorPenceresi({
          baslik: 'Yeni klasör', dugme: 'Oluştur',
          kaydet: async (ad, tur, sinav) => {
            const yeni = await api.olustur(ad, tur, sinav);
            gecisle(() => {
              klasorler = [...klasorler, yeni];
            });
          },
        }),
      },
    }, ikon('arti'), el('span', { class: 'ekle-yazi', text: 'Ekle' })));

  const bosNot = el('p', { class: 'ana-bos soluk', text: 'Ders, proje ya da kendine ait bir köşe. İlk klasörünü ekle.' });

  function boyutla() {
    const n = izgara.querySelectorAll(':scope > .kutu').length;
    izgaraYerlestir(alan, izgara, n, { bosluk: BOSLUK, ayir: izgara.contains(bosNot) ? 56 : 0 });
  }

  function ciz() {
    const toplam = klasorler.reduce((t, k) => t + k.konu_toplam, 0);
    const biten = klasorler.reduce((t, k) => t + k.konu_biten, 0);
    const tekrar = klasorler.reduce((t, k) => t + (k.tekrar_bekleyen || 0), 0);
    const hatirlatma = klasorler.reduce((t, k) => t + (k.hatirlatma_vadeli || 0), 0);
    const bugun = [tekrar && `${tekrar} tekrar`, hatirlatma && `${hatirlatma} hatırlatma`].filter(Boolean);
    toplamYazi.textContent = [toplam && `${biten}/${toplam} konu`, bugun.length && `bugün ${bugun.join(', ')}`]
      .filter(Boolean).join(' · ');
    const ogeler = anaOgeler();
    izgara.replaceChildren(
      ...ogeler.map((o) => (o.tur === 'grup' ? grupKutuKur(o.grup, o.uyeler, grupIslemleri) : kutuKur(o.ozet, islemler))),
      ekleKutu,
    );
    if (!ogeler.length) izgara.append(bosNot);
    else bosNot.remove();
    duzenleDugme.hidden = !klasorler.length;
    secim.yenile();
    boyutla();
  }

  // ---------------------------------------------------------------- sırala
  let suruklenen = null;
  izgara.addEventListener('dragstart', (olay) => {
    const kutu = olay.target.closest?.('.kutu:not(.kutu-ekle)');
    if (!kutu) return;
    if (secim.acik) { // düzenlemede dokunma seçer, kare yerinden oynatılmaz
      olay.preventDefault();
      return;
    }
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
    const ogeler = anaOgeler();
    const tasinan = ogeler.find((o) => o.id === kaynakId);
    if (!tasinan) return;
    const kalan = ogeler.filter((o) => o.id !== kaynakId).map((o) => o.id);
    kalan.splice(kalan.indexOf(hedef.dataset.id) + (once ? 0 : 1), 0, kaynakId);
    flip(tumKutular, () => {
      siraKur(kalan);
      ciz();
    });
    await siraKaydet();
  });
  izgara.addEventListener('dragend', () => {
    suruklenen = null;
    izgara.querySelectorAll('.suruklenen, .hedef-once, .hedef-sonra')
      .forEach((k) => k.classList.remove('suruklenen', 'hedef-once', 'hedef-sonra'));
  });

  // Boşluk: Şimdi kipi. Yazı alanında, başka bir düğmede ya da açık pencerede çalışmaz (Boşluk orada kendi işini yapar);
  // yalnız boşta ve klasör kutularının üstündeyken (orada Enter zaten açar) devreye girer.
  let bosluk = false;
  const boslukBasti = (olay) => {
    if (olay.code !== 'Space' || olay.repeat || olay.ctrlKey || olay.metaKey || olay.altKey || olay.shiftKey) return;
    if (document.querySelector('dialog[open], .isik-kutusu, .acilir-menu, .odak-ekran') || yaziAlanindaMi()) return;
    const hedef = document.activeElement;
    if (hedef && hedef !== document.body && !hedef.closest('.kutu')) return;
    if (kok.classList.contains('duzenleme')) return; // seçim kipinde kutular Boşlukla işaretlenebilir
    olay.preventDefault();
    bosluk = true;
    simdiAc(ctx);
  };
  // düğmede Boşluk tuşunun tıklaması bırakılınca çıkar: o tıklamayı da yut
  const boslukBirakti = (olay) => {
    if (olay.code !== 'Space' || !bosluk) return;
    olay.preventDefault();
    bosluk = false;
  };
  document.addEventListener('keydown', boslukBasti);
  document.addEventListener('keyup', boslukBirakti);

  const gozcu = new ResizeObserver(() => boyutla());
  gozcu.observe(alan);
  ciz();
  asistanKure.baslat();

  async function yenile() {
    const g = await api.klasorler();
    gecisle(() => {
      klasorler = g.klasorler;
      gruplar = g.gruplar || [];
      sira = g.sira || [];
    });
  }

  return {
    el: kok,
    rota: { seviye: 0 },
    kaynak: (rota) => (rota.gelen ? gelenDugme : rota.takvim ? takvimDugme : izgara.querySelector(`.kutu[data-id="${rota.klasor || rota.grup}"]`)),
    odak: () => {
      if (ctx.sonTakvim) {
        takvimDugme.focus({ preventScroll: true });
        return;
      }
      const sonId = ctx.sonGrup || ctx.sonKlasor;
      const son = sonId && izgara.querySelector(`.kutu[data-id="${sonId}"] .kutu-bag`);
      (son || izgara.querySelector('.kutu-bag'))?.focus({ preventScroll: true });
    },
    eklendi: boyutla,
    yenile,
    yik: () => {
      document.removeEventListener('keydown', boslukBasti);
      document.removeEventListener('keyup', boslukBirakti);
      gozcu.disconnect();
      telefonEkiBirak();
      asistanKure.yik();
      secim.yik();
    },
  };
}
