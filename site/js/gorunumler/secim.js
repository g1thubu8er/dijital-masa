// Düzenleme kipi: kareleri tek tek seçip toplu işlem yapmak için ortak denetleyici
// (ana ekran: "Grupla", grup sayfası: "Gruptan çıkar").

import { el } from '../ortak.js';

/**
 * kok: görünüm kökü (.duzenleme sınıfı burada durur); izgara: karelerin kapsayıcısı.
 * eylemler: [{ ad, birincil, uygun(seciliKimlikler) -> bool, calistir(seciliKimlikler) }].
 * secilebilir(kare) -> bool: seçilemeyen kareler (ekleme karesi, grup kareleri) soluk kalır, tıklanamaz.
 * bar: alt çubuk (Bitti, seçim sayısı, eylemler); görünüm onu altlığa koyar.
 */
export function secimKur({ kok, izgara, eylemler, secilebilir = () => true }) {
  const secili = new Set();
  let acik = false;

  const sayac = el('span', { class: 'secim-sayac mono', 'aria-live': 'polite' });
  const bitti = el('button', { class: 'dugme', type: 'button', text: 'Bitti', on: { click: () => kapat() } });
  const dugmeler = eylemler.map((e) => el('button', {
    class: `dugme${e.birincil ? ' dugme-birincil' : ''}`, type: 'button', text: e.ad,
    on: { click: () => e.calistir([...secili]) },
  }));
  const bar = el('div', { class: 'secim-bar', role: 'toolbar', 'aria-label': 'Düzenleme' },
    bitti, sayac, el('div', { class: 'secim-eylemler' }, ...dugmeler));

  /** Kareleri ve çubuğu seçim durumuna göre boyar; her çizimden sonra çağrılır. */
  function yenile() {
    const varOlan = new Set();
    for (const kare of izgara.querySelectorAll('.kutu')) {
      const id = kare.dataset.id;
      const secilir = acik && secilebilir(kare);
      if (secilir) varOlan.add(id);
      const sec = secilir && secili.has(id);
      kare.classList.toggle('secili', sec);
      const bag = kare.querySelector('.kutu-bag');
      if (secilir && bag) {
        bag.setAttribute('role', 'checkbox');
        bag.setAttribute('aria-checked', String(sec));
      } else if (bag) {
        bag.removeAttribute('role');
        bag.removeAttribute('aria-checked');
      }
    }
    for (const id of [...secili]) if (!varOlan.has(id)) secili.delete(id); // silinen/kaybolan kare seçimden düşer
    sayac.textContent = secili.size ? `${secili.size} seçili` : 'Kare seç';
    eylemler.forEach((e, i) => { dugmeler[i].disabled = !e.uygun([...secili]); });
  }

  function degistir(id) {
    if (secili.has(id)) secili.delete(id);
    else secili.add(id);
    yenile();
  }

  // Düzenleme kipinde dokunmak/tıklamak karenin bağlantısını açmaz, seçer (yakalama aşaması: kare
  // kendi tıklama işleyicisinden önce yakalanır).
  izgara.addEventListener('click', (olay) => {
    if (!acik) return;
    const kare = olay.target.closest('.kutu');
    if (!kare) return;
    olay.preventDefault();
    olay.stopPropagation();
    if (secilebilir(kare)) degistir(kare.dataset.id);
  }, true);

  // Esc önce düzenleme kipini kapatır (uygulama.js'in "geri git" işleyicisi defaultPrevented görünce bırakır)
  const tus = (olay) => {
    if (olay.key !== 'Escape' || olay.defaultPrevented || document.querySelector('dialog[open]')) return;
    olay.preventDefault();
    kapat();
  };

  function ac() {
    if (acik) return;
    acik = true;
    kok.classList.add('duzenleme');
    document.addEventListener('keydown', tus, true);
    yenile();
    bitti.focus({ preventScroll: true });
  }

  function kapat() {
    if (!acik) return;
    acik = false;
    secili.clear();
    kok.classList.remove('duzenleme');
    document.removeEventListener('keydown', tus, true);
    yenile();
  }

  return {
    bar,
    ac,
    kapat,
    yenile,
    yik: () => document.removeEventListener('keydown', tus, true),
    get acik() { return acik; },
  };
}
