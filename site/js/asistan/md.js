// Asistan yanıtları için küçük, güvenli biçimleyici: **kalın**, `kod`, "- " / "1. " listeleri, # başlıklar.
// innerHTML kullanılmaz; her şey metin düğümü olarak kurulur (modelin çıktısı güvenilmez veridir).

import { el } from '../ortak.js';

const SATIRICI = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;

function satirIci(metin) {
  return metin.split(SATIRICI).filter(Boolean).map((parca) => {
    if (parca.startsWith('**') && parca.endsWith('**') && parca.length > 4) return el('strong', { text: parca.slice(2, -2) });
    if (parca.startsWith('`') && parca.endsWith('`') && parca.length > 2) return el('code', { text: parca.slice(1, -1) });
    return document.createTextNode(parca);
  });
}

/** Markdown metnini bir kapsayıcı düğüme çevirir. */
export function markdownCiz(metin) {
  const kok = el('div', { class: 'as-md' });
  let liste = null;
  let paragraf = [];
  const paragrafiBitir = () => {
    if (paragraf.length) kok.append(el('p', {}, ...satirIci(paragraf.join(' '))));
    paragraf = [];
  };
  for (const ham of metin.replace(/\r/g, '').split('\n')) {
    const satir = ham.trimEnd();
    const madde = satir.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    const baslik = satir.match(/^#{1,4}\s+(.*)$/);
    if (madde) {
      paragrafiBitir();
      const sirali = /^\s*\d/.test(satir);
      if (!liste || liste.sirali !== sirali) {
        liste = { sirali, dugum: el(sirali ? 'ol' : 'ul') };
        kok.append(liste.dugum);
      }
      liste.dugum.append(el('li', {}, ...satirIci(madde[1])));
    } else if (baslik) {
      paragrafiBitir();
      liste = null;
      kok.append(el('p', { class: 'as-md-baslik' }, ...satirIci(baslik[1])));
    } else if (!satir.trim()) {
      paragrafiBitir();
      liste = null;
    } else {
      liste = null;
      paragraf.push(satir.trim());
    }
  }
  paragrafiBitir();
  return kok;
}
