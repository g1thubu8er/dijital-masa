// Hızlı sesli/yazılı komutlar: modele gitmeden, tarayıcıda anında çözülür ("İFTAM grubuna gir", "Devre Teorisi kartına
// not al: …", "kamerayı aç"). Burası SAF bir ayrıştırıcıdır (DOM yok, ağ yok): metin + bağlam → niyet. Çözülemeyen her
// şey null döner ve asistan modeline (Claude) gider. Eşleştirme Türkçe duyarlıdır ve konuşma tanımanın küçük
// bozulmalarını (ek farkı, "bir"/"1") tolere eder.

const HARITA = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };

/** Aynı uzunlukta sadeleştirme: küçük harf, Türkçe harfler ASCII, noktalama boşluk (dizinler özgün metinle örtüşür). */
export const sadeUz = (m) => m.toLocaleLowerCase('tr-TR').replace(/[ışğüöçâîû]/g, (c) => HARITA[c]).replace(/[^a-z0-9]/g, ' ');
export const sade = (m) => sadeUz(m).replace(/\s+/g, ' ').trim();

const SAYI = { 1: ['bir'], 2: ['iki'], 3: ['uc'], 4: ['dort'], 5: ['bes'] };
const BOLUMLER = [
  ['konular', /\bkonu/], ['notlar', /\bnot(lar)?/], ['hatirlatma', /hatirlat/], ['pdf', /\bpdf/],
  ['gorsel', /\b(gorsel|resim|fotograf)/], ['ses', /\bses\b|\bsesler|\bses kayit/], ['dosya', /\bdosya/],
];
const HEDEF_SOZU = /\b(kart|klasor|ders|proje|grup|cekmece)\w*/;

/** İki sözcük aynı kök mü? (ek farkını yok sayar: "teorisi" ~ "teori", "bir" ~ "1"). */
function esit(a, b) {
  if (a === b || (SAYI[b] || []).includes(a) || (SAYI[a] || []).includes(b)) return true;
  if (a.length < 4 || b.length < 4) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  return i >= Math.max(4, Math.min(a.length, b.length) - 2);
}

/**
 * Konuşmadaki sözcüklerle bir ya da birkaç adaydan en iyisini seçer.
 * adaylar: [{tur: 'grup'|'klasor', id, ad}]; tur verilirse yalnız o tür. Dönüş: {durum: 'tamam'|'belirsiz'|'yok', aday?}.
 * Önce adın bütün önemli sözcükleri (≥3 harf, rakamsız) geçen adaylar; yoksa en az biri ≥5 harfli sözcüğü geçenler (birden çok eşit aday varsa 'belirsiz').
 */
export function hedefBul(metin, adaylar, tur = null) {
  const sozcukler = sade(metin).split(' ').filter(Boolean);
  if (!sozcukler.length) return { durum: 'yok' };
  const puanla = (gevsek) => {
    const bulunan = [];
    for (const aday of adaylar) {
      if (tur && aday.tur !== tur) continue;
      const zorunlu = sade(aday.ad).split(' ').filter((t) => t.length >= 3 && !/^\d+$/.test(t));
      if (!zorunlu.length) continue;
      const eslesen = zorunlu.filter((t) => sozcukler.some((s) => esit(s, t)));
      const tamam = eslesen.length === zorunlu.length;
      if (gevsek ? !eslesen.some((t) => t.length >= 5) : !tamam) continue;
      bulunan.push({ aday, puan: eslesen.join('').length - (tamam ? 0 : 0.5) });
    }
    return bulunan.sort((x, y) => y.puan - x.puan);
  };
  for (const gevsek of [false, true]) {
    const b = puanla(gevsek);
    if (!b.length) continue;
    if (b.length > 1 && b[0].puan === b[1].puan) return { durum: 'belirsiz', adaylar: b.filter((x) => x.puan === b[0].puan).map((x) => x.aday) };
    return { durum: 'tamam', aday: b[0].aday, gevsek };
  }
  return { durum: 'yok' };
}

const ACMA = /\b(ac|acar|acin|git|gir|girelim|goster|gecer|gec|goruntule|listele|bak|bakalim)\w*\b/;
const NOT_FIILI = /\bnot\w*\s+(al|alir|alin|ekle|ekler|yaz|yazar|yazin|kaydet|kaydeder|olustur|tut)\w*/;

/**
 * Metni niyete çevirir. baglam: {adaylar, mevcut: {klasor, grup}}. Dönüş:
 *   {tur: 'ana'|'geri'|'takvim'|'iptal'} | {tur: 'ac', hedef, bolum} | {tur: 'not', hedef, icerik} | {tur: 'foto', hedef} | null
 */
export function coz(metin, baglam) {
  const m = String(metin || '').trim();
  const u = sadeUz(m);
  const n = sade(m);
  if (!n) return null;
  const { adaylar = [], mevcut = {} } = baglam || {};
  const mevcutKlasor = mevcut.klasor ? adaylar.find((a) => a.tur === 'klasor' && a.id === mevcut.klasor) || null : null;

  if (/^(iptal|vazgec|bos ver|bosver|neyse)$/.test(n)) return { tur: 'iptal' };
  if (/^(geri|geri git|geri don|bir geri)$/.test(n)) return { tur: 'geri' };
  if (/\b(ana ekran|ana sayfa|baslangic)\w*/.test(n) && /\b(don|git|gec|ac|goster|gel)\w*/.test(n)) return { tur: 'ana' };
  if (/\btakvim/.test(n) && ACMA.test(n)) return { tur: 'takvim' };
  if (/^(simdi|simdi kipi|siradaki ne|sirada ne var|ne calisayim|ne calismaliyim|ne calisalim)$/.test(n)) return { tur: 'simdi' };

  // ---- odak başlat: "odaklan", "25 dakika odak başlat", "Devre Teorisi 50 dk odak"
  if (/\bodak(lan|la)?\b/.test(n) && (n.split(' ').length <= 6 || /\b(baslat|ac|gir|kur)\w*\b/.test(n))) {
    const dkEsles = n.match(/\b(25|50)\s*(?:dk|dakika)?\b/);
    const dakika = dkEsles ? Number(dkEsles[1]) : null;
    const h = hedefBul(m, adaylar, 'klasor');
    return { tur: 'odak', dakika, hedef: h.durum === 'tamam' ? h.aday : mevcutKlasor };
  }

  // ---- genel arama: "ara laplace", "laplace ara", "aramayı aç"
  if (/^(arama\w*\s+(?:ac|goster)|ara)$/.test(n)) return { tur: 'ara', sorgu: '' };
  const araBas = m.match(/^\s*ara(?:ma\s+yap)?[\s:,-]+(.{2,60})$/i);
  if (araBas && araBas[1].trim().split(/\s+/).length <= 5) return { tur: 'ara', sorgu: araBas[1].trim() };
  const araSon = m.match(/^(.{2,60}?)\s+(?:ara|arat)\s*[.!?]?$/i);
  if (araSon && !/\b(kart|klasor|ders|proje|grup|not)\w*/i.test(araSon[1]) && araSon[1].trim().split(/\s+/).length <= 4) {
    return { tur: 'ara', sorgu: araSon[1].trim() };
  }

  // ---- not ekleme: "<kart> kartına not al: …" / "not al <kart> kartına: …" / "<kart> kartına yaz: …"
  const fiil = u.match(NOT_FIILI);
  const kisa = u.match(/^(.*?\b(?:kart|klasor|ders|proje)\w*)\s+(?:a\s+|e\s+)?(?:su(?:nu)?\s+|bunu\s+)?(yaz|ekle|kaydet)\w*/);
  if (fiil || (kisa && !ACMA.test(u.slice(0, kisa[1].length)) && !/\b(fotograf|foto|resim|gorsel|kamera)\w*/.test(u.slice(0, kisa[1].length)))) {
    let onceki;
    let sonra;
    if (fiil) {
      onceki = m.slice(0, fiil.index);
      sonra = m.slice(fiil.index + fiil[0].length);
    } else {
      onceki = m.slice(0, kisa[1].length);
      sonra = m.slice(kisa[0].length);
    }
    sonra = sonra.replace(/^[\s:,.;-]+/, '');
    let hedef = hedefBul(onceki, adaylar, 'klasor');
    if (hedef.durum !== 'tamam') {
      // "not al devre teorisi kartına: içerik" — hedef sonradan gelir: ilk "kart/klasör/ders" sözcüğüne kadar ara
      const sonraU = sadeUz(sonra);
      const kes = sonraU.match(/^(.{1,70}?)\s+(?:kart|klasor|ders|proje)\w*[\s:,.;-]+/);
      if (kes) {
        const aday = hedefBul(sonra.slice(0, kes[1].length), adaylar, 'klasor');
        if (aday.durum === 'tamam') {
          hedef = aday;
          sonra = sonra.slice(kes[0].length);
        }
      }
    }
    if (hedef.durum === 'belirsiz') return { tur: 'not', hedef: null, belirsiz: hedef.adaylar, icerik: sonra.trim() || null };
    const secilen = hedef.durum === 'tamam' ? hedef.aday : mevcutKlasor;
    return { tur: 'not', hedef: secilen, icerik: sonra.trim() || null, gevsek: hedef.gevsek === true };
  }

  // ---- fotoğraf: "kamerayı aç", "Devre Teorisi kartına fotoğraf çek", "görseli karta kaydet"
  // ("görselleri aç/göster/gir" bölüm gezinmesidir, kamera değil)
  const kameraSozu = /\bkamera\w*/.test(n);
  const fotoSozu = /\b(fotograf|foto|resim|gorsel)\w*/.test(n);
  if ((kameraSozu && /\b(ac|cek|cekelim|kaydet|al|cekiyim|cekeyim)\w*\b/.test(n)) || (fotoSozu && /\b(cek|cekelim|cekeyim|kaydet|al)\w*\b/.test(n))) {
    const h = hedefBul(m, adaylar, 'klasor');
    return { tur: 'foto', hedef: h.durum === 'tamam' ? h.aday : mevcutKlasor, belirsiz: h.durum === 'belirsiz' ? h.adaylar : null, gevsek: h.gevsek === true };
  }

  // ---- gezinme: "İFTAM grubuna gir", "Devre Teorisi kartını aç", "Devre Teorisi notlarını göster"
  const grupIstegi = /\b(grup|cekmece)\w*/.test(n);
  const h = hedefBul(m, adaylar, grupIstegi ? 'grup' : null);
  if (h.durum === 'yok') {
    // kart adı yok ama bölüm var: "görsellere gir", "notlara gir", "dosyalara gir" → açık olan kartın bölümü
    const bolumAdi = ACMA.test(u) ? (BOLUMLER.find(([, re]) => re.test(n)) || [null])[0] : null;
    return bolumAdi ? { tur: 'ac', hedef: mevcutKlasor, bolum: bolumAdi } : null;
  }
  const kelime = n.split(' ').length;
  if (!ACMA.test(u) && kelime > 4) return null; // açma fiili yok ve uzun cümle: gezinme değil, modele bırak
  if (h.durum === 'belirsiz') return { tur: 'ac', hedef: null, belirsiz: h.adaylar, bolum: null };
  const bolum = h.aday.tur === 'klasor' ? (BOLUMLER.find(([, re]) => re.test(n.replace(sade(h.aday.ad), ' '))) || [null])[0] : null;
  return { tur: 'ac', hedef: h.aday, bolum, gevsek: h.gevsek === true };
}

/** Uyandırma sözü: "Masa", "Hey masa, …" → kalan komut metni; yoksa null. */
export const UYANDIRMA = /^\s*(?:hey|hay|ey|hei)?\s*(?:masa|mesa|maşa|maza|mısa|mas)\b[\s,.!?:;-]*(.*)$/i;
export const uyandirmaCoz = (metin) => {
  const e = String(metin || '').match(UYANDIRMA);
  return e ? e[1].trim() : null;
};
