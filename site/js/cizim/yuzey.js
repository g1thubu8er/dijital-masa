// Yazı yüzeyi: çizim tabletiyle (ya da fare/parmakla) not yazılan kâğıt. Panel penceresinin içini kaplar.
//
// Girdi Pointer Events ile gelir, tabletin markası önemsizdir: basınç kalınlığı, kalemin silgi ucu ve yan düğmesi
// silgiyi açar. Kalem bir kez görüldükten sonra parmak ve avuç yazmaz, kâğıdı kaydırır.
// Tuval ekranda görünen kısım kadardır; kâğıt uzadıkça büyümez, kaydırınca görünen yer yeniden çizilir.

import { bildir, el, geciktir, ikon, ikonDugme, menuAc } from '../ortak.js';
import { uzakMi } from '../uzak.js';
import {
  EN, KAGITLAR, KALINLIKLAR, cizgiCiz, degdiMi, icerikBoyu, kagitCiz, kalemiHazirla, kutu, noktaEkle,
} from './murekkep.js';
import { murekkepRengi } from './onizleme.js';

const SILGI = 110; // silginin yarıçapı (kâğıt birimi)
const BOS_PAY = 4500; // son satırın altında hep bu kadar boş kâğıt kalır
const EN_COK_BOY = 400000;
const KAYIT_MS = uzakMi() ? 8000 : 1200; // telefonda her kayıt bütün çizimi röleden geçirir: seyrek
const GERI_AZAMI = 200;
const HATIRLA = { kalin: 'tezgah:kalem-kalinlik', kagit: 'tezgah:kalem-kagit', kalem: 'tezgah:kalem-var' };
const KALINLIK_ADI = ['İnce', 'Orta', 'Kalın'];

/**
 * Yüzeyi kurar. cizim: var olan çizim ya da null; kaydet(cizim) -> Promise; bitti(soz): kapandı; soz son kaydın
 * başarıldığını (true/false) bildirir.
 * Döner: { kok, basla(), kapat() }.
 */
export function yaziYuzeyi({ baslik, cizim, kaydet, bitti, buyut }) {
  let cizgiler = cizim ? [...cizim.cizgiler] : [];
  const kutular = new WeakMap(); // çizgi -> kapladığı alan
  const kutuAl = (c) => kutular.get(c) || (kutular.set(c, kutu(c)), kutular.get(c));
  let geriler = [];
  let ileriler = [];
  let kagit = cizim?.kagit || localStorage.getItem(HATIRLA.kagit) || 'cizgili';
  let kalin = Math.min(KALINLIKLAR.length - 1, Math.max(0, Number(localStorage.getItem(HATIRLA.kalin) ?? 1) || 0));
  let arac = 'kalem';
  let kalemVar = localStorage.getItem(HATIRLA.kalem) === '1';
  let boy = 0;
  let olcek = 1; // CSS pikseli / kâğıt birimi
  let kapandi = false;

  // ------------------------------------------------------------ arayüz
  const durum = el('span', { class: 'mono soluk kayit-durumu', 'aria-live': 'polite' });
  const aracDugme = (ad, simge, etiket) => el('button', {
    class: 'ikon-dugme', type: 'button', 'aria-label': etiket, title: etiket, 'aria-pressed': 'false',
    on: { click: () => aracSec(ad) },
  }, ikon(simge));
  const kalemDugme = aracDugme('kalem', 'kalem', 'Kalem (P)');
  const silgiDugme = aracDugme('silgi', 'silgi', 'Silgi (E)');
  const kalinDugmeler = KALINLIKLAR.map((_, i) => el('button', {
    class: 'ikon-dugme cizim-kalinlik', type: 'button', 'aria-label': `${KALINLIK_ADI[i]} uç`, title: `${KALINLIK_ADI[i]} uç`,
    'aria-pressed': 'false', style: { '--nokta': `${4 + i * 4}px` },
    on: { click: () => { kalin = i; localStorage.setItem(HATIRLA.kalin, String(i)); aracSec('kalem'); } },
  }, el('i')));
  const kagitDugme = ikonDugme('kagit', 'Kâğıt', () => menuAc(kagitDugme, KAGITLAR.map(([deger, ad]) => ({
    ad: deger === kagit ? `${ad} ✓` : ad,
    fn: () => {
      if (deger === kagit) return;
      kagit = deger;
      localStorage.setItem(HATIRLA.kagit, deger);
      tumunuCiz();
      if (cizgiler.length) degisti();
    },
  }))));
  const geriDugme = ikonDugme('geriAl', 'Geri al (Ctrl+Z)', () => geriAl());
  const ileriDugme = ikonDugme('ileriAl', 'Yinele (Ctrl+Shift+Z)', () => yinele());
  const tuval = el('canvas', { class: 'cizim-tuval', 'aria-label': 'Yazı alanı' });
  const uzunluk = el('div', { class: 'cizim-uzunluk', 'aria-hidden': 'true' });
  const kap = el('div', { class: 'cizim-kap' }, tuval, uzunluk);
  const kok = el('section', { class: 'cizim-yuzey', 'aria-label': `${baslik}: kalemle yaz`, tabindex: -1 },
    el('header', { class: 'cizim-arac' },
      el('div', { class: 'cizim-grup', role: 'group', 'aria-label': 'Araç' }, kalemDugme, silgiDugme),
      el('div', { class: 'cizim-grup', role: 'group', 'aria-label': 'Kalınlık' }, kalinDugmeler),
      el('div', { class: 'cizim-grup' }, geriDugme, ileriDugme, kagitDugme),
      el('div', { class: 'cizim-son' }, durum, buyut || null,
        el('button', { class: 'dugme dugme-birincil', type: 'button', on: { click: () => kapat() } }, ikon('tik'), 'Bitti'))),
    kap);
  const ctx = tuval.getContext('2d');

  function aracSec(ad) {
    arac = ad;
    kalemDugme.setAttribute('aria-pressed', String(ad === 'kalem'));
    silgiDugme.setAttribute('aria-pressed', String(ad === 'silgi'));
    kalinDugmeler.forEach((d, i) => d.setAttribute('aria-pressed', String(ad === 'kalem' && i === kalin)));
    tuval.classList.toggle('silgi', ad === 'silgi');
  }

  function dugmeleriYenile() {
    geriDugme.disabled = !geriler.length;
    ileriDugme.disabled = !ileriler.length;
  }

  // ------------------------------------------------------------- çizim
  function boyuAyarla() {
    const ekran = kap.clientHeight / olcek; // dar ekranda kâğıt birimi küçülür: pay ekrana göre de hesaplanır
    boy = Math.min(EN_COK_BOY, Math.max(boy, ekran, icerikBoyu(cizgiler) + Math.max(BOS_PAY, ekran * 0.7)));
    uzunluk.style.height = `${Math.max(0, boy * olcek - kap.clientHeight)}px`;
  }

  function donusum() {
    const dpr = tuval.width / Math.max(1, tuval.clientWidth);
    ctx.setTransform(olcek * dpr, 0, 0, olcek * dpr, 0, -kap.scrollTop * dpr);
  }

  function tumunuCiz() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, tuval.width, tuval.height);
    donusum();
    kalemiHazirla(ctx, murekkepRengi());
    const ust = kap.scrollTop / olcek;
    const alt = ust + kap.clientHeight / olcek;
    kagitCiz(ctx, kagit, ust, alt, 1 / olcek);
    for (const c of cizgiler) {
      const [, y0, , y1] = kutuAl(c);
      if (y1 >= ust && y0 <= alt) cizgiCiz(ctx, c);
    }
    if (yazilan) cizgiCiz(ctx, yazilan, { bitti: false });
  }

  let kare = 0;
  const cizIste = () => { if (!kare) kare = requestAnimationFrame(() => { kare = 0; tumunuCiz(); }); };

  function boyutla() {
    const g = kap.clientWidth;
    const y = kap.clientHeight;
    if (!g || !y) return;
    const oran = kap.scrollTop / Math.max(1, olcek);
    olcek = g / EN;
    const dpr = Math.min(3, devicePixelRatio || 1);
    tuval.width = Math.round(g * dpr);
    tuval.height = Math.round(y * dpr);
    tuval.style.height = `${y}px`;
    boyuAyarla();
    kap.scrollTop = oran * olcek; // pencere büyüyünce aynı satırda kal
    tumunuCiz();
  }
  const olcer = new ResizeObserver(boyutla);

  // ------------------------------------------------------ değişiklik, geri al, kayıt
  function hatirla() {
    geriler.push(cizgiler);
    if (geriler.length > GERI_AZAMI) geriler.shift();
    ileriler = [];
  }

  let zincir = Promise.resolve();
  let kirli = false;
  function simdiKaydet() {
    if (!kirli) return zincir;
    kirli = false;
    const anlik = { boy: Math.max(1, icerikBoyu(cizgiler)), kagit, cizgiler };
    durum.textContent = 'kaydediliyor…';
    zincir = zincir.then(() => kaydet(anlik)).then(
      () => { if (!kirli) durum.textContent = 'kaydedildi'; },
      () => {
        kirli = true;
        durum.textContent = 'kaydedilemedi';
        if (!kapandi) setTimeout(() => { if (!kapandi) kayitIste(); }, 4000); // sunucu geri gelince kendiliğinden kaydolsun
      },
    );
    return zincir;
  }
  const kayitIste = geciktir(simdiKaydet, KAYIT_MS);

  function degisti() {
    kirli = true;
    durum.textContent = '';
    dugmeleriYenile();
    boyuAyarla();
    kayitIste();
  }

  function gecmisteGez(kaynak, hedef) {
    if (yazilan || !kaynak.length) return;
    hedef.push(cizgiler);
    cizgiler = kaynak.pop();
    degisti();
    tumunuCiz();
  }
  const geriAl = () => gecmisteGez(geriler, ileriler);
  const yinele = () => gecmisteGez(ileriler, geriler);

  // ------------------------------------------------------------- kalem
  let yazilan = null; // o an yazılan çizgi
  let cizilen = 0; // yazılan çizginin ekrana basılmış nokta sayısı
  let isaretci = null; // yazan/silen işaretçinin kimliği
  let silgiYeri = null;
  let silindi = false;
  const parmaklar = new Map(); // kaydıran parmaklar: kimlik -> son y

  function yer(olay) {
    const r = tuval.getBoundingClientRect();
    return [(olay.clientX - r.left) / olcek, (olay.clientY - r.top + kap.scrollTop) / olcek];
  }
  // Basınç bildirmeyen aygıt (fare, bazı sürücüler) hep 0,5 verir: düz, eşit kalınlıkta çizgi olur.
  const basinc = (olay) => (olay.pointerType === 'touch' ? 0.5 : olay.pressure || 0.5) * 255;
  const silgiMi = (olay) => arac === 'silgi' || Boolean(olay.buttons & 34); // 2: yan düğme/sağ tuş, 32: kalemin silgi ucu

  function sil(x, y) {
    const [ax, ay] = silgiYeri || [x, y];
    silgiYeri = [x, y];
    const kalan = cizgiler.filter((c) => {
      const [x0, y0, x1, y1] = kutuAl(c);
      if (Math.max(ax, x) + SILGI < x0 || Math.min(ax, x) - SILGI > x1
        || Math.max(ay, y) + SILGI < y0 || Math.min(ay, y) - SILGI > y1) return true;
      return !degdiMi(c, ax, ay, x, y, SILGI);
    });
    if (kalan.length === cizgiler.length) return;
    if (!silindi) hatirla(); // tek silme hareketi tek adımda geri alınır
    silindi = true;
    cizgiler = kalan;
    cizIste();
  }

  function yeniNoktalariCiz(son) {
    donusum();
    const adet = yazilan.n.length / 3;
    if (adet === 1 && !son) return;
    cizgiCiz(ctx, yazilan, { bas: cizilen, bitti: son });
    cizilen = son ? adet : adet - 1;
  }

  function basildi(olay) {
    if (olay.pointerType === 'pen' && !kalemVar) {
      kalemVar = true;
      localStorage.setItem(HATIRLA.kalem, '1');
    }
    if (olay.pointerType === 'mouse' && olay.button === 1) return;
    olay.preventDefault();
    kok.focus({ preventScroll: true });
    if (olay.pointerType === 'touch' && (kalemVar || parmaklar.size || isaretci !== null)) {
      if (isaretci !== null && !kalemVar) { // ikinci parmak: yazma değil kaydırma
        parmaklar.set(isaretci, olay.clientY);
        yazilan = null;
        isaretci = null;
        cizIste();
      }
      if (isaretci === null) parmaklar.set(olay.pointerId, olay.clientY); // kalem yazarken konan avuç yok sayılır
      return;
    }
    if (isaretci !== null) return;
    parmaklar.clear();
    isaretci = olay.pointerId;
    try { tuval.setPointerCapture(olay.pointerId); } catch { /* işaretçi çoktan kalkmış */ }
    const [x, y] = yer(olay);
    if (silgiMi(olay)) {
      silgiYeri = null;
      silindi = false;
      tuval.classList.add('silgi');
      sil(x, y);
      return;
    }
    yazilan = { k: KALINLIKLAR[kalin], n: [] };
    cizilen = 0;
    noktaEkle(yazilan, x, y, basinc(olay));
  }

  function oynadi(olay) {
    if (parmaklar.has(olay.pointerId)) {
      kap.scrollTop -= (olay.clientY - parmaklar.get(olay.pointerId)) / parmaklar.size;
      parmaklar.set(olay.pointerId, olay.clientY);
      return;
    }
    if (olay.pointerId !== isaretci) return;
    const hepsi = olay.getCoalescedEvents?.() || [];
    for (const o of hepsi.length ? hepsi : [olay]) {
      const [x, y] = yer(o);
      if (yazilan) noktaEkle(yazilan, x, y, basinc(o));
      else sil(x, y);
    }
    if (yazilan) yeniNoktalariCiz(false);
  }

  function kalkti(olay) {
    parmaklar.delete(olay.pointerId);
    if (olay.pointerId !== isaretci) return;
    isaretci = null;
    if (yazilan) {
      const [x, y] = yer(olay);
      const { n } = yazilan;
      // kalkarken basınç 0'a düşer: uç son basınçla biter. İptalde (pointercancel) yer güvenilmez.
      if (olay.type === 'pointerup') noktaEkle(yazilan, x, y, n[n.length - 1], true);
      yeniNoktalariCiz(true);
      hatirla();
      cizgiler = [...cizgiler, yazilan];
      yazilan = null;
      degisti();
    } else if (silindi) {
      silindi = false;
      degisti();
    }
    tuval.classList.toggle('silgi', arac === 'silgi');
  }

  tuval.addEventListener('pointerdown', basildi);
  tuval.addEventListener('pointermove', oynadi);
  tuval.addEventListener('pointerup', kalkti);
  tuval.addEventListener('pointercancel', kalkti);
  tuval.addEventListener('contextmenu', (olay) => olay.preventDefault());
  kap.addEventListener('scroll', tumunuCiz, { passive: true });

  function tus(olay) {
    if (document.querySelector('dialog[open], .acilir-menu, .odak-ekran')) return;
    if (olay.target instanceof Element && olay.target.closest('input, textarea, select, [contenteditable]')) return;
    const h = olay.key.toLowerCase();
    const ctrl = olay.ctrlKey || olay.metaKey;
    if (ctrl && h === 'z') (olay.shiftKey ? yinele : geriAl)();
    else if (ctrl && h === 'y') yinele();
    else if (h === 'escape') kapat();
    else if (!ctrl && !olay.altKey && h === 'p') aracSec('kalem');
    else if (!ctrl && !olay.altKey && h === 'e') aracSec('silgi');
    else return;
    olay.preventDefault();
    olay.stopPropagation(); // Esc pencereyi değil yalnız yazı yüzeyini kapatsın
  }
  const gizlendi = () => { if (document.hidden) simdiKaydet(); };

  /** Kaydedip kapatır. Kaydedilemezse açık kalır (yazı kaybolmasın); zorla: sayfa zaten değişiyor, beklemez. */
  async function kapat({ zorla = false } = {}) {
    if (kapandi) return;
    if (!zorla) {
      await simdiKaydet();
      if (kapandi) return;
      if (kirli) {
        bildir('Yazı kaydedilemedi: sunucuya ulaşılınca yeniden denenecek');
        return;
      }
    }
    kapandi = true;
    document.removeEventListener('keydown', tus, true);
    document.removeEventListener('visibilitychange', gizlendi);
    window.removeEventListener('pagehide', simdiKaydet);
    olcer.disconnect();
    cancelAnimationFrame(kare);
    bitti(simdiKaydet().then(() => !kirli));
  }

  aracSec('kalem');
  dugmeleriYenile();
  return {
    kok,
    kapat,
    /** DOM'a eklendikten sonra çağrılır. */
    basla() {
      document.addEventListener('keydown', tus, true);
      document.addEventListener('visibilitychange', gizlendi);
      window.addEventListener('pagehide', simdiKaydet);
      boyutla();
      olcer.observe(kap);
      kok.focus({ preventScroll: true });
    },
  };
}
