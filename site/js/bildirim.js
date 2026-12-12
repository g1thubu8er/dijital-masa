// Telefona bildirim: hatırlatmalar bilgisayar kapalıyken de telefona (Web Push) gelsin.
// Akış: bilgisayar rölenin VAPID açık anahtarını verir → bu telefon abone olur → abonelik bilgisayara yazılır
// (cihaz kaydında durur) → bilgisayar hatırlatma vakitlerini röleye bırakır → röle vakti gelince bildirim yollar.
// Bildirimi gösteren sw.js'tir.

import { api } from './api.js';
import { bildir, el, hataBildir, pencereKur } from './ortak.js';

const destekleniyor = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;

function b64uCoz(metin) {
  const t = metin.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(t + '='.repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

// Tarayıcı bir kez engelleyince site yeniden soramaz; izin yalnız ayarlardan açılır.
const ENGELLI_YONERGE = 'Bildirim izni engellenmiş; tarayıcı bunu uygulamadan açtırmıyor. '
  + 'Chrome’da: ⋮ menüsü → Ayarlar → Site ayarları → Bildirimler → bu siteyi bulup “İzin ver” yap. '
  + 'Ana ekrandaki uygulamadaysan: uygulama simgesine uzun bas → Uygulama bilgisi → Bildirimler → aç. '
  + 'Döndüğünde bu pencere kendiliğinden güncellenir.';

const ayni = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

async function mevcutAbone() {
  const kayit = await navigator.serviceWorker.ready;
  return { kayit, abone: await kayit.pushManager.getSubscription() };
}

/** Bildirim açık mı: abonelik var ve bilgisayarın şu anki anahtarıyla yapılmış mı. */
async function acikMi() {
  if (!destekleniyor() || Notification.permission !== 'granted') return false;
  const { abone } = await mevcutAbone();
  return Boolean(abone);
}

async function ac() {
  // İzin, tıklamanın hemen içinde (ağ çağrısından ÖNCE) istenir: araya ağ gecikmesi girerse Chrome (Android)
  // kullanıcı etkileşimini yok sayıp isteği sessizce engelleyebilir.
  if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') {
    throw new Error('Bildirim izni verilmedi');
  }
  const anahtar = await api.pushAnahtar();
  const { kayit, abone: eski } = await mevcutAbone();
  const istenen = b64uCoz(anahtar);
  let abone = eski;
  if (abone && !ayni(new Uint8Array(abone.options.applicationServerKey || []), istenen)) {
    await abone.unsubscribe(); // röle anahtarı değişmiş: eski abonelik işe yaramaz
    abone = null;
  }
  abone ||= await kayit.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: istenen });
  await api.pushAbone(abone.toJSON());
}

async function kapat() {
  const { abone } = await mevcutAbone();
  await abone?.unsubscribe();
  await api.pushAboneSil();
}

export async function bildirimPenceresi() {
  const durum = el('p', { class: 'soluk bildirim-durum', 'aria-live': 'polite' });
  const anaDugme = el('button', { class: 'dugme dugme-birincil', type: 'button' });
  const deneDugme = el('button', { class: 'dugme', type: 'button', text: 'Deneme bildirimi gönder' });
  const kapatDugme = el('button', { class: 'dugme', type: 'button', text: 'Kapat' });
  const pencere = pencereKur(
    el('h2', { text: 'Telefona bildirim' }),
    el('p', { class: 'soluk', text: 'Hatırlatmaların vakti gelince bu telefona bildirim gelir; bilgisayar kapalı olsa da. Bunun için hatırlatma metinleri ve vakitleri bulut rölesinde saklanır (Cloudflare).' }),
    durum,
    el('div', { class: 'pencere-eylemler' }, deneDugme, anaDugme, kapatDugme));
  pencere.classList.add('bildirim-ayar');
  pencere.setAttribute('aria-label', 'Telefona bildirim');

  async function yenile() {
    if (!destekleniyor()) {
      durum.textContent = 'Bu tarayıcı bildirimi desteklemiyor. iPhone’da uygulamayı önce ana ekrana ekleyip oradan aç (iOS 16.4 ve üstü).';
      anaDugme.hidden = true;
      deneDugme.hidden = true;
      return;
    }
    if (Notification.permission === 'denied') {
      durum.textContent = ENGELLI_YONERGE;
      anaDugme.hidden = true;
      deneDugme.hidden = true;
      return;
    }
    const acik = await acikMi().catch(() => false);
    durum.textContent = acik ? 'Bildirim bu telefonda açık.' : 'Bildirim bu telefonda kapalı.';
    anaDugme.textContent = acik ? 'Kapat' : 'Aç';
    anaDugme.dataset.acik = acik ? '1' : '';
    anaDugme.hidden = false;
    deneDugme.hidden = !acik;
  }

  async function isle(dugme, is) {
    dugme.disabled = true;
    try {
      await is();
    } catch (h) {
      hataBildir(h);
    } finally {
      dugme.disabled = false;
      await yenile();
    }
  }

  // İzin ayarlardan değişince (ya da ayarlardan dönülünce) pencere kendini günceller.
  const gorunurluk = () => { if (!document.hidden) yenile(); };
  document.addEventListener('visibilitychange', gorunurluk);
  let izinNesnesi = null;
  navigator.permissions?.query({ name: 'notifications' })
    .then((n) => { izinNesnesi = n; n.addEventListener('change', yenile); })
    .catch(() => {});
  pencere.addEventListener('close', () => {
    document.removeEventListener('visibilitychange', gorunurluk);
    izinNesnesi?.removeEventListener('change', yenile);
  });

  anaDugme.addEventListener('click', () => isle(anaDugme, async () => {
    if (anaDugme.dataset.acik) {
      await kapat();
      bildir('Bildirim kapatıldı');
    } else {
      await ac();
      bildir('Bildirim açıldı');
    }
  }));
  deneDugme.addEventListener('click', () => isle(deneDugme, async () => {
    await api.pushDene();
    bildir('Birkaç saniye içinde bir deneme bildirimi gelmeli');
  }));
  kapatDugme.addEventListener('click', () => pencere.close());
  await yenile();
  pencere.showModal();
  kapatDugme.focus();
}

export { destekleniyor as bildirimDestekleniyor };
