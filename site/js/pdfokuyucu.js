// PDF okuyucu (pdf.js, yerel kopya: vendor/pdfjs). Tarayıcının kendi PDF görüntüleyicisi hangi sayfada
// olduğunu uygulamaya söyleyemediği için okuyucu burada kurulur: kaldığı sayfa, yer imleri ve arama.
// Kütüphane yalnız bir PDF açılınca (tembel) yüklenir; ağ yokken de ilk kullanımdan sonra önbellekten gelir.

import { el, ikon, ikonDugme, menuAc } from './ortak.js';

const KOK = new URL('../vendor/pdfjs/', import.meta.url);
const adres = (yol) => new URL(yol, KOK).href;
const KAYIT_BEKLEME_MS = 900;
const ZOOM_ADIMI = 1.2;

let kutuphane = null;

/** pdf.js'i bir kez yükler. pdf_viewer.mjs, çekirdeği globalThis.pdfjsLib üzerinden bekler. */
function pdfjsYukle() {
  kutuphane ||= (async () => {
    const lib = await import(adres('build/pdf.min.mjs'));
    lib.GlobalWorkerOptions.workerSrc = adres('build/pdf.worker.min.mjs');
    globalThis.pdfjsLib = lib;
    const gorunum = await import(adres('web/pdf_viewer.mjs'));
    if (!document.querySelector('link[data-pdfjs]')) {
      document.head.append(el('link', { rel: 'stylesheet', href: adres('web/pdf_viewer.css'), dataset: { pdfjs: '' } }));
    }
    return { lib, ...gorunum };
  })().catch((hata) => {
    kutuphane = null;
    throw hata;
  });
  return kutuphane;
}

/** Yerel dil dosyaları yok; pdf.js'in beklediği arayüzün boş hali (metinleri biz çiziyoruz). */
const YEREL_DIL = {
  getLanguage: async () => 'tr-TR',
  getDirection: async () => 'ltr',
  get: async (_anahtar, _arg, yedek) => yedek,
  translate: async () => {},
  pause() {},
  resume() {},
};

/**
 * Okuyucuyu kurar. durum: {son, toplam, imler:[{s,e}], g} ya da null; kaydet(durum) değişimde (gecikmeli) çağrılır.
 * Döner: { kok, git(sayfa), ara(metin), yik() }.
 */
export function pdfOkuyucu({ url, durum, kaydet, baslangic }) {
  const imler = new Map((durum?.imler || []).map((i) => [i.s, i.e || '']));
  let son = durum?.son || 1;
  let toplam = durum?.toplam || 0;
  let gorunum = null;
  let belge = null;
  let yikildi = false;
  let olcek = 'page-width';
  let kayitZamani = 0;

  const kaydirma = el('div', { class: 'pdf-kaydirma', tabindex: 0, 'aria-label': 'PDF sayfaları' }, el('div', { class: 'pdfViewer' }));
  const durumYazi = el('p', { class: 'pdf-durum mono soluk', role: 'status', text: 'PDF açılıyor…' });
  const sayfaGirdi = el('input', {
    class: 'girdi mono pdf-sayfa', type: 'number', min: 1, value: son, inputmode: 'numeric', 'aria-label': 'Sayfa numarası',
  });
  const toplamYazi = el('span', { class: 'mono soluk pdf-toplam', text: '/ –' });
  const olcekDugme = el('button', { class: 'dugme pdf-olcek mono', type: 'button', title: 'Sayfa genişliğine sığdır', text: '–' });
  const yerimiDugme = ikonDugme('yerimi', 'Bu sayfaya yer imi koy', () => yerimiDegistir(), { 'aria-pressed': 'false' });
  const yerimleriDugme = ikonDugme('asagi', 'Yer imleri', () => yerimleriAc());
  const aramaGirdi = el('input', { class: 'girdi pdf-ara-girdi', type: 'search', placeholder: 'Bu PDF’te ara', 'aria-label': 'PDF’te ara' });
  const aramaSayac = el('span', { class: 'mono soluk pdf-ara-sayac', 'aria-live': 'polite' });
  const aramaCubugu = el('div', { class: 'pdf-ara', hidden: true },
    aramaGirdi, aramaSayac,
    ikonDugme('sol', 'Önceki sonuç', () => bul(true)),
    ikonDugme('sag', 'Sonraki sonuç', () => bul(false)),
    ikonDugme('kapat', 'Aramayı kapat', () => aramayiKapat()));
  const aramaDugme = ikonDugme('ara', 'PDF’te ara', () => aramayiAc());

  const arac = el('div', { class: 'pdf-arac', role: 'toolbar', 'aria-label': 'PDF araçları' },
    ikonDugme('sol', 'Önceki sayfa', () => gorunum?.previousPage()),
    sayfaGirdi, toplamYazi,
    ikonDugme('sag', 'Sonraki sayfa', () => gorunum?.nextPage()),
    el('span', { class: 'pdf-ayrac', 'aria-hidden': 'true' }),
    ikonDugme('eksi', 'Uzaklaştır', () => yakinlas(1 / ZOOM_ADIMI)),
    olcekDugme,
    ikonDugme('arti', 'Yakınlaştır', () => yakinlas(ZOOM_ADIMI)),
    el('span', { class: 'pdf-ayrac', 'aria-hidden': 'true' }),
    yerimiDugme, yerimleriDugme, aramaDugme);
  const kok = el('div', { class: 'pdf-okuyucu' }, arac, aramaCubugu, el('div', { class: 'pdf-kap' }, kaydirma, durumYazi));

  function durumuAl() {
    return {
      son, toplam, g: Date.now(),
      imler: [...imler].sort((a, b) => a[0] - b[0]).map(([s, e]) => ({ s, ...(e ? { e } : {}) })),
    };
  }

  function kaydetGecikmeli() {
    clearTimeout(kayitZamani);
    kayitZamani = setTimeout(hemenKaydet, KAYIT_BEKLEME_MS);
  }

  function hemenKaydet() {
    clearTimeout(kayitZamani);
    kayitZamani = 0;
    if (toplam) kaydet(durumuAl());
  }

  function yerimiGuncelle() {
    const var_ = imler.has(son);
    yerimiDugme.setAttribute('aria-pressed', String(var_));
    yerimiDugme.title = var_ ? 'Bu sayfanın yer imini kaldır' : 'Bu sayfaya yer imi koy';
    yerimiDugme.setAttribute('aria-label', yerimiDugme.title);
    yerimleriDugme.hidden = imler.size === 0;
  }

  function yerimiDegistir() {
    if (!toplam) return;
    if (imler.has(son)) imler.delete(son);
    else imler.set(son, '');
    yerimiGuncelle();
    hemenKaydet();
  }

  function yerimleriAc() {
    const sirali = [...imler.keys()].sort((a, b) => a - b);
    if (!sirali.length) return;
    menuAc(yerimleriDugme, sirali.map((s) => ({
      ad: `Sayfa ${s}${imler.get(s) ? ` · ${imler.get(s)}` : ''}`,
      fn: () => git(s),
    })));
  }

  function olcekYaz() {
    olcekDugme.textContent = gorunum ? `%${Math.round(gorunum.currentScale * 100)}` : '–';
  }

  function yakinlas(carpan) {
    if (!gorunum) return;
    olcek = String(Math.round(gorunum.currentScale * carpan * 100) / 100);
    gorunum.currentScaleValue = olcek;
  }

  function git(sayfa) {
    if (!gorunum || !toplam) return;
    gorunum.currentPageNumber = Math.min(Math.max(1, Math.round(Number(sayfa)) || 1), toplam);
    kaydirma.focus({ preventScroll: true });
  }

  /* ---------- arama ---------- */
  let sonSorgu = '';
  function bul(geri, tur = 'again') {
    if (!gorunum || !aramaGirdi.value) return;
    sonSorgu = aramaGirdi.value;
    gorunum.eventBus.dispatch('find', {
      source: kok, type: tur, query: sonSorgu, caseSensitive: false, entireWord: false,
      highlightAll: true, findPrevious: geri, matchDiacritics: false,
    });
  }

  function aramayiAc(metin) {
    aramaCubugu.hidden = false;
    if (metin) aramaGirdi.value = metin;
    aramaGirdi.focus();
    aramaGirdi.select();
    if (metin) bul(false, '');
  }

  function aramayiKapat() {
    aramaCubugu.hidden = true;
    aramaSayac.textContent = '';
    sonSorgu = '';
    gorunum?.eventBus.dispatch('findbarclose', { source: kok });
    kaydirma.focus({ preventScroll: true });
  }

  aramaGirdi.addEventListener('keydown', (olay) => {
    if (olay.key === 'Escape') {
      olay.stopPropagation();
      aramayiKapat();
    } else if (olay.key === 'Enter') {
      olay.preventDefault();
      bul(olay.shiftKey, aramaGirdi.value === sonSorgu ? 'again' : '');
    }
  });
  kok.addEventListener('keydown', (olay) => {
    if ((olay.ctrlKey || olay.metaKey) && olay.key.toLowerCase() === 'f') {
      olay.preventDefault();
      aramayiAc();
    }
  });
  sayfaGirdi.addEventListener('change', () => git(sayfaGirdi.value));
  sayfaGirdi.addEventListener('keydown', (olay) => { if (olay.key === 'Enter') git(sayfaGirdi.value); });
  olcekDugme.addEventListener('click', () => {
    olcek = 'page-width';
    if (gorunum) gorunum.currentScaleValue = olcek;
  });

  /* ---------- yükleme ---------- */
  async function ac() {
    try {
      const k = await pdfjsYukle();
      if (yikildi) return;
      const eventBus = new k.EventBus();
      const linkService = new k.PDFLinkService({ eventBus });
      const findController = new k.PDFFindController({ linkService, eventBus });
      gorunum = new k.PDFViewer({
        container: kaydirma, eventBus, linkService, findController, l10n: YEREL_DIL, textLayerMode: 1,
      });
      linkService.setViewer(gorunum);

      eventBus.on('pagesinit', () => {
        toplam = gorunum.pagesCount;
        gorunum.currentScaleValue = olcek;
        const hedef = Math.min(Math.max(1, baslangic || son), toplam);
        if (hedef > 1) gorunum.currentPageNumber = hedef;
        durumYazi.hidden = true;
        toplamYazi.textContent = `/ ${toplam}`;
        sayfaGirdi.max = toplam;
        yerimiGuncelle();
        olcekYaz();
      });
      eventBus.on('pagechanging', ({ pageNumber }) => {
        son = pageNumber;
        sayfaGirdi.value = pageNumber;
        yerimiGuncelle();
        if (toplam) kaydetGecikmeli();
      });
      eventBus.on('scalechanging', olcekYaz);
      eventBus.on('updatefindmatchescount', ({ matchesCount }) => {
        aramaSayac.textContent = matchesCount.total ? `${matchesCount.current}/${matchesCount.total}` : '';
      });
      eventBus.on('updatefindcontrolstate', ({ state, matchesCount }) => {
        if (state === k.FindState.NOT_FOUND) aramaSayac.textContent = 'yok';
        else if (matchesCount?.total) aramaSayac.textContent = `${matchesCount.current}/${matchesCount.total}`;
      });

      belge = k.lib.getDocument({
        url,
        standardFontDataUrl: adres('standard_fonts/'),
        wasmUrl: adres('wasm/'),
        iccUrl: adres('iccs/'),
        isEvalSupported: false,
        enableXfa: false,
      });
      const pdf = await belge.promise;
      if (yikildi) return;
      gorunum.setDocument(pdf);
      linkService.setDocument(pdf);
    } catch (hata) {
      if (yikildi) return;
      durumYazi.hidden = false;
      durumYazi.classList.add('uyari');
      durumYazi.textContent = hata?.name === 'PasswordException'
        ? 'Bu PDF parolalı; burada açılamıyor.'
        : 'PDF açılamadı. Bilgisayara ulaşılamıyor olabilir.';
    }
  }

  const gizlenince = () => { if (document.visibilityState === 'hidden') hemenKaydet(); };
  document.addEventListener('visibilitychange', gizlenince);
  window.addEventListener('pagehide', hemenKaydet);
  const boyut = new ResizeObserver(() => {
    if (gorunum && toplam && /^page-/.test(olcek)) gorunum.currentScaleValue = olcek;
  });
  boyut.observe(kaydirma);
  ac();

  return {
    kok,
    git,
    ara: (metin) => aramayiAc(metin),
    focus: () => kaydirma.focus({ preventScroll: true }),
    yik() {
      hemenKaydet();
      yikildi = true;
      document.removeEventListener('visibilitychange', gizlenince);
      window.removeEventListener('pagehide', hemenKaydet);
      boyut.disconnect();
      belge?.destroy();
    },
  };
}
