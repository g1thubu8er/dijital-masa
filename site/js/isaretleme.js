// Not metni için küçük, güvenli Markdown + LaTeX ($...$, $$...$$) ayrıştırıcısı.
// Yalnız veri üretir (düğüm ağacı); DOM'a çevirme isaretci.js'te. HTML hiç üretilmez: metin her zaman
// textContent ile yazıldığı için notun içindeki <script> gibi şeyler düz yazı kalır.
//
// Desteklenen: başlık (# - ####), kalın/eğik/üstü çizili, `kod` ve ``` çitli kod, liste, alıntı, yatay çizgi,
// [bağlantı](https://…) ve çıplak https adresleri (yalnız http/https), satır içi $…$ ve blok $$…$$ formül.

const KACIS = '\\`*_{}[]()#+-.!$~>|';
const HARF_SAYI = /[\p{L}\p{N}]/u;
const BOSLUK = /\s/;

/** Metindeki satır içi öğeleri düğümlere ayırır: text, code, math, strong, em, del, link. */
export function satirIci(s) {
  const dugumler = [];
  let metin = '';
  const bosalt = () => {
    if (metin) dugumler.push({ t: 'text', v: metin });
    metin = '';
  };
  const ekle = (dugum) => {
    bosalt();
    dugumler.push(dugum);
  };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\' && i + 1 < s.length && KACIS.includes(s[i + 1])) {
      metin += s[i + 1];
      i += 2;
      continue;
    }
    if (c === '`') {
      const say = s.slice(i).match(/^`+/)[0].length;
      const son = s.indexOf('`'.repeat(say), i + say);
      if (son > i + say) {
        ekle({ t: 'code', v: s.slice(i + say, son).trim() });
        i = son + say;
        continue;
      }
    }
    if (c === '$' && i + 1 < s.length && !BOSLUK.test(s[i + 1]) && s[i + 1] !== '$') {
      let j = i + 1;
      for (; j < s.length; j += 1) {
        if (s[j] === '\\') { j += 1; continue; }
        // kapanış: önünde boşluk yok, ardında rakam yok ("5$ ve 6$" fiyat sayılır, formül değil)
        if (s[j] === '$' && !BOSLUK.test(s[j - 1]) && !/\d/.test(s[j + 1] ?? '')) break;
      }
      if (j < s.length) {
        ekle({ t: 'math', v: s.slice(i + 1, j) });
        i = j + 1;
        continue;
      }
    }
    const cift = [['**', 'strong'], ['__', 'strong'], ['~~', 'del']].find(([m]) => s.startsWith(m, i));
    if (cift) {
      const [isaret, tur] = cift;
      const son = s.indexOf(isaret, i + 2);
      if (son > i + 2 && !BOSLUK.test(s[i + 2])) {
        ekle({ t: tur, c: satirIci(s.slice(i + 2, son)) });
        i = son + 2;
        continue;
      }
    }
    if ((c === '*' || c === '_') && i + 1 < s.length && !BOSLUK.test(s[i + 1]) && s[i + 1] !== c) {
      // _ kelime ortasında eğiklik değil (snake_case); * her yerde
      const solOk = c === '*' || i === 0 || !HARF_SAYI.test(s[i - 1]);
      let son = -1;
      for (let j = i + 1; solOk && j < s.length; j += 1) {
        if (s[j] === '\\') { j += 1; continue; }
        if (s[j] === c && !BOSLUK.test(s[j - 1]) && s[j + 1] !== c && (c === '*' || !HARF_SAYI.test(s[j + 1] ?? ''))) { son = j; break; }
      }
      if (son > i + 1) {
        ekle({ t: 'em', c: satirIci(s.slice(i + 1, son)) });
        i = son + 1;
        continue;
      }
    }
    if (c === '[') {
      const m = s.slice(i).match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/);
      if (m) {
        ekle({ t: 'link', href: m[2], c: satirIci(m[1]) });
        i += m[0].length;
        continue;
      }
    }
    if (c === 'h' && (i === 0 || !HARF_SAYI.test(s[i - 1]))) {
      const m = s.slice(i).match(/^https?:\/\/[^\s<]+/);
      if (m) {
        const adres = m[0].replace(/[.,;:!?)\]]+$/, '');
        ekle({ t: 'link', href: adres, c: [{ t: 'text', v: adres }] });
        i += adres.length;
        continue;
      }
    }
    metin += c;
    i += 1;
  }
  bosalt();
  return dugumler;
}

const CIT = /^\s*```(\S*)\s*$/;
const BASLIK = /^\s{0,3}(#{1,4})\s+(.+?)\s*#*\s*$/;
const CIZGI = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const ALINTI = /^\s*>/;
const GOREV = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/;
const MADDE = /^\s*([-*+]|\d+[.)])\s+(.*)$/;
const TABLO_AYRAC = /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+(?:\s*:?-{3,}:?\s*)?\|?\s*$/;

function tabloHucreleri(satir) {
  return satir.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((h) => satirIci(h.trim()));
}

function tabloBasi(satirlar, i) {
  return i + 1 < satirlar.length && satirlar[i].includes('|') && TABLO_AYRAC.test(satirlar[i + 1]);
}

/** Satır, yeni bir blok başlatıyor mu? (paragraf burada biter) */
function blokBasi(s, satirlar = null, i = 0) {
  return CIT.test(s) || BASLIK.test(s) || CIZGI.test(s) || ALINTI.test(s) || GOREV.test(s) || MADDE.test(s)
    || s.trim().startsWith('$$') || (satirlar ? tabloBasi(satirlar, i) : false);
}

/** Kapanışı olan $$ bloğunu okur: { v, sonra } (sonra: sıradaki satır indeksi) ya da null. */
function formulBlogu(satirlar, bas) {
  const ilk = satirlar[bas].trim().slice(2);
  const tek = ilk.indexOf('$$');
  if (tek >= 0) return { v: ilk.slice(0, tek).trim(), sonra: bas + 1 };
  const parca = [ilk];
  for (let i = bas + 1; i < satirlar.length; i += 1) {
    const kapanis = satirlar[i].indexOf('$$');
    if (kapanis >= 0) {
      parca.push(satirlar[i].slice(0, kapanis));
      return { v: parca.join('\n').trim(), sonra: i + 1 };
    }
    parca.push(satirlar[i]);
  }
  return null; // kapanmamış: düz paragraf say (yazarken tüm notu formüle çevirmesin)
}

function bloklar(satirlar) {
  const cikti = [];
  let i = 0;
  while (i < satirlar.length) {
    const s = satirlar[i];
    if (!s.trim()) { i += 1; continue; }
    let m = s.match(CIT);
    if (m) {
      const kod = [];
      i += 1;
      while (i < satirlar.length && !/^\s*```\s*$/.test(satirlar[i])) { kod.push(satirlar[i]); i += 1; }
      i += 1;
      cikti.push({ t: 'codeblock', lang: m[1], v: kod.join('\n') });
      continue;
    }
    if (s.trim().startsWith('$$')) {
      const f = formulBlogu(satirlar, i);
      if (f) {
        cikti.push({ t: 'mathblock', v: f.v });
        i = f.sonra;
        continue;
      }
    }
    if ((m = s.match(BASLIK))) {
      cikti.push({ t: 'h', n: m[1].length, c: satirIci(m[2]) });
      i += 1;
      continue;
    }
    if (CIZGI.test(s)) {
      cikti.push({ t: 'hr' });
      i += 1;
      continue;
    }
    if (ALINTI.test(s)) {
      const ic = [];
      while (i < satirlar.length && ALINTI.test(satirlar[i])) { ic.push(satirlar[i].replace(/^\s*>\s?/, '')); i += 1; }
      cikti.push({ t: 'quote', c: bloklar(ic) });
      continue;
    }
    if (tabloBasi(satirlar, i)) {
      const head = tabloHucreleri(satirlar[i]);
      i += 2;
      const rows = [];
      while (i < satirlar.length && satirlar[i].trim() && satirlar[i].includes('|') && !blokBasi(satirlar[i])) {
        rows.push(tabloHucreleri(satirlar[i]));
        i += 1;
      }
      cikti.push({ t: 'table', head, rows });
      continue;
    }
    if ((m = s.match(GOREV))) {
      const items = [];
      while (i < satirlar.length && (m = satirlar[i].match(GOREV))) {
        items.push({ bitti: m[1].toLowerCase() === 'x', satir: i, c: satirIci(m[2]) });
        i += 1;
      }
      cikti.push({ t: 'checklist', items });
      continue;
    }
    if ((m = s.match(MADDE))) {
      const sirali = /\d/.test(m[1]);
      const maddeler = [];
      while (i < satirlar.length && (m = satirlar[i].match(MADDE)) && !CIZGI.test(satirlar[i]) && !GOREV.test(satirlar[i]) && /\d/.test(m[1]) === sirali) {
        maddeler.push(satirIci(m[2]));
        i += 1;
      }
      cikti.push({ t: sirali ? 'ol' : 'ul', items: maddeler });
      continue;
    }
    const satir = [];
    while (i < satirlar.length && satirlar[i].trim() && (!satir.length || !blokBasi(satirlar[i], satirlar, i))) {
      satir.push(satirlar[i]);
      i += 1;
    }
    const c = satir.flatMap((x, k) => (k ? [{ t: 'br' }, ...satirIci(x.trim())] : satirIci(x.trim())));
    cikti.push({ t: 'p', c });
  }
  return cikti;
}

/** Not metnini blok ağacına çevirir. */
export function ayristir(metin) {
  return bloklar(String(metin).replace(/\r\n?/g, '\n').split('\n'));
}

/** Ağaçta formül var mı? (KaTeX yalnız o zaman yüklenir.) */
export function formulVarMi(dugumler) {
  return dugumler.some((d) => d.t === 'math' || d.t === 'mathblock'
    || (d.c && formulVarMi(d.c))
    || (d.items && d.items.some((x) => formulVarMi(Array.isArray(x) ? x : x.c || [])))
    || (d.head && d.head.some((h) => formulVarMi(h)))
    || (d.rows && d.rows.some((r) => r.some((h) => formulVarMi(h)))));
}
