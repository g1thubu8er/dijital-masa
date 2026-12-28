// Eşitleme: telefonda bekleyen değişiklikleri bilgisayara, kuyruktaki sırayla gönderir.
//
// Ne zaman: açılışta, internet gelince, uygulama öne gelince, bekleyen varken 20 sn'de bir, ve
// herhangi bir okuma bilgisayara ulaştığında. Her öge kendi işlem kimliğiyle (X-Islem) gider; yanıt
// yolda kaybolup aynı öge yeniden gönderilse de bilgisayar onu bir kez uygular. Bilgisayar ögeyi
// reddederse (ör. klasör o arada bilgisayarda silinmiş) öge atlanır ve kullanıcıya bildirilir.
//
// Durum 'dm:esitleme' olayıyla yayınlanır: { bekleyen, cevrimdisi, aktariliyor }.

import { kuyruk, kuyruktanCikar } from './kuyruk.js';
import { eslesmeGerekti, sunucuKoku, uzakMi, yetkiBasliklari } from './uzak.js';

const DENEME_ARALIGI_MS = 20_000;
// Uzak kipte röle, uyuyan bilgisayarı beklerken isteği 30 sn'ye kadar tutabilir; telefon o kadar
// beklemeden kayıtlı veriye dönsün diye JSON istekleri bu sürede kesilir (dosya yüklemeleri hariç).
const ISTEK_ZAMAN_ASIMI_MS = 8_000;

let aktariliyor = false;
let cevrimdisi = false;

function yayinla() {
  window.dispatchEvent(new CustomEvent('dm:esitleme', {
    detail: { bekleyen: kuyruk().length, cevrimdisi, aktariliyor },
  }));
}

export const cevrimdisiMi = () => cevrimdisi;

export function cevrimdisiAyarla(deger) {
  if (cevrimdisi === deger) return;
  cevrimdisi = deger;
  yayinla();
}

/** Bilgisayar geri geldi: ekrandaki kayıtlı kopya tazelensin (kuyruk varsa bunu dm:esitlendi yapar). */
function geriGeldi() {
  cevrimdisiAyarla(false);
  if (!kuyruk().length) window.dispatchEvent(new Event('dm:yenile'));
}

/** Bilgisayar kapalı mı: ağ hatası, Worker'ın 502-504'ü ya da rölenin "bilgisayar bağlı değil" yanıtı. */
export const ulasilamaz = (yanit) => (yanit.status >= 502 && yanit.status <= 504)
  || yanit.headers.get('X-Masa-Cevrimdisi') === '1';

/** fetch; uzak kipte yanıtın BAŞLIKLARI sınırlı sürede gelmezse keser. Süre başlıklar gelince biter:
 * gövde yavaş inse de kesilmez (kesilseydi json() sessizce boş dönüp önbelleği ezerdi). */
export async function sinirliFetch(adres, secenek = {}, sure = ISTEK_ZAMAN_ASIMI_MS) {
  if (!uzakMi()) return fetch(adres, secenek);
  const denetci = new AbortController();
  const zaman = setTimeout(() => denetci.abort(), sure);
  try {
    return await fetch(adres, { ...secenek, signal: denetci.signal });
  } finally {
    clearTimeout(zaman);
  }
}

/** Tek kuyruk ögesini gönderir. Sonuç: tamam | ulasilamadi | yetki | hata. */
export async function gonder(oge) {
  // işlem kimliği yalnız kuyruğa giren (telefondaki) yazmalarda var; yoksa başlık hiç gitmez
  // (fetch null'ı "null" yazısına çevirir, sunucu da onu geçersiz kimlik diye reddeder)
  const basliklar = {
    'X-Tezgah': '1', ...(oge.kimlik ? { 'X-Islem': oge.kimlik } : {}), ...yetkiBasliklari(), ...(oge.basliklar || {}),
  };
  let govde;
  if (oge.dosya) {
    govde = oge.dosya;
    basliklar['Content-Type'] = 'application/octet-stream';
  } else if (oge.govde !== undefined) {
    govde = JSON.stringify(oge.govde);
    basliklar['Content-Type'] = 'application/json';
  }
  let yanit;
  try {
    const gonderici = oge.dosya ? fetch : sinirliFetch; // dosya yüklemesi uzun sürebilir: sınırsız
    const keepalive = Boolean(oge.ek?.keepalive) && typeof govde === 'string' && govde.length < 60_000;
    yanit = await gonderici(sunucuKoku() + oge.yol, { method: oge.yontem, headers: basliklar, body: govde, ...(keepalive ? { keepalive: true } : {}) });
  } catch {
    return { durum: 'ulasilamadi' };
  }
  if (ulasilamaz(yanit)) return { durum: 'ulasilamadi' };
  const veri = await yanit.json().catch(() => ({}));
  if (yanit.status === 401 && uzakMi()) return { durum: 'yetki' };
  if (!yanit.ok) return { durum: 'hata', kod: yanit.status, mesaj: veri.hata || `İstek başarısız (${yanit.status})` };
  return { durum: 'tamam', veri };
}

function aciklama(oge) {
  return oge.ek?.aciklama || `${oge.yontem} ${decodeURIComponent(oge.yol)}`;
}

/** Kuyruğu baştan sona gönderir; bilgisayar kapalıysa ilk ögede durur, sonra yeniden denenir. */
export async function esitle() {
  if (aktariliyor || !kuyruk().length) return;
  aktariliyor = true;
  yayinla();
  let aktarilan = 0;
  let cakisma = 0;
  const hatalar = [];
  const klasorler = new Set();
  try {
    while (kuyruk().length) {
      const oge = kuyruk()[0];
      oge.ucusta = true;
      const sonuc = await gonder(oge);
      oge.ucusta = false;
      if (sonuc.durum === 'ulasilamadi') {
        cevrimdisiAyarla(true);
        break;
      }
      if (sonuc.durum === 'yetki') {
        eslesmeGerekti(); // kuyruk silinmez: yeniden eşleşince gönderilir
        break;
      }
      cevrimdisiAyarla(false);
      if (sonuc.durum === 'hata') hatalar.push(`${aciklama(oge)}: ${sonuc.mesaj}`);
      else {
        aktarilan += 1;
        cakisma += sonuc.veri?.cakisma || 0;
      }
      const kid = oge.yol.match(/^\/api\/klasorler\/([0-9a-f]{8})/)?.[1] || oge.govde?.id;
      if (kid) klasorler.add(kid);
      await kuyruktanCikar(oge);
    }
  } finally {
    aktariliyor = false;
    yayinla();
  }
  if (aktarilan || hatalar.length) {
    window.dispatchEvent(new CustomEvent('dm:esitlendi', {
      detail: { aktarilan, cakisma, hatalar, klasorler: [...klasorler] },
    }));
  }
}

/** Bilgisayar yeniden açıldı mı (yalnız "kapalı" iken, anahtarsız sağlık ucuyla). */
async function yokla() {
  try {
    const yanit = await sinirliFetch(`${sunucuKoku()}/api/saglik`, { cache: 'no-store' });
    if (!ulasilamaz(yanit) && yanit.ok) geriGeldi();
  } catch { /* hâlâ kapalı */ }
}

/** Bekleyeni gönder ya da bilgisayar açılmış mı diye bak (zamanlayıcı ve ekrandaki durum hapı). */
export function dene() {
  if (document.visibilityState !== 'visible') return;
  if (kuyruk().length) esitle();
  else if (cevrimdisi) yokla();
}

/** Uygulama açılışında bir kez (yalnız telefonda). */
export function esitlemeyiBaslat() {
  window.addEventListener('online', dene);
  window.addEventListener('dm:kuyruk', yayinla);
  document.addEventListener('visibilitychange', dene);
  setInterval(dene, DENEME_ARALIGI_MS);
  yayinla();
  dene();
}
