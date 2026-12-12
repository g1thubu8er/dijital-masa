// Dosya yükleme: sıralı yükleme, ince ilerleme çizgisi, sürükle-bırak alanı, kategori tahmini.

import { api } from './api.js';
import { bildir, el } from './ortak.js';

const UZANTILAR = {
  pdf: ['pdf'],
  gorsel: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'svg'],
  ses: ['webm', 'ogg', 'oga', 'opus', 'mp3', 'm4a', 'aac', 'wav', 'flac'],
};

export const KABUL = {
  pdf: '.pdf,application/pdf',
  gorsel: UZANTILAR.gorsel.map((u) => `.${u}`).join(','),
  ses: UZANTILAR.ses.map((u) => `.${u}`).join(','),
  dosya: '',
};

export function kategoriBul(dosya) {
  const uz = dosya.name.split('.').pop().toLowerCase();
  for (const [kat, liste] of Object.entries(UZANTILAR)) if (liste.includes(uz)) return kat;
  return 'dosya';
}

export function uygunMu(kat, dosya) {
  return kat === 'dosya' || kategoriBul(dosya) === kat;
}

let cizgi = null;
function ilerlemeGoster(oran) {
  if (!cizgi) {
    cizgi = el('div', { class: 'ilerleme', hidden: true });
    document.body.append(cizgi);
  }
  cizgi.hidden = oran === null;
  if (oran !== null) cizgi.style.setProperty('--oran', String(oran));
}

/**
 * Dosyaları sırayla yükler. kat verilmezse her dosyanın kategorisi uzantıdan bulunur.
 * Dönüş: [{kat, oge}] başarılı yüklemeler.
 */
export async function dosyalariYukle(klasorId, dosyalar, kat = null) {
  const liste = [...dosyalar];
  const reddedilen = kat ? liste.filter((d) => !uygunMu(kat, d)) : [];
  const yuklenecek = liste.filter((d) => !reddedilen.includes(d));
  if (reddedilen.length) bildir(`${reddedilen.length} dosya bu bölüme uygun değil, atlandı`);
  const toplam = yuklenecek.reduce((t, d) => t + d.size, 0) || 1;
  let biten = 0;
  const sonuc = [];
  ilerlemeGoster(0);
  for (const dosya of yuklenecek) {
    const hedef = kat || kategoriBul(dosya);
    try {
      const oge = await api.yukle(klasorId, hedef, dosya, {
        ilerleme: (o) => ilerlemeGoster((biten + o * dosya.size) / toplam),
      });
      sonuc.push({ kat: hedef, oge });
    } catch (hata) {
      bildir(`${dosya.name}: ${hata.message}`);
    }
    biten += dosya.size;
  }
  ilerlemeGoster(1);
  setTimeout(() => ilerlemeGoster(null), 300);
  return sonuc;
}

/** Gizli dosya seçicisini açar; seçilen dosyalarla sec(dosyalar) çağrılır. */
export function dosyaSec(kabul, sec) {
  const girdi = el('input', { type: 'file', multiple: true, accept: kabul || null, hidden: true });
  girdi.addEventListener('change', () => {
    if (girdi.files.length) sec([...girdi.files]);
    girdi.remove();
  });
  document.body.append(girdi);
  girdi.click();
}

/** Öğenin üzerine dosya bırakılabilmesini sağlar; geri dönen fonksiyon dinleyicileri kaldırır. */
export function birakmaAlani(alan, birak) {
  let derinlik = 0;
  const dosyaMi = (olay) => [...(olay.dataTransfer?.types || [])].includes('Files');
  const gir = (olay) => {
    if (!dosyaMi(olay)) return;
    olay.preventDefault();
    derinlik += 1;
    alan.classList.add('birakiliyor');
  };
  const ustunde = (olay) => {
    if (!dosyaMi(olay)) return;
    olay.preventDefault();
    olay.dataTransfer.dropEffect = 'copy';
  };
  const cik = () => {
    derinlik = Math.max(0, derinlik - 1);
    if (!derinlik) alan.classList.remove('birakiliyor');
  };
  const bir = (olay) => {
    if (!dosyaMi(olay)) return;
    olay.preventDefault();
    derinlik = 0;
    alan.classList.remove('birakiliyor');
    if (olay.dataTransfer.files.length) birak([...olay.dataTransfer.files], olay);
  };
  alan.addEventListener('dragenter', gir);
  alan.addEventListener('dragover', ustunde);
  alan.addEventListener('dragleave', cik);
  alan.addEventListener('drop', bir);
  return () => {
    alan.removeEventListener('dragenter', gir);
    alan.removeEventListener('dragover', ustunde);
    alan.removeEventListener('dragleave', cik);
    alan.removeEventListener('drop', bir);
  };
}
