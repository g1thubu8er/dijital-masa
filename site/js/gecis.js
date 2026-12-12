// Yakınlaşma geçişleri.
//
// İçeri: tıklanan kutunun yerinde bir "perde" doğar ve ekranı kaplayana kadar büyür.
// Perdenin içinde derin seviyenin rengi merkezden yayılır; dış renkle arasında
// siyahtan beyaza giden gri bir halka oluşur. Aynı anda eski görünüm kutunun
// merkezine doğru büyüyerek kaybolur: kamera kutunun içine dalar.
// Dışarı: aynı hareketin tersi; perde kutunun yerine geri küçülür.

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
  perde.style.setProperty('--x', `${r.left + r.width / 2}px`);
  perde.style.setProperty('--y', `${r.top + r.height / 2}px`);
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

/** Hareket azaltılmışsa ya da kaynak yoksa: kısa çapraz geçiş. */
export async function solgun({ sahne, eski, yeniHazir }) {
  basla();
  try {
    const yeni = await yeniHazir;
    yeni.el.style.opacity = '0';
    sahne.append(yeni.el);
  yeni.eklendi?.();
    const sure = azHareket() ? 1 : profil().solma;
    if (eski) await eski.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: sure, fill: 'forwards' }).finished;
    eski?.el.remove();
    eski?.yik();
    await yeni.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: sure, easing: profil().cikis }).finished;
    yeni.el.style.opacity = '';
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
  perde.style.setProperty('--x', `${r.left + r.width / 2}px`);
  perde.style.setProperty('--y', `${r.top + r.height / 2}px`);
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

/** İlk açılış: siyahtan beliriş. */
export async function belir({ sahne, yeniHazir }) {
  const yeni = await yeniHazir;
  sahne.append(yeni.el);
  yeni.eklendi?.();
  if (!azHareket()) {
    await yeni.el.animate([{ opacity: 0, transform: 'scale(1.02)' }, { opacity: 1, transform: 'scale(1)' }],
      { duration: profil().belirme, easing: profil().cikis }).finished;
  }
  return yeni;
}
