// Telefonda eşitleme durumu: ekranın altında küçük bir hap. Yalnız söylenecek bir şey varken görünür
// (bilgisayar kapalı, değişiklik bekliyor ya da aktarılıyor). Dokununca hemen yeniden dener.

import { esitle } from './esitle.js';
import { bildir, el } from './ortak.js';

function metin({ bekleyen, cevrimdisi, aktariliyor }) {
  if (aktariliyor && bekleyen) return `${bekleyen} değişiklik bilgisayara aktarılıyor…`;
  if (cevrimdisi && bekleyen) return `Bilgisayar kapalı · ${bekleyen} değişiklik bekliyor`;
  if (cevrimdisi) return 'Bilgisayar kapalı · son kaydedilen hal';
  if (bekleyen) return `${bekleyen} değişiklik aktarılmayı bekliyor`;
  return '';
}

export function esitlemeDurumunuKur() {
  const yazi = el('span', { class: 'esd-yazi' });
  const hap = el('button', {
    class: 'esitleme-durumu', type: 'button', hidden: true,
    title: 'Şimdi yeniden dene', 'aria-live': 'polite',
    on: { click: () => esitle() },
  }, el('span', { class: 'esd-nokta', 'aria-hidden': 'true' }), yazi);
  document.body.append(hap);

  window.addEventListener('dm:esitleme', (olay) => {
    const d = olay.detail;
    const s = metin(d);
    yazi.textContent = s;
    hap.hidden = !s;
    hap.classList.toggle('kapali', d.cevrimdisi);
    hap.classList.toggle('akiyor', d.aktariliyor);
  });

  window.addEventListener('dm:esitlendi', (olay) => {
    const { aktarilan, cakisma, hatalar } = olay.detail;
    const parcalar = [];
    if (aktarilan) parcalar.push(`${aktarilan} değişiklik bilgisayara aktarıldı`);
    if (cakisma) parcalar.push(`${cakisma} not iki yerde değişmişti; iki sürüm de saklandı`);
    if (parcalar.length) bildir(parcalar.join(' · '));
    for (const hata of hatalar.slice(0, 3)) bildir(`Aktarılamadı: ${hata}`);
  });
}
