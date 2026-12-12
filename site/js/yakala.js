// Hızlı yakalama: dokunmatik cihazda tek dokunuşla kamera ya da mikrofon.
//   * Fotoğraf: cihaz kamerası açılır, çekilen görsel klasörün Görseller bölümüne yüklenir
//     (telefonda bilgisayar kapalıysa kuyruğa girer, api.yukle bunu halleder).
//   * Ses: Ses paneli açılır ve kayıt hemen başlar (ctx.hemenKayit, gorunumler/panel.js).

import { bildir, el, ikon } from './ortak.js';
import { dosyalariYukle } from './yukleyici.js';

/** Parmakla kullanılan cihaz (telefon, tablet): kamera düğmeleri yalnız orada anlamlıdır. */
export const dokunmatikMi = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches;

const iki = (n) => String(n).padStart(2, '0');

/** Kameranın verdiği "image.jpg" yerine tarihli ad: "Fotoğraf 2026-12-12 20.45.12.jpg". */
export function fotografAdi(dosya, an = new Date()) {
  const uzanti = (dosya.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const gun = `${an.getFullYear()}-${iki(an.getMonth() + 1)}-${iki(an.getDate())}`;
  return `Fotoğraf ${gun} ${iki(an.getHours())}.${iki(an.getMinutes())}.${iki(an.getSeconds())}.${uzanti}`;
}

/** Kamerayı açar; çekilenleri klasörün Görseller bölümüne yükler. Dönüş: yüklenenler ([] = vazgeçildi). */
export function fotografCek(klasorId) {
  return new Promise((coz) => {
    const girdi = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
    girdi.addEventListener('change', async () => {
      const an = Date.now();
      // aynı saniyede birden çok dosya gelirse adlar çakışmasın
      const dosyalar = [...girdi.files].map((d, i) => new File([d], fotografAdi(d, new Date(an + i * 1000)), { type: d.type }));
      girdi.remove();
      coz(dosyalar.length ? await dosyalariYukle(klasorId, dosyalar, 'gorsel') : []);
    });
    girdi.addEventListener('cancel', () => { girdi.remove(); coz([]); });
    document.body.append(girdi);
    girdi.click();
  });
}

/**
 * Klasör ekranının altındaki çubuk (yalnız dokunmatikte). ses: Ses panelini kayıt açık açar;
 * yuklendi: fotoğraf yüklenince ekran verisini tazelemek için.
 */
export function yakalamaCubugu(klasorId, { ses, yuklendi }) {
  if (!dokunmatikMi()) return null;
  const cek = async () => {
    const sonuc = await fotografCek(klasorId);
    if (!sonuc.length) return;
    bildir(sonuc.length === 1 ? 'Fotoğraf Görseller’e eklendi' : `${sonuc.length} fotoğraf Görseller’e eklendi`);
    yuklendi();
  };
  return el('div', { class: 'yakala', role: 'group', 'aria-label': 'Hızlı yakalama' },
    el('button', { class: 'dugme dugme-birincil yakala-dugme', type: 'button', on: { click: cek } }, ikon('kamera'), 'Fotoğraf'),
    el('button', { class: 'dugme yakala-dugme', type: 'button', on: { click: ses } }, ikon('mikrofon'), 'Ses'));
}
