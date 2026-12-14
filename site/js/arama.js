// Genel arama (Ctrl+K): klasörler, gruplar ve içlerindeki konu, not, hatırlatma ve dosyalar.
//
// Sunucu yalnız düz bir dizin verir (GET /api/dizin); arama burada, istemcide yapılır. Böylece
// yazdıkça anında sonuç gelir ve telefonda bilgisayar kapalıyken son dizin önbellekten aranır.
//   * Kelimeler arasında "ve" vardır; her kelime ögenin metninde ya da bulunduğu klasör/grup adında geçmeli,
//     en az biri ögenin kendi metninde olmalı (yalnız klasör adıyla eşleşen onlarca öge sonucu boğmasın).
//   * Türkçe harfler sadeleşir: "turev" yazınca "Türev", "IŞIK"/"ışık"/"isik" birbirini bulur.
//   * Etiketler (Klasör, Konu, Not, Hatırlatma, Belge, Görsel, Ses) düğmelerle ya da yazarak (#not) seçilir.

import { api } from './api.js';
import { azHareket, el, ikon, pencereKur, tarihYaz } from './ortak.js';

const GOSTER = 60; // en çok bu kadar satır çizilir; fazlası "daralt" uyarısıyla belirtilir
const OZET_UZUNLUK = 150; // not sonuçlarında eşleşmenin çevresinden gösterilen metin
const PDF_BEKLEME_MS = 350; // yazmayı bıraktıktan sonra PDF içi arama sorulur
const PDF_YENIDEN_MS = 2500; // PDF'ler hâlâ okunuyorsa bu aralıkla yeniden sorulur
const PDF_AZAMI_DENEME = 40;

/** Süzgeç etiketleri. benzer: "#..." yazılırken bu adlarla da tanınır. */
export const ETIKETLER = [
  { ad: 'klasor', yazi: 'Klasör', benzer: ['grup'] },
  { ad: 'konu', yazi: 'Konu', benzer: [] },
  { ad: 'not', yazi: 'Not', benzer: [] },
  { ad: 'hatirlatma', yazi: 'Hatırlatma', benzer: [] },
  { ad: 'belge', yazi: 'Belge', benzer: ['pdf', 'dosya'] },
  { ad: 'gorsel', yazi: 'Görsel', benzer: ['resim'] },
  { ad: 'ses', yazi: 'Ses', benzer: ['kayit'] },
];

/** Ögenin türü -> etiketi, satır rozeti ve açılacak panel. */
const TURLER = {
  klasor: { etiket: 'klasor', rozet: 'Klasör', agirlik: 30 },
  grup: { etiket: 'klasor', rozet: 'Grup', agirlik: 28 },
  konu: { etiket: 'konu', rozet: 'Konu', panel: 'konular', agirlik: 12 },
  hatirlatma: { etiket: 'hatirlatma', rozet: 'Hatırlatma', panel: 'hatirlatma', agirlik: 8 },
  not: { etiket: 'not', rozet: 'Not', panel: 'notlar', agirlik: 6 },
  pdf: { etiket: 'belge', rozet: 'PDF', panel: 'pdf', agirlik: 6 },
  dosya: { etiket: 'belge', rozet: 'Dosya', panel: 'dosya', agirlik: 5 },
  ses: { etiket: 'ses', rozet: 'Ses', panel: 'ses', agirlik: 4 },
  gorsel: { etiket: 'gorsel', rozet: 'Görsel', panel: 'gorsel', agirlik: 4 },
};

const DURUM_YAZISI = { yarim: 'yarım', bitti: 'bitti' };

// ----------------------------------------------------------------- sadeleştirme
// Harf harf bire bir eşlenir: sadeleşmiş metindeki konum, özgün metindeki aynı konumdur (vurgu için).
const HARITA = {
  İ: 'i', I: 'i', ı: 'i', ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ö: 'o', Ö: 'o', ş: 's', Ş: 's', ü: 'u', Ü: 'u',
  â: 'a', Â: 'a', î: 'i', Î: 'i', û: 'u', Û: 'u',
};
const HARF_DESENI = new RegExp(`[${Object.keys(HARITA).join('')}]`, 'g');

export const sadelestir = (metin) => String(metin ?? '').replace(HARF_DESENI, (h) => HARITA[h]).toLowerCase();

const sinirMi = (s, yer) => yer === 0 || !/[a-z0-9]/.test(s[yer - 1]);

// ----------------------------------------------------------------- dizin
/** Sunucunun düz dizininden aranabilir kayıtlar kurar (her kayıt sadeleşmiş metniyle birlikte). */
export function kayitlariKur(ham) {
  const gruplar = new Map((ham.gruplar || []).map((g) => [g.id, g.ad]));
  const klasorler = new Map((ham.klasorler || []).map((k) => [k.id, k]));
  const uyeSayisi = new Map();
  for (const k of klasorler.values()) if (gruplar.has(k.grup)) uyeSayisi.set(k.grup, (uyeSayisi.get(k.grup) || 0) + 1);

  const kayitlar = [];
  // c: klasör/grup adında eşleşme aranan metin (satırın sağındaki durum/tarih eki buna girmez)
  const ekle = (r) => kayitlar.push({ ...r, s: sadelestir(r.m), c: sadelestir(r.cBaglam ?? r.baglam), sira: kayitlar.length });

  for (const g of gruplar.keys()) {
    ekle({ t: 'grup', g, m: gruplar.get(g), baglam: `${uyeSayisi.get(g) || 0} klasör` });
  }
  for (const k of klasorler.values()) {
    const grupAdi = gruplar.get(k.grup);
    ekle({ t: 'klasor', k: k.id, g: grupAdi ? k.grup : null, m: k.ad, baglam: grupAdi || '' });
  }
  for (const o of ham.ogeler || []) {
    const k = klasorler.get(o.k);
    if (!k || !TURLER[o.t]) continue;
    const grupAdi = gruplar.get(k.grup);
    const yer = [grupAdi, k.ad].filter(Boolean).join(' › ');
    const ek = o.t === 'konu' ? DURUM_YAZISI[o.d]
      : o.t === 'hatirlatma' ? (o.d === 'bitti' ? 'yapıldı' : tarihYaz(o.z)) : '';
    ekle({
      t: o.t, k: o.k, g: grupAdi ? k.grup : null, i: o.i, ad: o.t === 'konu' || o.t === 'not' || o.t === 'hatirlatma' ? null : o.m,
      m: o.n ? `${o.m} · ${o.n}` : o.m, baglam: [yer, ek].filter(Boolean).join(' · '), cBaglam: yer,
    });
  }
  return kayitlar;
}

// ----------------------------------------------------------------- sorgu
/** "türev #not integral" -> { kelimeler: ['turev','integral'], yazilan: Set{'not'} } */
export function sorguCoz(metin) {
  const kelimeler = [];
  const yazilan = new Set();
  for (const parca of sadelestir(metin).split(/\s+/)) {
    if (!parca) continue;
    if (parca.startsWith('#')) {
      const etiket = etiketBul(parca.slice(1));
      if (etiket) { yazilan.add(etiket); continue; }
      if (parca.length === 1) continue; // yalnız "#": henüz etiket yazılıyor
    }
    kelimeler.push(parca.replace(/^#/, ''));
  }
  return { kelimeler: [...new Set(kelimeler)], yazilan };
}

/** "no" -> not; "pdf" -> belge; birden çok etiketle başlayan ("k") ya da bilinmeyen: null. */
function etiketBul(ad) {
  if (!ad) return null;
  const tam = ETIKETLER.find((e) => sadelestir(e.yazi) === ad || e.benzer.includes(ad));
  if (tam) return tam.ad;
  const onekli = ETIKETLER.filter((e) => sadelestir(e.yazi).startsWith(ad) || e.benzer.some((b) => b.startsWith(ad)));
  return onekli.length === 1 ? onekli[0].ad : null;
}

/** Kayıtları kelimelere göre puanlar. Etiket süzgeci uygulanmaz: etiket sayıları için. */
export function esle(kayitlar, kelimeler) {
  const bulunan = [];
  for (const r of kayitlar) {
    let puan = TURLER[r.t].agirlik;
    let metinde = 0;
    let uygun = true;
    for (const w of kelimeler) {
      const yer = r.s.indexOf(w);
      if (yer >= 0) {
        metinde += 1;
        puan += r.s === w ? 100 : yer === 0 ? 60 : sinirMi(r.s, yer) ? 40 : 20;
      } else if (r.c.includes(w)) {
        puan += 5;
      } else {
        uygun = false;
        break;
      }
    }
    if (uygun && metinde) bulunan.push({ r, puan });
  }
  return bulunan.sort((a, b) => b.puan - a.puan || a.r.sira - b.r.sira).map((b) => b.r);
}

/** Metinde kelimelerin geçtiği [bas, son) aralıkları (üst üste binenler birleşir). */
export function vurguAraliklari(metin, kelimeler) {
  const s = sadelestir(metin);
  if (s.length !== metin.length || !kelimeler.length) return [];
  const aralik = [];
  for (const w of kelimeler) {
    for (let yer = s.indexOf(w); yer >= 0; yer = s.indexOf(w, yer + w.length)) aralik.push([yer, yer + w.length]);
  }
  aralik.sort((a, b) => a[0] - b[0]);
  const birlesik = [];
  for (const a of aralik) {
    const son = birlesik[birlesik.length - 1];
    if (son && a[0] <= son[1]) son[1] = Math.max(son[1], a[1]);
    else birlesik.push([...a]);
  }
  return birlesik;
}

/** Uzun metinden (not) ilk eşleşmenin çevresini keser: { metin, aralik } */
export function ozetKes(metin, kelimeler) {
  const duz = metin.replace(/\s+/g, ' ').trim();
  if (duz.length <= OZET_UZUNLUK) return { metin: duz, aralik: vurguAraliklari(duz, kelimeler) };
  const ilk = vurguAraliklari(duz, kelimeler)[0];
  const bas = ilk ? Math.max(0, Math.min(ilk[0] - 45, duz.length - OZET_UZUNLUK)) : 0;
  const parca = duz.slice(bas, bas + OZET_UZUNLUK);
  const onek = bas > 0 ? '… ' : '';
  const sonek = bas + OZET_UZUNLUK < duz.length ? ' …' : '';
  const ham = onek + parca + sonek;
  return { metin: ham, aralik: vurguAraliklari(ham, kelimeler) };
}

function vurgula(metin, aralik) {
  const parcalar = [];
  let son = 0;
  for (const [bas, bit] of aralik) {
    if (bas > son) parcalar.push(metin.slice(son, bas));
    parcalar.push(el('mark', { text: metin.slice(bas, bit) }));
    son = bit;
  }
  if (son < metin.length) parcalar.push(metin.slice(son));
  return parcalar;
}

// ----------------------------------------------------------------- gezinme
/** Sonucun açılacağı adres: grubun içindeki klasör grubun altında açılır (uygulama.js rotaları). */
export function sonucAdresi(r) {
  if (r.t === 'grup') return `#/g/${r.g}`;
  const on = r.g ? `#/g/${r.g}` : '#';
  const klasor = `${on}/k/${r.k}`;
  return r.t === 'klasor' ? klasor : `${klasor}/${TURLER[r.t].panel}`;
}

// ----------------------------------------------------------------- arayüz
let acik = null; // açık arama penceresi (Ctrl+K ikinci kez basılınca kapanır)
let sonKayitlar = null; // son yüklenen dizin: yeniden açılışta anında gösterilir, arkada tazelenir

/** Ctrl+K / arama düğmesi: aramayı açar, açıksa kapatır. ctx.aramaHedefi panellere iletilir. */
export function aramaAc(ctx, baslangic = '') {
  if (acik) {
    if (baslangic) {
      const mevcutGirdi = acik.querySelector('.arama-girdi');
      if (mevcutGirdi) {
        mevcutGirdi.value = baslangic;
        mevcutGirdi.dispatchEvent(new Event('input'));
        mevcutGirdi.focus();
      }
      return;
    }
    acik.close();
    return;
  }
  // başka bir pencere, ışık kutusu ya da odak ekranı açıkken arama açılmaz
  if (document.querySelector('dialog[open], .isik-kutusu, .odak-ekran')) return;

  let kayitlar = sonKayitlar || [];
  const secili = new Set(); // düğmeyle seçilen etiketler
  let satirlar = []; // ekrandaki sonuçlar
  let aktif = 0;
  let pdfSonuc = null; // son PDF içi arama: { sorgu, veri } (sunucu yanıtı)
  let pdfSayac = 0; // eski yanıtlar yeni sorguyu ezmesin
  let pdfZamanlayici = null;

  const girdi = el('input', {
    class: 'arama-girdi', type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'arama-sonuclari',
    'aria-label': 'Ara', placeholder: 'Konu, not, belge ara…', autocomplete: 'off', autocapitalize: 'off',
    spellcheck: false, enterkeyhint: 'go',
  });
  const kapat = el('button', { class: 'ikon-dugme arama-kapat', type: 'button', 'aria-label': 'Aramayı kapat', title: 'Kapat (Esc)' }, ikon('kapat'));
  const etiketDugmeleri = new Map(ETIKETLER.map((e) => [e.ad, el('button', {
    class: 'arama-etiket', type: 'button', 'aria-pressed': 'false', dataset: { etiket: e.ad },
    on: { click: () => etiketDegistir(e.ad) },
  }, e.yazi, el('span', { class: 'arama-sayi mono' }))]));
  const etiketler = el('div', { class: 'arama-etiketler', role: 'group', 'aria-label': 'Etiketler' }, ...etiketDugmeleri.values());
  const liste = el('ul', { class: 'arama-sonuc', id: 'arama-sonuclari', role: 'listbox', 'aria-label': 'Sonuçlar' });
  const durum = el('div', { class: 'arama-durum', 'aria-live': 'polite' });
  const ipucu = el('div', { class: 'arama-ipucu mono', 'aria-hidden': 'true' },
    el('span', { text: '↑↓ gez' }), el('span', { text: 'Enter aç' }), el('span', { text: '#not #konu #belge ile daralt' }));

  const pencere = pencereKur(
    el('div', { class: 'arama-ust' }, ikon('ara'), girdi, kapat),
    etiketler,
    el('div', { class: 'arama-govde' }, liste, durum),
    ipucu,
  );
  pencere.classList.add('arama');
  pencere.setAttribute('aria-label', 'Genel arama');
  acik = pencere;
  pencere.addEventListener('close', () => { acik = null; pdfSayac += 1; clearTimeout(pdfZamanlayici); });
  kapat.addEventListener('click', () => pencere.close());

  function etiketDegistir(ad) {
    // yazarak seçilmiş etikete basmak onu yazıdan da kaldırır; aksi halde düğme durumu değişir
    const { yazilan } = sorguCoz(girdi.value);
    if (yazilan.has(ad)) {
      girdi.value = girdi.value.split(/\s+/).filter((p) => !(p.startsWith('#') && etiketBul(sadelestir(p.slice(1))) === ad)).join(' ');
      secili.delete(ad);
    } else if (secili.has(ad)) secili.delete(ad);
    else secili.add(ad);
    yenile();
    pdfIste(); // 'Belge' seçilip kaldırılınca PDF içi arama da açılır/kapanır
    girdi.focus({ preventScroll: true });
  }

  function sec(i) {
    if (!satirlar.length) return;
    aktif = (i + satirlar.length) % satirlar.length;
    liste.querySelectorAll('[aria-selected="true"]').forEach((s) => s.setAttribute('aria-selected', 'false'));
    const oge = liste.children[aktif];
    oge.setAttribute('aria-selected', 'true');
    girdi.setAttribute('aria-activedescendant', oge.id);
    oge.scrollIntoView({ block: 'nearest' });
  }

  function git(r) {
    const adres = sonucAdresi(r);
    const panel = TURLER[r.t].panel;
    ctx.aramaHedefi = panel ? { klasor: r.k, panel, i: r.i, ad: r.ad, sayfa: r.sayfa } : null;
    pencere.close();
    if (location.hash === adres) window.dispatchEvent(new Event('dm:arama-hedef')); // zaten orada: yalnız öne çıkar
    else location.hash = adres;
  }

  function satirKur(r, kelimeler, i) {
    if (r.icerik) { // PDF'in içinden bir sayfa: parça sunucudan gelir, vurgu aralıkları da
      return el('li', {
        class: `arama-satir${r.ilk ? ' arama-pdf-ilk' : ''}`, id: `arama-s${i}`, role: 'option', 'aria-selected': 'false',
        on: { click: () => git(r), pointermove: () => { if (aktif !== i) sec(i); } },
      },
      el('span', { class: 'arama-rozet mono', text: `PDF s.${r.sayfa}` }),
      el('span', { class: 'arama-metin', lang: 'tr' }, ...vurgula(r.m, r.aralik)),
      el('span', { class: 'arama-baglam mono', text: r.baglam }));
    }
    const tur = TURLER[r.t];
    const kes = r.t === 'not' ? ozetKes(r.m, kelimeler) : { metin: r.m, aralik: vurguAraliklari(r.m, kelimeler) };
    return el('li', {
      class: 'arama-satir', id: `arama-s${i}`, role: 'option', 'aria-selected': 'false',
      on: { click: () => git(r), pointermove: () => { if (aktif !== i) sec(i); } },
    },
    el('span', { class: 'arama-rozet mono', text: tur.rozet }),
    el('span', { class: 'arama-metin', lang: 'tr' }, ...vurgula(kes.metin, kes.aralik)),
    r.baglam && el('span', { class: 'arama-baglam mono', text: r.baglam }));
  }

  /** Sunucudan gelen PDF içi sonuçları arama satırlarına çevirir (yalnız şu anki sorguya ait olanlar). */
  function pdfSatirlari(kelimeler, etkin) {
    if (!pdfSonuc || pdfSonuc.sorgu !== kelimeler.join(' ') || (etkin.size && !etkin.has('belge'))) return [];
    const klasorler = new Map(kayitlar.filter((r) => r.t === 'klasor').map((r) => [r.k, r]));
    const satirlar = (pdfSonuc.veri.sonuclar || []).filter((s) => klasorler.has(s.k)).map((s) => {
      const k = klasorler.get(s.k);
      return {
        t: 'pdf', icerik: true, k: s.k, g: k.g, ad: s.ad, sayfa: s.sayfa, m: s.parca, aralik: s.aralik,
        baglam: [k.baglam, k.m, s.ad].filter(Boolean).join(' › '),
      };
    });
    if (satirlar.length) satirlar[0].ilk = true;
    return satirlar;
  }

  /** Durum satırının PDF içi aramaya ait eki (okunuyor, metin yok, ulaşılamadı). */
  function pdfEki(kelimeler) {
    if (durum.dataset.pdfMesaj) return ` · ${durum.dataset.pdfMesaj}`;
    if (!pdfSonuc || pdfSonuc.sorgu !== kelimeler.join(' ')) return '';
    const d = pdfSonuc.veri;
    if (d.arac === false) return ' · PDF içi arama kapalı (pdftotext kurulu değil)';
    const parca = [];
    if (d.bekleyen > 0) parca.push(`${d.bekleyen} PDF okunuyor…`);
    if (d.metinsiz > 0) parca.push(`${d.metinsiz} PDF’de metin yok (taranmış)`);
    return parca.length ? ` · ${parca.join(' · ')}` : '';
  }

  /** Sorguya göre sonuçları (ve etiket sayılarını) yeniden çizer. korusun: seçili satır yerinde kalsın. */
  function yenile(korusun = false) {
    const { kelimeler, yazilan } = sorguCoz(girdi.value);
    const etkin = new Set([...secili, ...yazilan]);
    let eslesen;
    if (kelimeler.length) eslesen = esle(kayitlar, kelimeler);
    else if (etkin.size) eslesen = kayitlar; // yalnız etiket: o türün hepsi
    else eslesen = kayitlar.filter((r) => r.t === 'grup' || r.t === 'klasor'); // boş arama: klasörlere hızlı geçiş

    const pdfSatir = pdfSatirlari(kelimeler, etkin);
    const sayilar = new Map();
    for (const r of eslesen) sayilar.set(TURLER[r.t].etiket, (sayilar.get(TURLER[r.t].etiket) || 0) + 1);
    if (pdfSatir.length) sayilar.set('belge', (sayilar.get('belge') || 0) + pdfSatir.length);
    for (const [ad, dugme] of etiketDugmeleri) {
      dugme.setAttribute('aria-pressed', String(etkin.has(ad)));
      dugme.querySelector('.arama-sayi').textContent = kelimeler.length || etkin.size ? String(sayilar.get(ad) || 0) : '';
      dugme.classList.toggle('bos', (kelimeler.length || etkin.size) && !sayilar.get(ad));
    }

    const sonuc = etkin.size ? eslesen.filter((r) => etkin.has(TURLER[r.t].etiket)) : eslesen;
    const gosterilen = sonuc.slice(0, GOSTER);
    satirlar = [...gosterilen, ...pdfSatir];
    liste.replaceChildren(...satirlar.map((r, i) => satirKur(r, kelimeler, i)));
    aktif = korusun ? Math.min(aktif, Math.max(0, satirlar.length - 1)) : 0;
    if (satirlar.length) sec(aktif);
    else girdi.removeAttribute('aria-activedescendant');

    const toplam = sonuc.length + pdfSatir.length;
    if (!kayitlar.length) durum.textContent = durum.dataset.mesaj || 'Dizin yükleniyor…';
    else if (!kelimeler.length && !etkin.size) durum.textContent = gosterilen.length ? 'Klasörler ve gruplar · yazarak ara' : 'Henüz klasör yok';
    else if (!toplam) durum.textContent = `Sonuç yok${pdfEki(kelimeler)}`;
    else {
      const taban = sonuc.length > GOSTER ? `${toplam} sonuç · ilk ${GOSTER} gösteriliyor, aramayı daralt` : `${toplam} sonuç`;
      durum.textContent = taban + (pdfSatir.length ? ` · ${pdfSatir.length} PDF içinde` : '') + pdfEki(kelimeler);
    }
  }

  /** PDF içinde arar (sunucu sayfa metnini tarar). Yazma bitince bir kez sorulur; PDF'ler hâlâ okunuyorsa yenilenir. */
  function pdfIste(bekleme = PDF_BEKLEME_MS, deneme = 0) {
    clearTimeout(pdfZamanlayici);
    const { kelimeler, yazilan } = sorguCoz(girdi.value);
    const etkin = new Set([...secili, ...yazilan]);
    const sorgu = kelimeler.join(' ');
    if (sorgu.length < 3 || (etkin.size && !etkin.has('belge'))) {
      pdfSayac += 1;
      if (pdfSonuc || durum.dataset.pdfMesaj) { pdfSonuc = null; durum.dataset.pdfMesaj = ''; yenile(true); }
      return;
    }
    pdfZamanlayici = setTimeout(async () => {
      const no = ++pdfSayac;
      try {
        const veri = await api.pdfAra(sorgu);
        if (no !== pdfSayac || acik !== pencere) return;
        pdfSonuc = { sorgu, veri };
        durum.dataset.pdfMesaj = '';
        yenile(true);
        if (veri.bekleyen > 0 && deneme < PDF_AZAMI_DENEME) pdfIste(PDF_YENIDEN_MS, deneme + 1);
      } catch (hata) {
        if (no !== pdfSayac || acik !== pencere) return;
        pdfSonuc = null;
        durum.dataset.pdfMesaj = `PDF içinde aranamadı: ${hata.message}`;
        yenile(true);
      }
    }, bekleme);
  }

  girdi.addEventListener('input', () => { durum.dataset.pdfMesaj = ''; yenile(); pdfIste(); });
  girdi.addEventListener('keydown', (olay) => {
    if (olay.key === 'ArrowDown') { olay.preventDefault(); sec(aktif + 1); }
    else if (olay.key === 'ArrowUp') { olay.preventDefault(); sec(aktif - 1); }
    else if (olay.key === 'Enter' && satirlar[aktif]) { olay.preventDefault(); git(satirlar[aktif]); }
  });

  pencere.showModal();
  if (baslangic) girdi.value = baslangic;
  girdi.focus();
  yenile();
  if (baslangic) pdfIste();

  // dizin: önce son kopya (varsa) gösterilir, taze olan gelince sonuçlar yenilenir
  api.dizin().then((ham) => {
    sonKayitlar = kayitlariKur(ham);
    kayitlar = sonKayitlar;
    durum.dataset.mesaj = '';
    if (acik === pencere) yenile();
  }).catch((hata) => {
    durum.dataset.mesaj = hata.message || 'Arama dizini alınamadı';
    if (acik === pencere && !kayitlar.length) yenile();
  });
}

/**
 * Panel görünümü için: arama sonucundaki ögeyi bulup ekrana getirir ve kısa süre vurgular.
 * govde: panelin kökü; hedef: ctx.aramaHedefi { klasor, panel, i?, ad? }. Bulunursa true.
 */
export function hedefiGoster(govde, hedef) {
  if (!hedef) return false;
  const secici = hedef.i ? `[data-id="${CSS.escape(hedef.i)}"]` : hedef.ad ? `[data-ad="${CSS.escape(hedef.ad)}"]` : null;
  const oge = secici && govde.querySelector(secici);
  if (!oge) return false;
  oge.scrollIntoView({ block: 'center', behavior: azHareket() ? 'auto' : 'smooth' });
  oge.classList.remove('arama-hedef');
  void oge.offsetWidth; // animasyon baştan başlasın
  oge.classList.add('arama-hedef');
  setTimeout(() => oge.classList.remove('arama-hedef'), 2400);
  return true;
}
