// Yakınlaşma geçişleri.
//
// İçeri: tıklanan kutunun yerinde bir "perde" doğar ve ekranı kaplayana kadar büyür.
// Perdenin içinde derin seviyenin rengi merkezden yayılır; dış renkle arasında
// siyahtan beyaza giden gri bir halka oluşur. Aynı anda eski görünüm kutunun
// merkezine doğru büyüyerek kaybolur: kamera kutunun içine dalar.
// Dışarı: aynı hareketin tersi; perde kutunun yerine geri küçülür.
//
// Panel penceresi: aynı perde bu kez ekranı değil, ortadaki pencerenin yerini doldurur. Karttan
// doğar, gri halka içinden geçerken ortaya süzülür; klasör geride kalır (.arkada) ve örtüyle loşlaşır.

import { azHareket, kisaHareket } from './ortak.js';

// Eğriler tokenlar.css'teki --egri / --egri-cikis ile aynı: yumuşak kalkış, yumuşak varış.
const SURE = 880;
const VARIS = 520;
const EGRI = 'cubic-bezier(.65,0,.35,1)';
const CIKIS = 'cubic-bezier(.22,1,.36,1)';
const GIRIS = 'cubic-bezier(.4,0,.2,1)';
// Telefonda tek, sıkı bir eğri: hızlı kalkış, uzun ve sakin varış (dokunuşa hemen yanıt verir).
const SIKI = 'cubic-bezier(.32,.72,0,1)';
// Telefonda yakınlaşma eğrisi: yumuşak kalkış, uzun ve pürüzsüz iniş (SIKI'dan daha sakin).
const YUMUSAK = 'cubic-bezier(.45,0,.15,1)';

/** Geçiş ölçüleri. Telefonda süreler kısalır; eski görünüm ekranı kaplayacak kadar (4-5 kat)
 *  büyütülmez, hafif bir derinlik yeter: büyük katmanı ölçeklemek telefonun GPU'sunu yorar. */
function profil() {
  return kisaHareket()
    ? { sure: 560, varis: 300, kapanis: 220, solma: 220, belirme: 360, olcekSiniri: 1.35, egri: YUMUSAK, cikis: CIKIS, duzPerde: true }
    : { sure: SURE, varis: VARIS, kapanis: 320, solma: 240, belirme: 520, olcekSiniri: Infinity, egri: EGRI, cikis: CIKIS, duzPerde: false };
}

/** Perdenin canlandırılan kareleri. Telefonda gri halka (her karede tüm ekranı yeniden boyayan
 *  gradyan) yok: perde derin seviyenin düz rengidir, yalnız kırpma büyür; kareler kaçmaz. */
function perdeKareleri(p, bas, son) {
  if (!p.duzPerde) return [bas, son];
  const duz = (k) => Object.fromEntries(Object.entries(k).filter(([ad]) => ad !== '--c'));
  return [{ ...duz(bas), '--c': '150%' }, { ...duz(son), '--c': '150%' }];
}

/** Perde, kutunun yuvarlak köşeleriyle doğar ve ekranı kaplarken köşeleri düzleşir. */
function kirp(r, yaricap = 0) {
  const sag = Math.max(0, innerWidth - r.right);
  const alt = Math.max(0, innerHeight - r.bottom);
  return `inset(${r.top}px ${sag}px ${alt}px ${r.left}px round ${yaricap}px)`;
}

const TAM = 'inset(0px 0px 0px 0px round 0px)';

function koseYaricapi(el) {
  return el ? parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 : 0;
}

function merkezKutu(r) {
  if (r && r.width > 0 && r.height > 0) return r;
  const x = innerWidth / 2;
  const y = innerHeight / 2;
  return { left: x - 1, top: y - 1, right: x + 1, bottom: y + 1, width: 2, height: 2 };
}

function perdeKur({ dis, ic, r }) {
  const perde = document.createElement('div');
  perde.className = 'perde';
  perde.style.setProperty('--dis', dis);
  perde.style.setProperty('--ic', ic);
  perde.style.setProperty('--perde-x', `${r.left + r.width / 2}px`);
  perde.style.setProperty('--perde-y', `${r.top + r.height / 2}px`);
  document.body.append(perde);
  return perde;
}

function olcek(r) {
  return Math.max(innerWidth / Math.max(r.width, 1), innerHeight / Math.max(r.height, 1));
}

function basla() {
  document.body.classList.add('geciste');
}

function bitir() {
  document.body.classList.remove('geciste');
}

/** Görünümün sahnedeki katmanları: panel penceresinin altında klasör görünümü de durur. */
const katmanlar = (g) => [g.alt?.el, g.el].filter(Boolean);

function sahneyeKoy(sahne, yeni) {
  sahne.append(...katmanlar(yeni));
  if (yeni.alt) arkayaAl(yeni.alt, true);
  yeni.eklendi?.();
}

/** Görünümü (varsa altındaki klasörle) sahneden kaldırır. */
export function kaldir(g) {
  katmanlar(g).forEach((e) => e.remove());
  g.yik?.();
  g.alt?.yik?.();
}

/** Pencere açıkken klasör geride durur: hafifçe küçülür, tıklanmaz, klavye ve ekran okuyucu içine girmez. */
function arkayaAl(alt, arkada) {
  alt.el.classList.toggle('arkada', arkada);
  alt.el.inert = arkada;
}

/** Hareket azaltılmışsa ya da kaynak yoksa: kısa çapraz geçiş. */
export async function solgun({ sahne, eski, yeniHazir }) {
  basla();
  try {
    const yeni = await yeniHazir;
    const sure = azHareket() ? 1 : profil().solma;
    const soldur = (g, bas, son, ek) => Promise.all(katmanlar(g).map(
      (e) => e.animate([{ opacity: bas }, { opacity: son }], { duration: sure, ...ek }).finished,
    ));
    katmanlar(yeni).forEach((e) => { e.style.opacity = '0'; });
    sahneyeKoy(sahne, yeni);
    if (eski) {
      await soldur(eski, 1, 0, { fill: 'forwards' });
      kaldir(eski);
    }
    await soldur(yeni, 0, 1, { easing: profil().cikis });
    katmanlar(yeni).forEach((e) => { e.style.opacity = ''; });
    return yeni;
  } finally {
    bitir();
  }
}

/** Bir seviye içeri: kaynak öğeden yeni görünüme yakınlaş. */
export async function iceri({ sahne, eski, yeniHazir, kaynak, dis, ic }) {
  if (azHareket() || !kaynak) return solgun({ sahne, eski, yeniHazir });
  basla();
  const p = profil();
  const r = merkezKutu(kaynak.getBoundingClientRect());
  const yaricap = koseYaricapi(kaynak);
  const k = Math.min(olcek(r), p.olcekSiniri);
  const perde = perdeKur({ dis, ic, r });
  if (p.duzPerde) perde.style.setProperty('--c', '150%');
  eski.el.style.transformOrigin = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
  const ayar = { duration: p.sure, easing: p.egri, fill: 'forwards' };
  const kamera = eski.el.animate(
    [{ transform: 'scale(1)', opacity: 1 }, { transform: `scale(${k})`, opacity: 0 }],
    ayar,
  );
  const acilis = perde.animate(perdeKareleri(p, { clipPath: kirp(r, yaricap), '--c': '0%' }, { clipPath: TAM, '--c': '150%' }), ayar);
  let yeni;
  try {
    [yeni] = await Promise.all([yeniHazir, kamera.finished, acilis.finished]);
  } catch (hata) {
    kamera.cancel();
    acilis.cancel();
    perde.remove();
    eski.el.style.transformOrigin = '';
    bitir();
    throw hata;
  }
  eski.el.remove();
  eski.yik();
  sahne.append(yeni.el);
  yeni.eklendi?.();
  yeni.el.animate(
    [{ opacity: 0, transform: 'scale(.965)' }, { opacity: 1, transform: 'scale(1)' }],
    { duration: p.varis, easing: p.cikis },
  );
  await perde.animate([{ opacity: 1 }, { opacity: 0 }], { duration: p.varis, easing: p.cikis, fill: 'forwards' }).finished;
  perde.remove();
  bitir();
  return yeni;
}

/** Bir seviye dışarı: perde ekranı kaplar, sonra geldiğimiz kutuya geri küçülür. */
export async function disari({ sahne, eski, yeniHazir, hedefBul, dis, ic }) {
  if (azHareket()) return solgun({ sahne, eski, yeniHazir });
  basla();
  const p = profil();
  const perde = perdeKur({ dis, ic, r: merkezKutu(null) });
  perde.style.setProperty('--c', '150%');
  const kapanis = Promise.all([
    perde.animate([{ opacity: 0 }, { opacity: 1 }], { duration: p.kapanis, easing: GIRIS, fill: 'forwards' }).finished,
    eski.el.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0.4, transform: 'scale(.965)' }],
      { duration: p.kapanis, easing: GIRIS, fill: 'forwards' }).finished,
  ]);
  let yeni;
  try {
    [yeni] = await Promise.all([yeniHazir, kapanis]);
  } catch (hata) {
    perde.remove();
    eski.el.getAnimations().forEach((a) => a.cancel());
    bitir();
    throw hata;
  }
  eski.el.remove();
  eski.yik();
  yeni.el.style.opacity = '0';
  sahne.append(yeni.el);
  yeni.eklendi?.();
  const hedef = hedefBul(yeni);
  const r = merkezKutu(hedef?.getBoundingClientRect());
  const yaricap = koseYaricapi(hedef);
  const k = Math.min(olcek(r), p.olcekSiniri);
  perde.style.setProperty('--perde-x', `${r.left + r.width / 2}px`);
  perde.style.setProperty('--perde-y', `${r.top + r.height / 2}px`);
  yeni.el.style.transformOrigin = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
  yeni.el.style.opacity = '';
  const ayar = { duration: p.sure, easing: p.egri, fill: 'forwards' };
  const kamera = yeni.el.animate(
    [{ transform: `scale(${k})`, opacity: 0 }, { transform: 'scale(1)', opacity: 1 }],
    ayar,
  );
  const kucul = perde.animate(
    perdeKareleri(p, { clipPath: TAM, '--c': '150%', opacity: 1 }, { clipPath: kirp(r, yaricap), '--c': '0%', opacity: 1 }),
    ayar,
  );
  await Promise.all([kamera.finished, kucul.finished]);
  kamera.cancel();
  yeni.el.style.transformOrigin = '';
  perde.remove();
  bitir();
  return yeni;
}

// ---------------------------------------------------------------- panel penceresi
const PENCERE = { ac: 560, kapat: 420, icerik: 320, sol: 140 };
const dar = () => innerWidth <= 560; // telefonda pencere alttan çekmece gibi gelir (panelpencere.css)

/** Geride küçülmüş klasördeki kartın, klasör öne gelince duracağı yer. */
function olceksizKutu(el) {
  const gorunum = el?.closest('.gorunum');
  if (!gorunum) return merkezKutu(null);
  const eskiGecis = gorunum.style.transition;
  const arkada = gorunum.classList.contains('arkada');
  gorunum.style.transition = 'none';
  gorunum.classList.remove('arkada');
  const r = el.getBoundingClientRect();
  gorunum.classList.toggle('arkada', arkada);
  void gorunum.offsetWidth; // ölçüm bitti: geçiş yeniden açılmadan önce geride halini yerleştir
  gorunum.style.transition = eskiGecis;
  return merkezKutu(r);
}

/** Karttan pencereye (ya da tersi) giden perdenin iki uç karesi. */
function pencereKareleri(p, kart, kartYaricap, w, pencereYaricap) {
  const orta = (r) => ({ '--perde-x': `${r.left + r.width / 2}px`, '--perde-y': `${r.top + r.height / 2}px` });
  // gri halka pencereyi tam terk edene kadar büyür (gradyanın ölçeği ekranın en uzak köşesidir)
  const uzak = Math.hypot(Math.max(w.left + w.width / 2, innerWidth - w.left - w.width / 2),
    Math.max(w.top + w.height / 2, innerHeight - w.top - w.height / 2));
  const son = `${Math.round((Math.hypot(w.width, w.height) / 2 / uzak) * 100) + 46}%`;
  return perdeKareleri(p,
    { clipPath: kirp(kart, kartYaricap), '--c': '0%', ...orta(kart) },
    { clipPath: kirp(w, pencereYaricap), '--c': son, ...orta(w) });
}

/** Klasördeki karttan ortadaki pencereye. eski: açık klasör görünümü (sahnede kalır). */
export async function pencereAc({ sahne, eski, yeniHazir, kaynak, renk }) {
  basla();
  let perde = null;
  try {
    const kart = merkezKutu(kaynak?.getBoundingClientRect());
    const kartYaricap = koseYaricapi(kaynak);
    const yeni = await yeniHazir;
    const { pencere, ortu } = yeni;
    sahne.append(yeni.el);
    arkayaAl(eski, true);
    yeni.eklendi?.();
    if (azHareket()) return yeni;
    const p = profil();
    ortu.animate([{ opacity: 0 }, { opacity: 1 }], { duration: PENCERE.ac, easing: CIKIS });
    if (dar()) {
      await pencere.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 380, easing: SIKI }).finished;
      return yeni;
    }
    const w = pencere.getBoundingClientRect();
    pencere.style.opacity = '0';
    perde = perdeKur({ dis: renk, ic: renk, r: kart });
    // Halka köşelerden çıkarken pencere perdenin yerini devralır: arada boş, siyah bir an kalmaz.
    const devir = Math.round(PENCERE.ac * 0.55);
    const buyume = perde.animate(pencereKareleri(p, kart, kartYaricap, w, koseYaricapi(pencere)),
      { duration: PENCERE.ac, easing: p.egri, fill: 'forwards' }).finished;
    const sonme = perde.animate([{ opacity: 1 }, { opacity: 0 }],
      { delay: devir, duration: PENCERE.icerik, easing: 'ease-out', fill: 'forwards' }).finished;
    const gelis = pencere.animate([{ opacity: 0, transform: 'scale(.975)' }, { opacity: 1, offset: 0.25 }, { opacity: 1, transform: 'none' }],
      { delay: devir, duration: PENCERE.icerik, easing: CIKIS, fill: 'backwards' }).finished;
    pencere.style.opacity = '';
    await Promise.all([buyume, sonme, gelis]);
    return yeni;
  } finally {
    perde?.remove();
    bitir();
  }
}

/** Pencereden karta geri: örtü kalkar, klasör öne gelir. Dönüş: klasör görünümü. */
export async function pencereKapat({ eski, hedefBul, renk }) {
  basla();
  const { alt, pencere, ortu } = eski;
  let perde = null;
  try {
    alt.guncelle(eski.klasor); // pencerede yapılan değişiklik kartta hemen görünsün
    if (!azHareket()) {
      const p = profil();
      const kart = hedefBul(alt);
      const ortuGit = () => ortu.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PENCERE.kapat, easing: p.egri, fill: 'forwards' });
      if (dar()) {
        ortuGit();
        arkayaAl(alt, false);
        await pencere.animate([{ transform: 'none' }, { transform: 'translateY(100%)' }],
          { duration: 280, easing: GIRIS, fill: 'forwards' }).finished;
      } else {
        const kareler = pencereKareleri(p, olceksizKutu(kart), koseYaricapi(kart), pencere.getBoundingClientRect(), koseYaricapi(pencere)).reverse();
        if (!p.duzPerde) kareler[0]['--c'] = `${parseInt(kareler[0]['--c'], 10) - 34}%`; // halka daha baştan köşelerde: pencerenin kenarı kaybolmaz
        perde = perdeKur({ dis: renk, ic: renk, r: pencere.getBoundingClientRect() });
        Object.entries(kareler[0]).forEach(([ad, deger]) => (ad === 'clipPath' ? perde.style.clipPath = deger : perde.style.setProperty(ad, deger)));
        await perde.animate([{ opacity: 0 }, { opacity: 1 }], { duration: PENCERE.sol, easing: GIRIS }).finished;
        pencere.style.visibility = 'hidden';
        ortuGit();
        arkayaAl(alt, false);
        await perde.animate(kareler, { duration: PENCERE.kapat, easing: p.egri, fill: 'forwards' }).finished;
        const sonen = perde;
        perde = null;
        sonen.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: CIKIS, fill: 'forwards' })
          .finished.finally(() => sonen.remove());
      }
    }
    arkayaAl(alt, false);
    eski.el.remove();
    eski.yik();
    alt.guncelle(eski.klasor); // yik boş kalan notu bırakır: sayı doğru olsun
    return alt;
  } finally {
    perde?.remove();
    bitir();
  }
}

/** Aynı klasörün bir penceresinden ötekine (bağlantı, arama): klasör ve örtü yerinde, pencereler yer değiştirir. */
export async function pencereDegis({ sahne, eski, yeniHazir }) {
  basla();
  try {
    const yeni = await yeniHazir;
    if (!azHareket()) {
      await eski.pencere.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.985)' }],
        { duration: 180, easing: GIRIS, fill: 'forwards' }).finished;
    }
    eski.el.remove();
    eski.yik();
    sahne.append(yeni.el);
    yeni.eklendi?.();
    if (!azHareket()) {
      await yeni.pencere.animate([{ opacity: 0, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }],
        { duration: 280, easing: CIKIS }).finished;
    }
    return yeni;
  } finally {
    bitir();
  }
}

/** İlk açılış: siyahtan beliriş. */
export async function belir({ sahne, yeniHazir }) {
  const yeni = await yeniHazir;
  sahneyeKoy(sahne, yeni);
  if (!azHareket()) {
    await yeni.el.animate([{ opacity: 0, transform: 'scale(1.02)' }, { opacity: 1, transform: 'scale(1)' }],
      { duration: profil().belirme, easing: profil().cikis }).finished;
  }
  return yeni;
}
