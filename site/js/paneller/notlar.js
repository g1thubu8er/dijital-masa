// Not panosu: kartlar halinde notlar, yazarken kendiliğinden kaydedilir.

import { api } from '../api.js';
import { asistan } from '../asistan/cekirdek.js';
import { bellegeAl, cizimGetir, cizimOnizleme } from '../cizim/onizleme.js';
import { EN } from '../cizim/murekkep.js';
import { yaziYuzeyi } from '../cizim/yuzey.js';
import { isaretGoster } from '../isaretci.js';
import { kartlariCalis, kartlariCikar, kartVadesiGeldiMi } from '../kartlar.js';
import { bildir, el, geciktir, hataBildir, ikon, kimlik, menuAc, tarihYaz } from '../ortak.js';
import { yerelMi } from '../uzak.js';

function ilkSatirlar(metin, adet) {
  return metin.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, adet);
}

/** Yazısı da kalem çizimi de olmayan not boştur: panel kapanınca bırakılmaz. */
const doluMu = (n) => Boolean(n.metin.trim() || n.cizim);

/**
 * Şablon metnini yeni not için doldurur: {{tarih}} bugün, {{klasor}} klasör adı, {{imlec}} imlecin duracağı yer.
 * Dönüş: { metin, imlec } (imlec metindeki konum; {{imlec}} yoksa sonu).
 */
export function sablonuDoldur(sablon, klasorAdi, bugun = new Date()) {
  const tarih = bugun.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  const doldur = (parca) => parca.replaceAll('{{tarih}}', tarih).replaceAll('{{klasor}}', klasorAdi);
  const [once, ...kalan] = sablon.split('{{imlec}}');
  const bas = doldur(once);
  return { metin: bas + doldur(kalan.join('')), imlec: bas.length }; // işaret yoksa imleç sonda
}

/**
 * Arka plan tazelemesinde (panel.js Object.assign) gelen sunucu listesini ekrandaki listeyle birleştirir.
 * Ekrandaki kartlar kendi not nesnelerine bağlıdır; sunucunun yeni nesneleri listeye konursa yazılanlar
 * kaydedilen listeye girmez (not boş kaydedilir). Bu yüzden aynı kimlikli notta EKRANDAKİ nesne kalır.
 * bilinen: sunucuda daha önce görülmüş kimlikler. Sunucuda olup ekranda olmayan not bilinmiyorsa başka yerde
 * eklenmiştir (başa eklenir), biliniyorsa burada silinmiştir (gelmez). Ekranda olup sunucuda olmayan not
 * bilinmiyorsa henüz gönderilmemiş yeni nottur (kalır), biliniyorsa başka yerde silinmiştir (yazılan not hariç).
 */
export function notlariBirlestir(ekrandaki, sunucudaki, bilinen, yazilanId = null) {
  const sunucuIdler = new Set(sunucudaki.map((n) => n.id));
  const ekranIdler = new Set(ekrandaki.map((n) => n.id));
  const yeniGelen = sunucudaki.filter((n) => !ekranIdler.has(n.id) && !bilinen.has(n.id));
  const kalan = ekrandaki.filter((n) => sunucuIdler.has(n.id) || !bilinen.has(n.id) || n.id === yazilanId);
  return [...yeniGelen, ...kalan];
}

export default {
  ad: 'notlar',
  baslik: 'Notlar',

  sayac(k) {
    return k.notlar.length ? String(k.notlar.length) : '';
  },

  onizleme(k) {
    const dolu = k.notlar.filter(doluMu);
    if (!dolu.length) return el('span', { class: 'kart-bos', text: 'Not panosu boş.' });
    const son = [...dolu].sort((a, b) => (b.guncelleme > a.guncelleme ? 1 : -1));
    return el('span', { class: 'not-onizleme' },
      ...son.slice(0, 2).map((n) => el('span', { class: 'not-parca' },
        ...(n.metin.trim() ? ilkSatirlar(n.metin, 3) : ['El yazısı']).map((s, i) => el('span', { class: i ? '' : 'ilk', text: s.replace(/^#{1,6}\s+/, '') })),
        el('span', { class: 'mono soluk', text: tarihYaz(n.guncelleme) }))));
  },

  kur(govde, k, ctx) {
    const durum = el('span', { class: 'mono soluk kayit-durumu', 'aria-live': 'polite' });
    const pano = el('div', { class: 'not-panosu' });
    const bos = el('div', { class: 'bos' },
      el('strong', { text: 'Pano boş' }),
      el('span', { text: 'Aklına geleni yaz; yazdıkça kaydedilir.' }));

    // Sunucuda görülmüş not kimlikleri (notlariBirlestir: başka yerde eklenen/silinen notu ayırt etmek için)
    const bilinen = new Set(k.notlar.map((n) => n.id));
    // Ekranın sahip olduğu liste: arka plan tazelemesi k.notlar'ı değiştirse de yazılanlar burada
    let ekrandaki = k.notlar;
    let cizBekliyor = false;
    let yuzey = null; // açık yazı yüzeyi (cizim/yuzey.js)
    let yazilanNot = null; // yüzeyde yazılan not: arka plan tazelemesi nesnesini değiştirmesin

    const kaydet = geciktir(async (ek = {}) => {
      durum.textContent = 'kaydediliyor…';
      const giden = k.notlar;
      try {
        await api.notlar(k.id, giden, ek);
        for (const n of giden) bilinen.add(n.id);
        durum.textContent = 'kaydedildi';
      } catch (h) {
        durum.textContent = 'kaydedilemedi';
        hataBildir(h);
      }
    }, 600);

    function kartDugmeGuncelle() {
      const kartlar = kartlariCikar(k.notlar);
      kartDugme.hidden = kartlar.length === 0;
      aiKartDugme.hidden = k.notlar.filter((n) => n.metin.trim()).length === 0;
      if (!kartlar.length) return;
      const vade = kartlar.filter((c) => kartVadesiGeldiMi((k.kartlar || {})[c.anahtar])).length;
      kartSayac.textContent = vade ? `${vade}/${kartlar.length}` : String(kartlar.length);
    }

    function boyutla(alan) {
      alan.style.height = 'auto';
      alan.style.height = `${alan.scrollHeight + 2}px`;
    }

    function kartKur(not, yazmayaAcik = false) {
      const zaman = el('span', { class: 'mono soluk', text: tarihYaz(not.guncelleme) });
      const alan = el('textarea', { class: 'not-metin', 'aria-label': 'Not', placeholder: 'Yaz…', spellcheck: true, lang: 'tr' });
      alan.value = not.metin;
      // Yazarken düz metin; odak notun dışına çıkınca Markdown ve formüller biçimli görünür (isaretci.js).
      const gorunum = el('div', {
        class: 'not-gorunum', tabindex: 0, role: 'button', lang: 'tr', 'aria-label': 'Notu düzenle', title: 'Düzenlemek için tıkla',
      });
      const duzenle = () => {
        gorunum.hidden = true;
        alan.hidden = false;
        boyutla(alan);
        alan.focus();
      };
      const gorevDegistir = (satirNo, bitti) => {
        const satirlar = not.metin.replace(/\r\n?/g, '\n').split('\n');
        if (satirNo < 0 || satirNo >= satirlar.length) return;
        satirlar[satirNo] = satirlar[satirNo].replace(/^(\s*[-*+]\s+\[)[ xX](\])/, `$1${bitti ? 'x' : ' '}$2`);
        not.metin = satirlar.join('\n');
        not.guncelleme = new Date().toISOString();
        alan.value = not.metin;
        zaman.textContent = tarihYaz(not.guncelleme);
        isaretGoster(gorunum, not.metin, { gorevDegistir });
        kaydet();
      };
      const goster = () => {
        if (!not.metin.trim() && !not.cizim) return; // boş not düzenleme kipinde kalır
        isaretGoster(gorunum, not.metin, { gorevDegistir });
        gorunum.hidden = !not.metin.trim(); // yalnız kalem yazısı olan notta çizimin üstünde boş satır durmasın
        alan.hidden = true;
      };
      gorunum.addEventListener('click', (olay) => { if (!olay.target.closest('a, input')) duzenle(); });
      gorunum.addEventListener('keydown', (olay) => {
        if (olay.target === gorunum && (olay.key === 'Enter' || olay.key === ' ')) { olay.preventDefault(); duzenle(); }
      });
      alan.addEventListener('blur', goster);
      alan.addEventListener('input', () => {
        not.metin = alan.value;
        not.guncelleme = new Date().toISOString();
        zaman.textContent = tarihYaz(not.guncelleme);
        boyutla(alan);
        durum.textContent = '';
        kartDugmeGuncelle();
        kaydet();
      });
      const sabitleDugme = el('button', {
        class: `ikon-dugme${not.sabit ? ' etkin' : ''}`, type: 'button',
        'aria-label': not.sabit ? 'Sabitlemeyi kaldır' : 'Notu üste sabitle',
        'aria-pressed': String(Boolean(not.sabit)),
        title: not.sabit ? 'Sabitlemeyi kaldır' : 'Üste sabitle',
        on: {
          click: () => {
            not.sabit = !not.sabit;
            if (!not.sabit) delete not.sabit;
            ciz();
            kaydet();
          },
        },
      }, ikon('sabitle'));
      const kart = el('article', { class: `not${not.sabit ? ' not-sabit' : ''}`, dataset: { id: not.id } },
        alan, gorunum, not.cizim ? cizimOnizleme(k.id, not, () => kalemleYaz(not)) : null,
        el('footer', {}, zaman,
          el('span', { class: 'not-eylemler' },
            not.cizim ? el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': 'Metni düzenle', title: 'Metni düzenle', on: { click: duzenle } }, ikon('kalem')) : null,
            el('button', {
              class: 'ikon-dugme', type: 'button', 'aria-label': 'Kalemle yaz', title: 'Kalemle yaz', on: { click: () => kalemleYaz(not) },
            }, ikon('imza')),
            sabitleDugme,
            el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': 'Notu sil', title: 'Sil', on: { click: () => sil(not) } }, ikon('sil')))));
      gorunum.hidden = true;
      if (doluMu(not) && !yazmayaAcik) goster(); // panel açılırken var olan notlar biçimli gelir; yeni not yazmaya açık
      else requestAnimationFrame(() => boyutla(alan));
      return kart;
    }

    function ciz() {
      cizBekliyor = false;
      ekrandaki = k.notlar;
      const sirali = [...k.notlar.filter((n) => n.sabit), ...k.notlar.filter((n) => !n.sabit)];
      pano.replaceChildren(...sirali.map((n) => kartKur(n)));
      bos.hidden = k.notlar.length > 0;
      kartDugmeGuncelle();
    }

    function yeni(dolu = { metin: '', imlec: 0 }) {
      const an = new Date().toISOString();
      const not = { id: kimlik(), metin: dolu.metin, olusturma: an, guncelleme: an };
      k.notlar.unshift(not);
      const kart = kartKur(not, true);
      pano.prepend(kart);
      bos.hidden = true;
      kart.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' });
      const alan = kart.querySelector('textarea');
      alan.focus();
      alan.setSelectionRange(dolu.imlec, dolu.imlec);
      kaydet();
    }

    /**
     * Notu yazı yüzeyinde açar. not verilmezse yeni not: ilk çizgi kaydedilince panoya girer, hiç yazılmazsa iz bırakmaz.
     * Çizim ayrı dosyaya, sürümü (cizim.r) nota yazılır; önce çizim, sonra liste kaydedilir (depo.notlar_kaydet bunu bekler).
     */
    async function kalemleYaz(not = null) {
      if (yuzey) return;
      let cizim = null;
      if (not?.cizim) {
        try {
          cizim = await cizimGetir(k.id, not);
        } catch (h) {
          hataBildir(h); // okunamayan çizimin üstüne boş kâğıt açılmaz
          return;
        }
        if (yuzey) return;
      }
      if (!not) {
        const an = new Date();
        const gun = an.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
        not = { id: kimlik(), metin: `El yazısı · ${gun}`, olusturma: an.toISOString(), guncelleme: an.toISOString() };
      }
      const cizimiKaydet = async (yeniCizim) => {
        const bos = !yeniCizim.cizgiler.length;
        if (bos && !not.cizim) return;
        const r = kimlik();
        await api.cizimKaydet(k.id, not.id, r, not.cizim?.r ?? null, yeniCizim);
        if (bos) delete not.cizim;
        else {
          not.cizim = { r, oran: yeniCizim.boy / EN };
          bellegeAl(not.id, { r, ...yeniCizim });
        }
        not.guncelleme = new Date().toISOString();
        if (!k.notlar.includes(not)) k.notlar.unshift(not);
        ekrandaki = k.notlar;
        kaydet();
        kaydet.hemen();
      };
      const kendi = yaziYuzeyi({
        baslik: ilkSatirlar(not.metin, 1)[0] || 'Not',
        cizim,
        kaydet: cizimiKaydet,
        buyut: ctx.buyutDugmesi?.(),
        bitti: (soz) => {
          yuzey = null;
          yazilanNot = null;
          kendi.kok.remove();
          ctx.yaziKipi?.(false);
          if (govde.isConnected) {
            ciz();
            pano.querySelector(`[data-id="${CSS.escape(not.id)}"] .cizim-onizleme`)?.focus({ preventScroll: true });
          }
          soz.then((oldu) => { if (!oldu) bildir('Son yazdıkların kaydedilemedi: sunucuya ulaşılamadı'); });
        },
      });
      yuzey = kendi;
      yazilanNot = not;
      ctx.yaziKipi?.(true);
      ctx.pencere.append(kendi.kok);
      kendi.basla();
    }

    /** "Not" yanındaki seçici: boş not ya da depodaki şablonlardan biri. */
    async function sablonMenusu() {
      let sablonlar = [];
      try {
        sablonlar = await api.sablonlar();
      } catch { /* bilgisayara ulaşılamıyor ve kopya yok: yalnız boş not */ }
      menuAc(sablonDugme, [
        { ad: 'Boş not', fn: () => yeni() },
        ...sablonlar.map((s) => ({ ad: s.ad, fn: () => yeni(sablonuDoldur(s.metin, k.ad)) })),
        ...(yerelMi() ? [{ ad: 'Şablonları düzenle…', fn: () => api.sablonlariAc().catch(hataBildir) }] : []),
      ]);
    }

    function sil(not) {
      const sira = k.notlar.indexOf(not);
      k.notlar.splice(sira, 1);
      ciz();
      kaydet();
      if (!doluMu(not)) return;
      bildir('Not silindi', { eylem: { ad: 'Geri al', fn: () => { k.notlar.splice(sira, 0, not); ciz(); kaydet(); } } });
    }

    const kartSayac = el('span', { class: 'mono soluk' });
    const kartDugme = el('button', {
      class: 'dugme', type: 'button', hidden: true, title: 'Notlardaki "Soru :: Cevap" kartlarını çalış',
      on: { click: () => kartlariCalis(k) },
    }, ikon('kart'), 'Kartlar', kartSayac);
    const aiKartDugme = el('button', {
      class: 'dugme', type: 'button', hidden: true, title: 'Notlardan AI ile "Soru :: Cevap" çalışma kartları üret',
      on: {
        click: () => {
          asistan.panelAc();
          asistan.yaz(`"${k.ad}" klasöründeki notları oku ve sınav için en önemli bilgilerden 5-8 adet "Soru :: Cevap" biçiminde çalışma kartı üretip aynı klasöre yeni bir not olarak ekle.`);
        },
      },
    }, ikon('kart'), 'AI kart üret');
    const sablonDugme = el('button', {
      class: 'ikon-dugme', type: 'button', 'aria-label': 'Şablondan not', 'aria-haspopup': 'menu', title: 'Şablondan not',
      on: { click: sablonMenusu },
    }, ikon('asagi'));
    ctx.ustSag.append(durum, kartDugme, aiKartDugme,
      el('button', { class: 'dugme', type: 'button', title: 'Çizim tabletiyle yeni not', on: { click: () => kalemleYaz() } }, ikon('imza'), 'Kalemle yaz'),
      el('button', { class: 'dugme dugme-birincil', type: 'button', on: { click: () => yeni() } }, ikon('arti'), 'Not'),
      sablonDugme);
    govde.append(bos, pano);
    ciz();

    const sayfaGizlendi = () => {
      if (kaydet.bekliyor()) kaydet.hemen({ keepalive: true });
    };
    window.addEventListener('pagehide', sayfaGizlendi);
    // Yazarken ertelenen çizim: odak panonun dışına çıkınca (başka nota geçişte değil)
    const odakCikti = (olay) => {
      if (cizBekliyor && !pano.contains(olay.relatedTarget)) setTimeout(() => { if (cizBekliyor) ciz(); }, 0); // rAF değil: gizli pencerede çalışmaz
    };
    pano.addEventListener('focusout', odakCikti);
    return {
      odak: () => (pano.querySelector('textarea:not([hidden])') || ctx.ustSag.querySelector('.dugme-birincil'))?.focus({ preventScroll: true }),
      yenile: () => {
        // Kullanıcı bir not kartında aktif olarak yazıyorsa elindeki metni kesme; odak dışarıdaysa anında çiz
        const aktifEl = document.activeElement;
        const metinde = Boolean(aktifEl && pano.contains(aktifEl) && aktifEl.tagName === 'TEXTAREA');
        const yaziyor = metinde || Boolean(yazilanNot);
        const sunucudaki = k.notlar;
        // Yazılıyorsa ya da gönderilmemiş değişiklik varsa ekrandaki nesneler kalır (yoksa not boş kaydedilirdi)
        if (sunucudaki !== ekrandaki && (yaziyor || kaydet.bekliyor())) {
          const yazilanId = yazilanNot?.id ?? (metinde ? aktifEl.closest('.not')?.dataset.id : null);
          k.notlar = notlariBirlestir(ekrandaki, sunucudaki, bilinen, yazilanId);
        }
        for (const n of sunucudaki) bilinen.add(n.id);
        if (yaziyor) {
          ekrandaki = k.notlar;
          cizBekliyor = true; // odak panodan çıkınca çizilir (başka yerde eklenen notlar o zaman görünür)
          return;
        }
        ciz();
      },
      yik: () => {
        yuzey?.kapat({ zorla: true });
        window.removeEventListener('pagehide', sayfaGizlendi);
        pano.removeEventListener('focusout', odakCikti);
        // boş notları bırakma
        const once = k.notlar.length;
        k.notlar = k.notlar.filter(doluMu);
        if (k.notlar.length !== once) kaydet();
        kaydet.hemen();
      },
    };
  },
};
