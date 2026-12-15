// PDF'ler: solda liste, sağda okuyucu. Bırak ya da Yükle ile eklenir.

import { api } from '../api.js';
import { asistan } from '../asistan/cekirdek.js';
import { pdfOkuyucu } from '../pdfokuyucu.js';
import { temaSinifi } from '../tema.js';
import { bildir, boyutYaz, el, govde as adGovde, hataBildir, ikon, ikonDugme, kimlik, onayla, pencereKur, tarihYaz } from '../ortak.js';
import { KABUL, birakmaAlani, dosyaSec, dosyalariYukle } from '../yukleyici.js';

export default {
  ad: 'pdf',
  baslik: 'PDF',
  kat: 'pdf',

  sayac(k) {
    return k.ogeler.pdf.length ? String(k.ogeler.pdf.length) : '';
  },

  onizleme(k) {
    const liste = k.ogeler.pdf;
    if (!liste.length) return el('span', { class: 'kart-bos', text: 'Ders PDF’lerini buraya bırak.' });
    return el('span', { class: 'satir-onizleme' },
      ...liste.slice(0, 4).map((o) => el('span', { class: 'onizleme-satir' },
        el('span', { class: 'satir-ad', text: adGovde(o.ad) }),
        el('span', { class: 'mono soluk', text: boyutYaz(o.boyut) }))),
      liste.length > 4 ? el('span', { class: 'mono soluk', text: `+${liste.length - 4} daha` }) : null);
  },

  kur(govde, k, ctx) {
    const anahtar = `tezgah:pdf:${k.id}`;
    let secili = sessionStorage.getItem(anahtar);

    const liste = el('ul', { class: 'dosya-listesi', 'aria-label': 'PDF listesi' });
    const okuyucuBaslik = el('span', { class: 'okuyucu-ad' });
    const okuyucuEylem = el('span', { class: 'okuyucu-eylem' });
    let acik = null; // açık okuyucu (pdfokuyucu.js): kaldığı sayfa, yer imi ve arama onda
    const okuyucuAlani = el('div', { class: 'okuyucu-alan' });
    const okuyucu = el('section', { class: `okuyucu ${temaSinifi()}` },
      el('header', { class: 'okuyucu-ust' }, okuyucuBaslik, okuyucuEylem), okuyucuAlani);
    const bos = el('div', { class: 'bos buyuk-birakma' },
      ikon('yukle'),
      el('strong', { text: 'PDF yok' }),
      el('span', { text: 'Dosyaları bu alana bırak ya da Yükle’ye bas.' }));
    const yerlesim = el('div', { class: 'pdf-yerlesim' }, el('aside', { class: 'pdf-yan' }, liste), okuyucu);

    const yerelAnahtar = (ad) => `tezgah:pdfdurum:${k.id}:${ad}`;

    /** Okuma durumu: sunucudaki (telefon/bilgisayar ortak) ile bu cihazdaki kopyadan yazılma saati yeni olan. */
    function durumOku(o) {
      let yerel = null;
      try {
        yerel = JSON.parse(localStorage.getItem(yerelAnahtar(o.ad)) || 'null');
      } catch { /* bozuk kayıt yok sayılır */ }
      const sunucu = o.meta?.durum || null;
      return (yerel?.g || 0) > (sunucu?.g || 0) ? yerel : sunucu;
    }

    const ilerleme = (o) => {
      const d = durumOku(o);
      return d?.toplam ? `s. ${d.son || 1} / ${d.toplam} · ` : '';
    };

    function satirYenile(o) {
      const alt = liste.querySelector(`[data-ad="${CSS.escape(o.ad)}"] .satir-alt`);
      if (alt) alt.textContent = `${ilerleme(o)}${boyutYaz(o.boyut)} · ${tarihYaz(o.degisme)}`;
    }

    function durumKaydet(ad, durum) {
      try {
        localStorage.setItem(yerelAnahtar(ad), JSON.stringify(durum));
      } catch { /* depolama dolu: yalnız sunucudaki kalır */ }
      const o = k.ogeler.pdf.find((x) => x.ad === ad);
      if (o) {
        o.meta = { ...o.meta, durum };
        satirYenile(o);
      }
      // çevrimdışıyken kopya bu cihazda kalır; sonraki açılışta daha yeniyse yeniden gönderilir
      api.pdfDurum(k.id, ad, durum).catch(() => {});
    }

    function sayfadanNotAl(ad) {
      const sayfa = acik?.sayfaAl?.() || 1;
      const alan = el('textarea', {
        class: 'girdi pdf-not-alan', rows: 6, spellcheck: true, lang: 'tr',
        placeholder: 'Bu sayfa hakkında not, formül ($…$) ya da soru yaz…',
      });
      alan.value = `# ${adGovde(ad)} · s.${sayfa}\n\n`;
      const form = el('form', { method: 'dialog', class: 'alan', style: { gap: 'var(--b4)' } },
        el('div', { class: 'alan' }, el('label', { text: `${adGovde(ad)} · Sayfa ${sayfa}` }), alan),
        el('div', { class: 'pencere-eylemler' },
          el('button', { class: 'dugme', type: 'button', text: 'Vazgeç', on: { click: () => pencere.close() } }),
          el('button', { class: 'dugme dugme-birincil', type: 'submit', text: 'Notlara ekle' })));
      const pencere = pencereKur(el('h2', { text: 'Bu sayfadan not al' }), form);
      form.addEventListener('submit', async (o) => {
        o.preventDefault();
        const metin = alan.value.trim();
        if (!metin) return;
        const an = new Date().toISOString();
        const not = { id: kimlik(), metin, olusturma: an, guncelleme: an };
        try {
          await api.notlar(k.id, [not, ...(k.notlar || [])]);
          await ctx.yenile();
          pencere.close();
          bildir(`Notlara eklendi · s.${sayfa}`);
        } catch (h) {
          hataBildir(h);
        }
      });
      pencere.showModal();
      alan.focus();
      alan.setSelectionRange(alan.value.length, alan.value.length);
    }

    function ac(ad, sayfa = null) {
      secili = ad;
      sessionStorage.setItem(anahtar, ad);
      liste.querySelectorAll('[aria-current]').forEach((s) => s.removeAttribute('aria-current'));
      liste.querySelector(`[data-ad="${CSS.escape(ad)}"]`)?.setAttribute('aria-current', 'true');
      okuyucuBaslik.textContent = ad;
      okuyucuEylem.replaceChildren(
        ikonDugme('kalem', 'Bu sayfadan not al', () => sayfadanNotAl(ad)),
        ikonDugme('kart', 'Bu sayfadan AI ile çalışma kartı üret', () => {
          const sNo = acik?.sayfaAl?.() || 1;
          asistan.panelAc();
          asistan.yaz(`"${k.ad}" klasöründeki "${ad}" PDF dosyasının ${sNo}. sayfasını pdf_oku ile oku; en önemli kavramlardan 4-6 adet "Soru :: Cevap" biçiminde çalışma kartı üretip aynı klasöre tek bir not olarak ekle.`);
        }),
        ikonDugme('disari', 'Varsayılan PDF uygulamasında aç', () => api.ogeAc(k.id, 'pdf', ad).catch(hataBildir)),
        ikonDugme('sil', 'PDF’i sil', () => sil(ad)));
      acik?.yik(); // önceki PDF'in son sayfasını kaydeder
      const o = k.ogeler.pdf.find((x) => x.ad === ad);
      const durum = o ? durumOku(o) : null;
      if (durum && o && durum !== o.meta?.durum) api.pdfDurum(k.id, ad, durum).catch(() => {});
      acik = pdfOkuyucu({
        url: api.ogeUrl(k.id, 'pdf', ad), durum, baslangic: sayfa, kaydet: (d) => durumKaydet(ad, d),
      });
      okuyucuAlani.replaceChildren(acik.kok);
    }

    function ciz() {
      const ogeler = k.ogeler.pdf;
      bos.hidden = ogeler.length > 0;
      yerlesim.hidden = ogeler.length === 0;
      liste.replaceChildren(...ogeler.map((o) => el('li', {},
        el('button', {
          class: 'dosya-satir', type: 'button', dataset: { ad: o.ad },
          on: { click: () => ac(o.ad) },
        },
        el('span', { class: 'satir-ad', text: adGovde(o.ad) }),
        el('span', { class: 'mono soluk satir-alt', text: `${ilerleme(o)}${boyutYaz(o.boyut)} · ${tarihYaz(o.degisme)}` })))));
      if (!ogeler.length) {
        acik?.yik();
        acik = null;
        okuyucuAlani.replaceChildren();
        return;
      }
      ac(ogeler.some((o) => o.ad === secili) ? secili : ogeler[0].ad);
    }

    async function yukle(dosyalar) {
      const sonuc = await dosyalariYukle(k.id, dosyalar, 'pdf');
      if (!sonuc.length) return;
      await ctx.yenile();
      secili = sonuc[sonuc.length - 1].oge.ad;
      ciz();
    }

    async function sil(ad) {
      const evet = await onayla({ baslik: `“${adGovde(ad)}” silinsin mi?`, metin: 'Dosya depodaki .cop dizinine taşınır.', evet: 'Sil' });
      if (!evet) return;
      try {
        await api.ogeSil(k.id, 'pdf', ad);
        localStorage.removeItem(yerelAnahtar(ad));
        await ctx.yenile();
        ciz();
      } catch (h) {
        hataBildir(h);
      }
    }

    function listeYenile() {
      const ogeler = k.ogeler.pdf;
      bos.hidden = ogeler.length > 0;
      yerlesim.hidden = ogeler.length === 0;
      liste.replaceChildren(...ogeler.map((o) => el('li', {},
        el('button', {
          class: 'dosya-satir', type: 'button', dataset: { ad: o.ad },
          'aria-current': o.ad === secili ? 'true' : null,
          on: { click: () => ac(o.ad) },
        },
        el('span', { class: 'satir-ad', text: adGovde(o.ad) }),
        el('span', { class: 'mono soluk satir-alt', text: `${ilerleme(o)}${boyutYaz(o.boyut)} · ${tarihYaz(o.degisme)}` })))));
      if (!ogeler.length) {
        acik?.yik();
        acik = null;
        okuyucuAlani.replaceChildren();
        return;
      }
      if (!secili || !ogeler.some((o) => o.ad === secili) || !acik) {
        ac(ogeler.some((o) => o.ad === secili) ? secili : ogeler[0].ad);
      }
    }

    ctx.ustSag.append(el('button', {
      class: 'dugme dugme-birincil', type: 'button', on: { click: () => dosyaSec(KABUL.pdf, yukle) },
    }, ikon('yukle'), 'Yükle'));
    govde.append(bos, yerlesim);
    const kaldir = birakmaAlani(govde, yukle);
    ciz();
    return {
      odak: () => liste.querySelector('[aria-current] button, [aria-current]')?.focus({ preventScroll: true }),
      yenile: listeYenile,
      /** Aramadan gelindi (panel.js): aranan PDF'i, sonuç sayfasında aç. */
      hedef: (h) => { if (h.ad && k.ogeler.pdf.some((o) => o.ad === h.ad)) ac(h.ad, h.sayfa); },
      yik: () => {
        acik?.yik();
        kaldir();
      },
    };
  },
};
