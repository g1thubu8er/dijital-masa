// Ayar penceresinin "Hafıza" kartı: saklanan konuşma sayısı ve hepsini silme. Yalnız bilgisayarda (uçlar uzak kapıda yoktur).

import { api } from '../api.js';
import { bildir, el, hataBildir } from '../ortak.js';

export function hatiraIcerik() {
  const yazi = el('span', { class: 'as-satir-not', role: 'status', text: 'Okunuyor…' });
  const sil = el('button', { type: 'button', class: 'dugme as-dugme-sessiz', disabled: true, text: 'Konuşmaları sil' });
  let onayli = 0; // geri alınamaz: ikinci basış ister

  const yaz = (sayi) => {
    yazi.textContent = sayi ? `${sayi.toLocaleString('tr-TR')} konuşma saklanıyor.` : 'Saklanan konuşma yok.';
    sil.disabled = !sayi;
  };
  const vazgec = () => { clearTimeout(onayli); onayli = 0; sil.textContent = 'Konuşmaları sil'; };

  sil.addEventListener('click', async () => {
    if (!onayli) {
      sil.textContent = 'Geri alınamaz, yine de sil';
      onayli = setTimeout(vazgec, 5000);
      return;
    }
    vazgec();
    try {
      const { silinen } = await api.asistanHatiraTemizle();
      yaz(0);
      bildir(`${silinen} konuşma silindi`);
    } catch (h) { hataBildir(h); }
  });

  api.asistanHatira().then(({ sayi }) => yaz(sayi)).catch(() => { yazi.textContent = 'Sayı okunamadı.'; });
  return [el('div', { class: 'ses-dugmeler' }, yazi, sil)];
}
