// Hızlı sesli/yazılı komutlar: modele gitmeden, tarayıcıda anında çözülür ("İFTAM grubuna gir", "Devre Teorisi kartına
// not al: …", "kamerayı aç"). Burası SAF bir ayrıştırıcıdır (DOM yok, ağ yok): metin + bağlam → niyet. Çözülemeyen her
// şey null döner ve asistan modeline (Claude) gider. Eşleştirme Türkçe duyarlıdır ve konuşma tanımanın küçük
// bozulmalarını (ek farkı, "bir"/"1") tolere eder.

const HARITA = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };

/** Aynı uzunlukta sadeleştirme: küçük harf, Türkçe harfler ASCII, noktalama boşluk (dizinler özgün metinle örtüşür). */
export const sadeUz = (m) => m.toLocaleLowerCase('tr-TR').replace(/[ışğüöçâîû]/g, (c) => HARITA[c]).replace(/[^a-z0-9]/g, ' ');
export const sade = (m) => sadeUz(m).replace(/\s+/g, ' ').trim();

const SAYI = { 1: ['bir'], 2: ['iki'], 3: ['uc'], 4: ['dort'], 5: ['bes'] };
const SAAT_SOZ = {
  bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9,
  on: 10, onbir: 11, oniki: 12,
};
const HAFTA_GUN = { pazar: 0, pazartesi: 1, sali: 2, carsamba: 3, persembe: 4, cuma: 5, cumartesi: 6 };
const BOLUMLER = [
  ['konular', /\bkonu/], ['notlar', /\bnot(lar)?|\bnoktalar/], ['hatirlatma', /hatirlat/], ['pdf', /\bpdf/],
  ['gorsel', /\b(gorsel|resim|fotograf)/], ['ses', /\bses\b|\bsesler|\bses kayit/], ['dosya', /\bdosya/],
];
const HEDEF_SOZU = /\b(kart|klasor|ders|proje|grup|cekmece)\w*/;

/** Levenshtein düzenleme mesafesi (ses tanıma bozulmaları için: miftam ~ iftam, devri ~ devre). */
export function mesafe(a, b) {
  if (a === b) return 0;
  if (a.length < b.length) [a, b] = [b, a];
  let once = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const simdiki = [i];
    for (let j = 1; j <= b.length; j += 1) {
      simdiki.push(Math.min(once[j] + 1, simdiki[j - 1] + 1, once[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0)));
    }
    once = simdiki;
  }
  return once[b.length];
}

/** İki sözcük aynı kök ya da fonetik yakın mı? (ek farkı + 1-2 harf STT bozulması: "miftam" ~ "iftam", "bir" ~ "1"). */
function esit(a, b) {
  if (a === b || (SAYI[b] || []).includes(a) || (SAYI[a] || []).includes(b)) return true;
  if (a.length < 4 || b.length < 4) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (i >= Math.max(4, Math.min(a.length, b.length) - 2)) return true;
  // Fonetik / STT bozulması (ör. "miftam" -> "iftam", "iftar" -> "iftam", "devri" -> "devre")
  const sinir = Math.min(a.length, b.length) >= 6 ? 2 : 1;
  return Math.abs(a.length - b.length) <= 2 && mesafe(a, b) <= sinir;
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
      let eslesen = 0;
      let harfPuani = 0;
      let guclu = false;
      for (const t of zorunlu) {
        const tam = sozcukler.find((s) => s === t || (SAYI[t] || []).includes(s) || (SAYI[s] || []).includes(t));
        const yakin = tam ? null : sozcukler.find((s) => esit(s, t));
        if (!tam && !yakin) continue;
        eslesen += 1;
        if (t.length >= 5) guclu = true;
        // Tam eşleşme fonetik/bulanık eşleşmeden her zaman yüksek puan alır
        harfPuani += tam ? t.length + 0.4 : Math.max(1, t.length - mesafe(yakin, t) * 0.6);
      }
      const tamam = eslesen === zorunlu.length;
      if (gevsek ? !guclu : !tamam) continue;
      bulunan.push({ aday, puan: harfPuani - (tamam ? 0 : 0.5) });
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
 * Doğal Türkçe hatırlatma zamanını ("yarın 9'a", "bugün akşam 8'de", "30 dakika sonra", "2 saat sonra", "cuma 14:30")
 * yerel ISO zaman damgasına çevirir. Çözülemezse null döner (modele bırakılır).
 */
export function zamanCoz(metin, simdi = new Date()) {
  const m = String(metin || '').trim();
  const u = sadeUz(m);
  const iki = (n) => String(n).padStart(2, '0');
  const isoYaz = (d) => `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}T${iki(d.getHours())}:${iki(d.getMinutes())}`;
  const etiketYaz = (d) => {
    const gunFark = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(simdi.getFullYear(), simdi.getMonth(), simdi.getDate())) / 86400000);
    const saatStr = `${iki(d.getHours())}.${iki(d.getMinutes())}`;
    if (gunFark === 0) return `Bugün ${saatStr}`;
    if (gunFark === 1) return `Yarın ${saatStr}`;
    return `${d.getDate()}.${iki(d.getMonth() + 1)} ${saatStr}`;
  };

  // 1) Göreli süre: "30 dakika sonra", "2 saat sonra", "yarım saat sonra", "bir saat sonra"
  const goreli = u.match(/\b(yarim|\d{1,3}|bir|iki|uc|dort|bes)\s+(dk|dakika|saat)\s+sonra\b/);
  if (goreli) {
    const hamMiktar = goreli[1];
    const birim = goreli[2];
    const dk = hamMiktar === 'yarim'
      ? 30
      : (SAAT_SOZ[hamMiktar] || Number(hamMiktar)) * (birim === 'saat' ? 60 : 1);
    if (dk >= 1 && dk <= 72 * 60) {
      const hedef = new Date(simdi.getTime() + dk * 60_000);
      const temiz = `${m.slice(0, goreli.index)} ${m.slice(goreli.index + goreli[0].length)}`.replace(/\s+/g, ' ').trim();
      return { iso: isoYaz(hedef), etiket: etiketYaz(hedef), temiz };
    }
  }

  // 2) Gün + saat: "yarın 9'a", "bugün akşam 8'de", "cuma 14:30", "saat 16:00"
  let gunEklenti = null;
  let gunAralik = null;
  const gunEsles = u.match(/\b(bugun|yarin|obur gun|pazartesi|sali|carsamba|persembe|cuma|cumartesi|pazar)\w*\b/);
  if (gunEsles) {
    gunAralik = [gunEsles.index, gunEsles.index + gunEsles[0].length];
    const g = gunEsles[1];
    if (g === 'bugun') gunEklenti = 0;
    else if (g === 'yarin') gunEklenti = 1;
    else if (g === 'obur gun') gunEklenti = 2;
    else {
      const hedefGun = HAFTA_GUN[g];
      const fark = (hedefGun - simdi.getDay() + 7) % 7;
      gunEklenti = fark === 0 ? 7 : fark;
    }
  }

  let saat = null;
  let dakika = 0;
  let saatAralik = null;
  let donem = '';
  const donemEsles = u.match(/\b(sabah|oglen|ogle|aksam|gece)\b/);
  if (donemEsles) donem = donemEsles[1];

  const saatIkili = u.match(/\b(?:saat\s+)?([01]?\d|2[0-3])\s+([0-5]\d)\b/);
  const saatNoktali = m.match(/\b(?:saat\s+)?([01]?\d|2[0-3])[:.]([0-5]\d)(?:\s*['’]?(?:a|e|da|de|ta|te|ya|ye|i|u|ü))?\b/i);
  const saatTek = u.match(/\b(?:saat|sabah|oglen|ogle|aksam|gece)\s+([01]?\d|2[0-3]|bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on|onbir|oniki)(?:\s+(bucuk))?\b/);
  const saatEkli = m.match(/\b([01]?\d|2[0-3])['’](?:a|e|da|de|ta|te|ya|ye)\b/i);

  if (saatNoktali) {
    saat = Number(saatNoktali[1]);
    dakika = Number(saatNoktali[2]);
    saatAralik = [saatNoktali.index, saatNoktali.index + saatNoktali[0].length];
  } else if (saatTek) {
    saat = SAAT_SOZ[saatTek[1]] ?? Number(saatTek[1]);
    dakika = saatTek[2] ? 30 : 0;
    saatAralik = [saatTek.index, saatTek.index + saatTek[0].length];
  } else if (saatEkli) {
    saat = Number(saatEkli[1]);
    saatAralik = [saatEkli.index, saatEkli.index + saatEkli[0].length];
  } else if (saatIkili && gunEklenti !== null) {
    saat = Number(saatIkili[1]);
    dakika = Number(saatIkili[2]);
    saatAralik = [saatIkili.index, saatIkili.index + saatIkili[0].length];
  }

  if (saat === null) return null;
  if ((donem === 'aksam' || donem === 'gece') && saat >= 1 && saat <= 11) saat += 12;
  if ((donem === 'oglen' || donem === 'ogle') && saat >= 1 && saat <= 5) saat += 12;

  const hedef = new Date(simdi.getFullYear(), simdi.getMonth(), simdi.getDate() + (gunEklenti ?? 0), saat, dakika, 0, 0);
  if (gunEklenti === null && hedef <= simdi) hedef.setDate(hedef.getDate() + 1);
  if (hedef <= simdi) return null; // geçmişe hatırlatma kurma

  // Temiz metin: gün, saat, dönem ve "için" bağlacını düşür
  const kes = [gunAralik, saatAralik, donemEsles ? [donemEsles.index, donemEsles.index + donemEsles[0].length] : null]
    .filter(Boolean)
    .sort((a, b) => b[0] - a[0]);
  let temiz = m;
  for (const [bas, bit] of kes) {
    temiz = `${temiz.slice(0, bas)} ${temiz.slice(bit)}`;
  }
  temiz = temiz.replace(/(?:^|\s)(?:i[çc]in|saat|bu|[şs]u)(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').trim();
  return { iso: isoYaz(hedef), etiket: etiketYaz(hedef), temiz };
}

/**
 * Metni niyete çevirir. baglam: {adaylar, mevcut: {klasor, grup}}. Dönüş:
 *   {tur: 'ana'|'geri'|'takvim'|'iptal'} | {tur: 'ac', hedef, bolum} | {tur: 'not', hedef, icerik} | {tur: 'hatirlatma', ...} | {tur: 'foto', hedef} | null
 */
export function coz(metin, baglam, simdi = new Date()) {
  const m = String(metin || '').trim();
  const u = sadeUz(m);
  const n = sade(m);
  if (!n) return null;
  const { adaylar = [], mevcut = {} } = baglam || {};
  const mevcutKlasor = mevcut.klasor ? adaylar.find((a) => a.tur === 'klasor' && a.id === mevcut.klasor) || null : null;

  if (/^(iptal|vazgec|bos ver|bosver|neyse)$/.test(n)) return { tur: 'iptal' };
  if (/^(geri|geri git|geri don|bir geri)$/.test(n)) return { tur: 'geri' };
  if (/^(saat kac|su an saat kac|saat kac oldu|bugun gunlerden ne|bugun ne gunu|tarih ne|bugun tarih ne)$/.test(n)) {
    return { tur: 'saat_tarih', soru: n };
  }
  if (/^(sinavlara kac gun kaldi|sinavlarim ne zaman|yaklasan sinavlar|sinav plani|sinav planim)$/.test(n)) {
    return { tur: 'sinavlar' };
  }
  if (/^(guncellemeleri kontrol et|guncelleme var mi|sistem guncellemesi var mi)$/.test(n)) {
    return { tur: 'guncelle_kontrol' };
  }
  // "Firefox'ta YouTube ana ekrana gel" tarayıcının ana sayfasıdır, uygulamanın değil (modele bırak)
  if (/\b(ana ekran|ana sayfa|baslangic)\w*/.test(n) && /\b(don|git|gec|ac|goster|gel)\w*/.test(n)
    && !/\b(firefox|chrome|youtube|google|tarayici|sekme|site|gmail|whatsapp)\w*/.test(n)) return { tur: 'ana' };
  if (/\btakvim/.test(n) && ACMA.test(n)) return { tur: 'takvim' };
  if (/^(simdi|simdi kipi|siradaki ne|sirada ne var|ne calisayim|ne calismaliyim|ne calisalim)$/.test(n)) return { tur: 'simdi' };

  // ---- hızlı tek adımlı masaüstü uygulama açma (<150 ms, sıfır LLM): "Cisco Packet Tracer'ı aç", "Firefox'u aç", "Obsidian'ı aç"
  const cokAdimli = /\b(ve|sonra|kapat|indir|ozet|ekle|yaz|sil|kur|tikla|islem)\w*\b/.test(n);
  // "Firefox'ta yeni gizli sekme aç" uygulamayı açma isteği değildir (sunucu ayrıştırıcısı ya da model yapar)
  const tarayiciIci = /\b(sekme|gizli|pencere|site|sayfa|video)\w*/.test(n);
  if (!cokAdimli && !tarayiciIci && /\b(ac|baslat|calistir)\w*\b/.test(n)) {
    const uygHarita = [
      ['Cisco Packet Tracer', /\b(cisco\s+)?packet\s*tracer\w*\b/],
      ['MATLAB', /\bmatlab\w*\b/],
      ['Simulink', /\bsimulink\w*\b/],
      ['Obsidian', /\bobsidian\w*\b/],
      ['Firefox', /\bfirefox\w*\b/],
      ['Arduino IDE', /\barduino\w*\b/],
      ['STM32CubeIDE', /\bstm32\w*\b/],
      ['Steam', /\bsteam\w*\b/],
      ['PulseView', /\bpulseview\w*\b/],
      ['Calculator', /\bhesap\s+makine\w*\b/],
      ['Files', /\bdosya\s+yonetici\w*\b/],
    ];
    const eslesenUyg = uygHarita.find(([, re]) => re.test(n));
    if (eslesenUyg) return { tur: 'uygulama_ac', ad: eslesenUyg[0] };
  }

  // ---- hızlı tek adımlı web araması (<150 ms): "YouTube'da Bode diyagramı ara/aç", "Google'da MOSFET ara"
  if (!cokAdimli && /\b(ara|arat|ac)\w*$/.test(n)) {
    const webM = m.match(/^\s*(youtube|google|wikipedia|vikipedi)['’]?(?:da|de|ta|te|dan|den)?\s+(.{2,80}?)\s+(?:ara|arat|a[çc])\w*[.!?]?$/i);
    if (webM) {
      const mAd = sade(webM[1]).startsWith('viki') ? 'wikipedia' : sade(webM[1]);
      return { tur: 'web_ara', motor: mAd, sorgu: webM[2].trim() };
    }
  }

  // ---- odak başlat: "odaklan", "25 dakika odak başlat", "Devre Teorisi 50 dk odak"
  if (/\bodak(lan|la)?\b/.test(n) && (n.split(' ').length <= 6 || /\b(baslat|ac|gir|kur)\w*\b/.test(n))) {
    const dkEsles = n.match(/\b(25|50)\s*(?:dk|dakika)?\b/);
    const dakika = dkEsles ? Number(dkEsles[1]) : null;
    const h = hedefBul(m, adaylar, 'klasor');
    return { tur: 'odak', dakika, hedef: h.durum === 'tamam' ? h.aday : mevcutKlasor };
  }

  // ---- genel arama: "ara laplace", "laplace ara", "aramayı aç"
  // Web/tarayıcı aramaları ("YouTube'da ...", "Google'da ...", "internette ...") modele (tarayici_ara) bırakılır.
  const webArama = /\b(google\w*|youtube\w*|wikipedia\w*|vikipedi\w*|duckduckgo|github\w*|web\w*|internet\w*|tarayici\w*|site\w*)\b/.test(n);
  if (/^(arama\w*\s+(?:ac|goster)|ara)$/.test(n)) return { tur: 'ara', sorgu: '' };
  const araBas = webArama ? null : m.match(/^\s*ara(?:ma\s+yap)?[\s:,-]+(.{2,60})$/i);
  if (araBas && araBas[1].trim().split(/\s+/).length <= 5) return { tur: 'ara', sorgu: araBas[1].trim() };
  const araSon = webArama ? null : m.match(/^(.{2,60}?)\s+(?:ara|arat)\s*[.!?]?$/i);
  if (araSon && !/\b(kart|klasor|ders|proje|grup|not)\w*/i.test(araSon[1]) && araSon[1].trim().split(/\s+/).length <= 4) {
    return { tur: 'ara', sorgu: araSon[1].trim() };
  }

  // ---- hızlı hatırlatma: "Devre Teorisi'ne yarın 9'a lab raporu hatırlat", "30 dakika sonra mola hatırlat"
  // Tekrarlı / silme / listeleme / belirsiz istekler modele bırakılır.
  if (/\bhatirlat\w*/.test(n) && !/\b(sil|kaldir|degistir|guncelle|listele|goster|ac|ozet|her gun|hafta|yinelen|tekrar|bitti|tamamla)\w*/.test(n)) {
    const z = zamanCoz(m, simdi);
    if (z) {
      const h = hedefBul(z.temiz, adaylar, 'klasor');
      const secilen = h.durum === 'tamam' ? h.aday : (h.durum === 'yok' ? mevcutKlasor : null);
      if (secilen) {
        let icerik = z.temiz;
        if (h.durum === 'tamam') {
          const kSay = sade(secilen.ad).split(' ').filter((x) => x.length >= 3);
          icerik = icerik.split(/\s+/).filter((w) => {
            const ws = sade(w);
            return !kSay.some((k) => ws === k || ws.startsWith(k) || esit(ws, k));
          }).join(' ');
        }
        icerik = icerik
          .split(/\s+/)
          .filter((w) => {
            const ws = sade(w);
            if (!ws) return false;
            if (/^(kart|klasor|ders|proje|hatirlat|hatirlatma|kur|ekle|olustur|koy|ayarla|icin)\w*$/.test(ws)) return false;
            if (/^(a|e|na|ne|ya|ye|da|de|ta|te|ni|ni|i|u)$/.test(ws)) return false;
            return true;
          })
          .join(' ')
          .replace(/^[\s:,.;'"’‘-]+|[\s:,.;'"’‘-]+$/g, '')
          .trim();
        if (icerik.length >= 2) {
          return { tur: 'hatirlatma', hedef: secilen, icerik, zaman: z.iso, etiket: z.etiket };
        }
      }
    }
  }

  // ---- not ekleme: "<kart> kartına not al: …" / "not al <kart> kartına: …" / "<kart> kartına yaz: …"
  // "hakkında / özet / hazırla / açıkla / çalış" içeren üretken istekler Claude'a bırakılır (asistan kendi yazsın).
  const uretken = /\b(hakkinda|ozet\w*|hazirla\w*|acikla\w*|anlat\w*|ders notu|calisma notu|cikart|cikar)\b/.test(n);
  const fiil = uretken ? null : u.match(NOT_FIILI);
  const kisa = uretken ? null : u.match(/^(.*?\b(?:kart|klasor|ders|proje)\w*)\s+(?:a\s+|e\s+)?(?:su(?:nu)?\s+|bunu\s+)?(yaz|ekle|kaydet)\w*/);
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
  // ("görselleri aç/göster/gir" bölüm gezinmesidir; "şu resmi aç" bilgisayardaki yerel resmi açma isteğidir)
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
    // Bilgisayar klasörü/yerel dosya ("masaüstündeki dosyayı aç", "şu resmi aç") modele bırakılır
    if (/\b(masaustu\w*|indirilenler|belgeler|bilgisayar\w*|packet|tracer|cisco|matlab|obsidian|arduino|guncelle\w*)\b/.test(n)) return null;
    if (/\b(su|bu|o)\s+(resm\w*|dosya\w*|pdf\w*)\b/.test(n)) return null;
    // kart adı yok ama bölüm var: "görsellere gir", "notlara gir", "dosyalara gir" → açık olan kartın bölümü
    const bolumAdi = ACMA.test(u) ? (BOLUMLER.find(([, re]) => re.test(n)) || [null])[0] : null;
    return bolumAdi ? { tur: 'ac', hedef: mevcutKlasor, bolum: bolumAdi } : null;
  }
  const kelime = n.split(' ').length;
  if (kelime > 14) return null; // uzun tarif içinde geçen kart adı gezinme değildir: "… kartının konu listesini hazırla …"
  if (!ACMA.test(u) && kelime > 4) return null; // açma fiili yok ve uzun cümle: gezinme değil, modele bırak
  if (h.durum === 'belirsiz') return { tur: 'ac', hedef: null, belirsiz: h.adaylar, bolum: null };
  const bolum = h.aday.tur === 'klasor' ? (BOLUMLER.find(([, re]) => re.test(n.replace(sade(h.aday.ad), ' '))) || [null])[0] : null;
  return { tur: 'ac', hedef: h.aday, bolum, gevsek: h.gevsek === true };
}

/** Uyandırma sözü: "Masa", "Hey masa, …", "Dijital masa, …" → kalan komut metni; yoksa null. */
export const UYANDIRMA = /^\s*(?:hey|hay|ey|hei|dijital)?\s*(?:atlas|atlaz|adlas|masa|masam|massa|mesa|maşa|maza|mısa|mas)(?![a-zçğıöşü])[\s,.!?:;-]*(.*)$/i;
/** "Masa üstünü göster" (tanıyıcı ayrı yazabilir): uyandırma sözü masaüstünün "masa"sını yutmasın. */
const MASAUSTU = /^\s*(?:hey|hay|ey|hei|dijital)?\s*masa\s+([üu])(st[üu].*)$/i;
export const uyandirmaCoz = (metin) => {
  const m = String(metin || '').match(MASAUSTU);
  if (m) return `masa${m[1].toLowerCase()}${m[2].trim()}`;
  const e = String(metin || '').match(UYANDIRMA);
  return e ? e[1].trim() : null;
};

/** Mikrofonu tamamen kapatan açık komutlar. */
const MIKROFON_KAPAT = /^(mikrofon\w*\s+kapat|dinlemeyi\s+(kapat|birak|durdur)|sessiz\s+ol|sessize\s+al|uyu\w*|uykuya\s+gec|kendini\s+kapat)$/;
/** Aktif sohbeti bitiren ama mikrofonu açık tutan nezaket/bitiş sözleri. */
const SOHBET_BITIR = /^(tamam\s+(yeter|bu kadar|tesekkur\w*|sag\s*ol|bitti)|yeter(li)?|bu kadar|tesekkur\w*|sag\s*ol\w*|eyvallah|gorusuruz|iyi geceler|hosca kal)$/;
/** Sürekli dinlemede yok sayılacak tek sözcüklü dolgu/gürültü. */
const DOLGU = /^(hi+|hm+|hmm+|ee+|aa+|oo+|sey|yani|tamam|peki|dur|bir saniye|bi saniye|pardon|efendim|alo|ha|ya|of|eh|tamamdir|ok|okey)$/;
/** Boşta (ortam dinlemesinde) YALNIZ Dijital Masa, ders ve çalışma alanı sözcükleri tetikler. */
const UYGULAMA_ALAKA = new RegExp(
  '\\b('
  + 'dijital masa|not\\w*|konu\\w*|hatirlat\\w*|takvim\\w*|sinav\\w*|vize\\w*|final\\w*|odev\\w*|teslim\\w*|'
  + 'odak\\w*|pdf\\w*|slayt\\w*|gorsel\\w*|fotograf\\w*|kamera\\w*|ses kayd\\w*|ses kayit\\w*|'
  + 'dosya\\w*|kart\\w*|klasor\\w*|grup\\w*|cekmece\\w*|tekrar\\w*|cop\\w*|silinen\\w*|soru kart\\w*|'
  + 'formul\\w*|sablon\\w*|yer imi|ders\\w*|proje\\w*|calis\\w*|sinav plan\\w*|siradaki|'
  + 'tarayici\\w*|google\\w*|youtube\\w*|wikipedia\\w*|vikipedi\\w*|github\\w*|internet\\w*|web\\w*|site\\w*|link\\w*|ekran goruntusu|indir\\w*|'
  + 'packet|tracer|cisco|matlab|simulink|arduino|obsidian|stm32|steam|firefox|libreoffice|gimp|hesap makinesi|uygulama\\w*|bilgisayar\\w*|masaustu\\w*|indirilenler|resim\\w*|resm\\w*|belgeler|guncelle\\w*|sistem\\w*|pencere\\w*|pano\\w*|ekran\\w*|topoloji|router|switch|vlan|dhcp|'
  + 'laplace|fourier|bode|nyquist|integral|turev|matris|vektor|maxwell|devre|empedans|gerilim|guc sistem\\w*|'
  + 'kac gun|ne kaldi|ne calis\\w*'
  + ')\\b',
);
/** Aktif sohbet penceresinde (son etkileşimden sonraki ~45 sn) doğal takip sözcükleri de kabul edilir. */
const TAKIP_ALAKA = new RegExp(
  '\\b('
  + 'ekle\\w*|yaz\\w*|sil\\w*|degistir\\w*|duzenle\\w*|guncelle\\w*|tasi\\w*|adlandir\\w*|geri al|'
  + 'ozet\\w*|oku\\w*|acikla\\w*|anlat\\w*|hesapla\\w*|coz\\w*|listele\\w*|goster\\w*|ornek|'
  + 'bitir\\w*|yarim|bitti|tamamla\\w*|isaretle\\w*|bagla\\w*|ara\\w*|bul\\w*|tikla\\w*|kaydir\\w*|kapat\\w*|indir\\w*|'
  + 'buna|suna|buraya|buradaki|burada|onun|oradaki|orada|onu|bunu|devam|baska|peki|'
  + 'neden|nasil|nedir|hangisi|kac tane|bir daha|kisaca|detayli|evet|hayir|tamam yap'
  + ')\\b',
);

/**
 * Sürekli akıllı dinlemede duyulan sözün ne yapılacağını belirler ("Masa" demeden çalışır, yan konuşmaya karışmaz).
 * Dönüş:
 *   'mikrofon_kapat' — mikrofonu tamamen kapat
 *   'sohbet_bitir'   — aktif sohbet penceresini daralt (mikrofon açık kalır)
 *   'yoksay'         — yan konuşma/gürültü, tepki verme
 *   'islem'          — komut veya asistan isteği olarak yürüt
 */
export function ilgiliMi(metin, baglam, { aktifSohbet = false, siriKipi = false } = {}) {
  const n = sade(metin);
  if (!n || n.length < 2) return 'yoksay';
  if (MIKROFON_KAPAT.test(n)) return 'mikrofon_kapat';
  if (SOHBET_BITIR.test(n)) return aktifSohbet ? 'sohbet_bitir' : 'yoksay';
  if (uyandirmaCoz(metin) !== null) return 'islem';
  // Siri kipinde (boştayken) yalnız "Masa…" uyandırmasıyla devreye girer; aktif takip penceresinde (25 sn) serbest devam eder.
  if (siriKipi && !aktifSohbet) return 'yoksay';
  if (DOLGU.test(n)) return 'yoksay';
  if (coz(metin, baglam)) return 'islem';
  const adaylar = baglam?.adaylar || [];
  if (adaylar.length && hedefBul(metin, adaylar).durum !== 'yok') return 'islem';
  if (UYGULAMA_ALAKA.test(n)) return 'islem';
  if (aktifSohbet && (TAKIP_ALAKA.test(n) || String(metin).trim().endsWith('?'))) return 'islem';
  return 'yoksay';
}

// ------------------------------------------------- kullanıcı hızlı komutları (web/hizli_komutlar.json)
// Kalıp → niyet eşlemesi; LLM'siz <200 ms yolunun düzenlenebilir uzantısı (docs/ajan-mimarisi.md, A1).
// Yerleşik kurallar (coz) önceliklidir; JSON yalnız onların çözemediği metne bakar. Niyet yalnız yurut.js'in
// tanıdığı türlerden olabilir; "hizli" türü sunucunun hizli_islem listesine gider (sunucu ayrıca denetler).

export const HIZLI_TURLER = new Set(['ana', 'takvim', 'simdi', 'sinavlar', 'guncelle_kontrol', 'ara', 'uygulama_ac', 'web_ara', 'ac', 'odak', 'hizli']);
const TUTUCU = /\{([a-z_]+)\}/g;
const kacis = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Bir kalıbı ("{grup} grubunu aç") sadeUz metinde çalışan, tutucuları yakalayan düzenli ifadeye çevirir. */
export function kalipDerle(kalip) {
  const adlar = [];
  let govde = '';
  let son = 0;
  for (const m of String(kalip).matchAll(TUTUCU)) {
    const duz = sade(kalip.slice(son, m.index));
    if (duz) govde += `${duz.split(' ').map(kacis).join('\\s+')}\\s*`;
    govde += '(.+?)\\s*';
    adlar.push(m[1]);
    son = m.index + m[0].length;
  }
  const kuyruk = sade(kalip.slice(son));
  if (kuyruk) govde += kuyruk.split(' ').map(kacis).join('\\s+');
  if (!govde) return null;
  return { re: new RegExp(`^\\s*${govde}\\s*$`, 'd'), adlar };
}

/** JSON verisini doğrular ve derler → {komutlar, hatalar}. Bozuk kayıt atlanır, geri kalanı çalışır. */
export function hizliKomutDerle(veri) {
  const komutlar = [];
  const hatalar = [];
  const liste = veri && Array.isArray(veri.komutlar) ? veri.komutlar : null;
  if (!liste) return { komutlar, hatalar: ['"komutlar" listesi yok'] };
  liste.forEach((k, i) => {
    const ad = (k && k.ad) || `#${i + 1}`;
    const kaliplar = k && (Array.isArray(k.kalip) ? k.kalip : [k.kalip]).filter((x) => typeof x === 'string' && x.trim());
    if (!kaliplar || !kaliplar.length) { hatalar.push(`${ad}: kalıp yok`); return; }
    if (!k.niyet || typeof k.niyet !== 'object' || !HIZLI_TURLER.has(k.niyet.tur)) {
      hatalar.push(`${ad}: niyet.tur izinli değil (${k.niyet && k.niyet.tur})`);
      return;
    }
    const derli = kaliplar.map(kalipDerle).filter(Boolean);
    if (!derli.length) { hatalar.push(`${ad}: kalıp boş`); return; }
    komutlar.push({ ad, derli, niyet: k.niyet, esles: (k.esles && typeof k.esles === 'object') ? k.esles : {} });
  });
  return { komutlar, hatalar };
}

function yerlestir(deger, yakalanan) {
  if (typeof deger === 'string') {
    const tek = deger.match(/^\{([a-z_]+)\}$/);
    if (tek && tek[1] in yakalanan) return yakalanan[tek[1]]; // nesne (eşlenmiş hedef) olduğu gibi geçer
    return deger.replace(TUTUCU, (_, a) => (a in yakalanan ? String(yakalanan[a]) : ''));
  }
  if (Array.isArray(deger)) return deger.map((d) => yerlestir(d, yakalanan));
  if (deger && typeof deger === 'object') return Object.fromEntries(Object.entries(deger).map(([a, d]) => [a, yerlestir(d, yakalanan)]));
  return deger;
}

/** Metni derlenmiş kullanıcı komutlarıyla eşler → niyet ya da null (modele bırak). */
export function hizliKomutCoz(metin, komutlar, baglam) {
  const m = String(metin || '').trim();
  if (!m || !komutlar || !komutlar.length) return null;
  const u = sadeUz(m);
  const { adaylar = [] } = baglam || {};
  for (const k of komutlar) {
    for (const { re, adlar } of k.derli) {
      const es = re.exec(u);
      if (!es) continue;
      const yakalanan = {};
      let tamam = true;
      adlar.forEach((ad, i) => {
        const [bas, son] = es.indices[i + 1];
        const parca = m.slice(bas, son).replace(/^[\s:,.;'"’-]+|[\s:,.;'"’?!-]+$/g, '').trim();
        const tur = k.esles[ad];
        if (tur === 'grup' || tur === 'klasor') {
          const h = hedefBul(parca, adaylar, tur);
          if (h.durum !== 'tamam') tamam = false;
          else yakalanan[ad] = h.aday;
        } else if (!parca) {
          tamam = false;
        } else {
          yakalanan[ad] = parca;
        }
      });
      if (!tamam) continue;
      return { ...yerlestir(k.niyet, yakalanan), kaynak: `json:${k.ad}` };
    }
  }
  return null;
}

let _yuklu = null;
/** web/hizli_komutlar.json'u bir kez okur (bozuk/eksikse boş liste; hatalar konsola). */
export function hizliKomutlarYukle(yenile = false) {
  if (_yuklu && !yenile) return _yuklu;
  _yuklu = fetch(new URL('../../hizli_komutlar.json', import.meta.url), { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : { komutlar: [] }))
    .then((veri) => {
      const sonuc = hizliKomutDerle(veri);
      if (sonuc.hatalar.length) console.warn('hizli_komutlar.json:', sonuc.hatalar.join(' · '));
      return sonuc.komutlar;
    })
    .catch((h) => { console.warn('hizli_komutlar.json okunamadı:', h.message); return []; });
  return _yuklu;
}
