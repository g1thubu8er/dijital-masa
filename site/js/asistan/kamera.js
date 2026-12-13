// Kamera: ekranın ortasında canlı önizleme; "çek" denince (ya da düğmeyle) kareyi JPEG dosyası yapar.
// Telefonda arka kamera, bilgisayarda web kamerası. getUserMedia yoksa/izin verilmezse null döner
// (çağıran, dosya seçicili yedeğe düşer).

import { el, ikon } from '../ortak.js';
import { fotografAdi } from '../yakala.js';

/**
 * @returns {Promise<null | {sonuc: Promise<File|null>, cek: () => void, iptal: () => void}>}
 * sonuc: çekilen dosya, vazgeçilirse null. null dönerse kamera açılamadı.
 */
export async function kameraAc(baslik) {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  let akis;
  try {
    akis = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false });
  } catch {
    return null;
  }
  const video = el('video', { class: 'kamera-video', autoplay: true, playsinline: true, muted: true });
  video.srcObject = akis;
  let coz;
  const sonuc = new Promise((c) => { coz = c; });
  let bitti = false;
  const bitir = (dosya) => {
    if (bitti) return;
    bitti = true;
    akis.getTracks().forEach((iz) => iz.stop());
    kok.remove();
    coz(dosya);
  };
  const cek = () => {
    if (bitti || !video.videoWidth) return;
    const tuval = document.createElement('canvas');
    tuval.width = video.videoWidth;
    tuval.height = video.videoHeight;
    tuval.getContext('2d').drawImage(video, 0, 0);
    kok.classList.add('kamera-flas');
    tuval.toBlob((blob) => {
      if (!blob) { bitir(null); return; }
      bitir(new File([blob], fotografAdi({ name: 'foto.jpg' }), { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.9);
  };
  const iptal = () => bitir(null);
  const kok = el('div', { class: 'kamera', role: 'dialog', 'aria-label': 'Kamera' },
    el('div', { class: 'kamera-ust mono' }, baslik),
    video,
    el('div', { class: 'kamera-alt' },
      el('button', { class: 'dugme', type: 'button', text: 'Vazgeç', on: { click: iptal } }),
      el('button', { class: 'dugme dugme-birincil kamera-cek', type: 'button', 'aria-label': 'Fotoğraf çek', on: { click: cek } }, ikon('kamera'), 'Çek')));
  document.body.append(kok);
  video.play().catch(() => {});
  return { sonuc, cek, iptal };
}
