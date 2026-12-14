// Not görünümü: isaretleme.js'in ürettiği ağacı DOM'a çevirir. Formül (KaTeX) yalnız notta formül varsa,
// yerel kopyadan (vendor/katex, çevrimdışı da çalışır) tembel yüklenir.

import { ayristir, formulVarMi } from './isaretleme.js';

const KATEX_JS = new URL('../vendor/katex/katex.min.js', import.meta.url).href;
const KATEX_CSS = new URL('../vendor/katex/katex.css', import.meta.url).href;
let katexSozu = null;

/** KaTeX'i bir kez yükler (betik + stil); başarısızsa sonraki denemede yeniden dener. */
export function katexYukle() {
  katexSozu ||= new Promise((coz, reddet) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = KATEX_CSS;
    const js = document.createElement('script');
    js.src = KATEX_JS;
    js.onload = () => coz(window.katex);
    js.onerror = () => {
      katexSozu = null;
      js.remove();
      reddet(new Error('KaTeX yüklenemedi'));
    };
    document.head.append(css, js);
  });
  return katexSozu;
}

function oge(etiket, ...cocuklar) {
  const e = document.createElement(etiket);
  e.append(...cocuklar);
  return e;
}

function formul(tex, blok, katex) {
  const kap = document.createElement(blok ? 'div' : 'span');
  kap.className = blok ? 'formul formul-blok' : 'formul';
  try {
    if (!katex) throw new Error('KaTeX yok');
    // KaTeX'in kendi ürettiği işaretleme; trust kapalı (\href, \includegraphics vb. çalışmaz)
    kap.innerHTML = katex.renderToString(tex, {
      displayMode: blok, throwOnError: false, trust: false, strict: false, maxExpand: 500, maxSize: 50, output: 'htmlAndMathml',
    });
  } catch {
    kap.classList.add('formul-ham');
    kap.textContent = blok ? `$$${tex}$$` : `$${tex}$`;
  }
  return kap;
}

function icerik(dugumler, katex) {
  return dugumler.map((d) => {
    switch (d.t) {
      case 'text': return document.createTextNode(d.v);
      case 'br': return document.createElement('br');
      case 'code': return oge('code', d.v);
      case 'strong': return oge('strong', ...icerik(d.c, katex));
      case 'em': return oge('em', ...icerik(d.c, katex));
      case 'del': return oge('del', ...icerik(d.c, katex));
      case 'math': return formul(d.v, false, katex);
      case 'link': {
        const a = oge('a', ...icerik(d.c, katex));
        a.href = d.href; // ayrıştırıcı yalnız http/https geçirir
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        return a;
      }
      default: return document.createTextNode('');
    }
  });
}

function blok(b, katex, gorevDegistir) {
  switch (b.t) {
    case 'h': return oge(`h${b.n + 1}`, ...icerik(b.c, katex)); // sayfa başlığı h1 kalsın
    case 'p': return oge('p', ...icerik(b.c, katex));
    case 'ul':
    case 'ol': return oge(b.t, ...b.items.map((m) => oge('li', ...icerik(m, katex))));
    case 'checklist': {
      const ul = oge('ul', ...b.items.map((m) => {
        const kutu = document.createElement('input');
        kutu.type = 'checkbox';
        kutu.checked = m.bitti;
        kutu.className = 'not-gorev-kutu';
        if (gorevDegistir) {
          kutu.addEventListener('click', (o) => o.stopPropagation());
          kutu.addEventListener('change', () => gorevDegistir(m.satir, kutu.checked));
        } else {
          kutu.disabled = true;
        }
        const li = oge('li', kutu, oge('span', ...icerik(m.c, katex)));
        li.className = m.bitti ? 'not-gorev not-gorev-bitti' : 'not-gorev';
        return li;
      }));
      ul.className = 'not-gorev-liste';
      return ul;
    }
    case 'table': {
      const thead = oge('thead', oge('tr', ...b.head.map((h) => oge('th', ...icerik(h, katex)))));
      const tbody = oge('tbody', ...b.rows.map((r) => oge('tr', ...r.map((h) => oge('td', ...icerik(h, katex))))));
      const kap = oge('div', oge('table', thead, tbody));
      kap.className = 'not-tablo-kap';
      return kap;
    }
    case 'quote': return oge('blockquote', ...b.c.map((x) => blok(x, katex, gorevDegistir)));
    case 'codeblock': return oge('pre', oge('code', b.v));
    case 'mathblock': return formul(b.v, true, katex);
    case 'hr': return document.createElement('hr');
    default: return document.createTextNode('');
  }
}

/**
 * Notu kutunun içinde biçimli gösterir. Formül yoksa eşzamanlıdır; varsa önce ham metinle çizer, KaTeX
 * yüklenince yenisiyle değiştirir (bu arada kutu yeniden çizilirse eski sonuç atılır).
 */
export async function isaretGoster(kutu, metin, { gorevDegistir = null } = {}) {
  const agac = ayristir(metin);
  kutu.isaretSirasi = (kutu.isaretSirasi || 0) + 1;
  const sira = kutu.isaretSirasi;
  const ciz = (katex) => kutu.replaceChildren(...agac.map((b) => blok(b, katex, gorevDegistir)));
  if (!formulVarMi(agac)) {
    ciz(null);
    return;
  }
  ciz(window.katex || null);
  if (window.katex) return;
  try {
    const katex = await katexYukle();
    if (kutu.isaretSirasi === sira) ciz(katex);
  } catch { /* ham formül metni kalır */ }
}
