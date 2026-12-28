// Yerel görünüm: bilgisayarın son bilinen verisinin üstüne kuyrukta bekleyen değişiklikleri uygular.
// Telefon çevrimdışıyken ekran böylece "değişiklik yapılmış" hali gösterir; bilgisayar açılıp kuyruk
// boşalınca aynı veri sunucudan gelir. Uygulayıcılar yinelenmeye dayanıklıdır (aynı öge iki kez
// uygulansa da sonuç değişmez): yolda olan istek sunucuya ulaştıysa çift görünmesin.

import { kuyruk } from './kuyruk.js';

const KLASOR = /^\/api\/klasorler\/([0-9a-f]{8})(?:\/(.*))?$/;
const KATLAR = ['pdf', 'gorsel', 'ses', 'dosya'];
const LISTELER = ['konular', 'notlar', 'hatirlatmalar'];
const simdi = () => new Date().toISOString();

function coz(yol) {
  const m = yol.match(KLASOR);
  return m ? { kid: m[1], alt: m[2] ?? '' } : { kid: null, alt: null };
}

/** PUT .../konular gibi liste yazımında listenin adı, değilse null. */
export function listeAlani(yol) {
  const { alt } = coz(yol);
  return LISTELER.includes(alt) ? alt : null;
}

export function ozetYap(g) {
  const an = simdi();
  return {
    id: g.id, ad: g.ad, tur: g.tur || 'ders', olusturma: an, guncelleme: an,
    konu_toplam: 0, konu_biten: 0, konu_yarim: 0, tekrar_bekleyen: 0, sinav: g.sinav || null,
    hatirlatma_vadeli: 0, hatirlatma_siradaki: null, not_sayisi: 0,
    sayilar: Object.fromEntries(KATLAR.map((k) => [k, 0])),
  };
}

function detayYap(g) {
  return {
    ...ozetYap(g), konular: [], notlar: [], hatirlatmalar: [],
    ogeler: Object.fromEntries(KATLAR.map((k) => [k, []])),
  };
}

/** Liste değişince özet sayılarını yeniler (ana ekrandaki kartlar doğru görünsün). */
function sayilariYenile(ozet, alan, liste) {
  if (alan === 'konular') {
    ozet.konu_toplam = liste.length;
    ozet.konu_biten = liste.filter((k) => k.durum === 'bitti' || k.bitti).length;
    ozet.konu_yarim = liste.filter((k) => k.durum === 'yarim').length;
  } else if (alan === 'notlar') {
    ozet.not_sayisi = liste.length;
  } else if (alan === 'hatirlatmalar') {
    const acik = liste.filter((h) => !h.bitti).sort((a, b) => String(a.zaman).localeCompare(String(b.zaman)));
    ozet.hatirlatma_siradaki = acik[0] ? { metin: acik[0].metin, zaman: acik[0].zaman } : null;
  }
}

const zamanSirasi = (a, b) => String(a.zaman).localeCompare(String(b.zaman));

// ------------------------------------------------------------- uygulayıcılar
function listeyeUygula(oge, veri) {
  const { kid, alt } = coz(oge.yol);
  if (oge.yol === '/api/klasorler' && oge.yontem === 'POST') {
    veri = veri || { klasorler: [] };
    if (!veri.klasorler.some((k) => k.id === oge.govde.id)) veri.klasorler.push(ozetYap(oge.govde));
    return veri;
  }
  if (!veri) return veri;
  if (oge.yol.startsWith('/api/gruplar')) return gruplaraUygula(oge, veri);
  if (oge.yol === '/api/sira') {
    const yer = new Map(oge.govde.sira.map((id, i) => [id, i]));
    veri.klasorler.sort((a, b) => (yer.get(a.id) ?? 1e9) - (yer.get(b.id) ?? 1e9));
    veri.sira = oge.govde.sira;
    return veri;
  }
  const ozet = kid && veri.klasorler.find((k) => k.id === kid);
  if (!ozet) return veri;
  if (alt === '' && oge.yontem === 'DELETE') veri.klasorler = veri.klasorler.filter((k) => k.id !== kid);
  else if (alt === '' && oge.yontem === 'PATCH') Object.assign(ozet, oge.govde);
  else if (listeAlani(oge.yol) && oge.yontem === 'PUT') sayilariYenile(ozet, alt, oge.govde[alt]);
  else if (oge.dosya) ozet.sayilar[alt.split('/')[1]] += 1;
  else if (alt.startsWith('ogeler/') && oge.yontem === 'DELETE') {
    const kat = alt.split('/')[1];
    ozet.sayilar[kat] = Math.max(0, (ozet.sayilar[kat] || 0) - 1);
  }
  return veri;
}

/** Ana ekran gruplarına bekleyen değişiklikler: kur, adlandır, sırala, kaldır (sunucudaki kurallarla aynı). */
function gruplaraUygula(oge, veri) {
  const gruplar = (veri.gruplar ||= []);
  const gid = decodeURIComponent(oge.yol.slice('/api/gruplar/'.length));
  if (oge.yol === '/api/gruplar' && oge.yontem === 'POST') {
    if (!gruplar.some((g) => g.id === oge.govde.id)) gruplar.push({ id: oge.govde.id, ad: oge.govde.ad.trim() });
  } else if (oge.yontem === 'PATCH') {
    const grup = gruplar.find((g) => g.id === gid);
    if (grup) grup.ad = oge.govde.ad.trim();
  } else if (oge.yontem === 'DELETE') {
    veri.gruplar = gruplar.filter((g) => g.id !== gid);
    veri.sira = (veri.sira || []).filter((id) => id !== gid); // üyeler sırada grubun arkasında: olduğu yerde döner
    for (const k of veri.klasorler) if (k.grup === gid) k.grup = null;
  }
  return veri;
}

function detayaUygula(oge, hedefKid, veri) {
  const { kid, alt } = coz(oge.yol);
  if (oge.yol === '/api/klasorler' && oge.yontem === 'POST' && oge.govde.id === hedefKid) {
    return veri || detayYap(oge.govde);
  }
  if (kid !== hedefKid || !veri) return veri;
  const parca = alt.split('/');
  if (alt === '') {
    if (oge.yontem === 'DELETE') return null;
    if (oge.yontem === 'PATCH') Object.assign(veri, oge.govde);
  } else if (listeAlani(oge.yol) && oge.yontem === 'PUT') {
    veri[alt] = structuredClone(oge.govde[alt]);
    sayilariYenile(veri, alt, veri[alt]);
  } else if (alt === 'hatirlatmalar' && oge.yontem === 'POST') {
    if (!veri.hatirlatmalar.some((h) => h.id === oge.govde.id)) {
      veri.hatirlatmalar.push({
        id: oge.govde.id, metin: oge.govde.metin, zaman: oge.govde.zaman, bitti: false, bildirildi: false,
        ...(oge.govde.yinele ? { yinele: oge.govde.yinele } : {}),
      });
      veri.hatirlatmalar.sort(zamanSirasi);
    }
  } else if (parca[0] === 'hatirlatmalar' && oge.yontem === 'PATCH') {
    const h = veri.hatirlatmalar.find((x) => x.id === decodeURIComponent(parca[1]));
    if (h) hatirlatmayiGuncelle(h, oge.govde);
  } else if (alt === 'odak') {
    const konu = veri.konular.find((k) => k.id === oge.govde.konu);
    if (konu) konu.odak_dk = (konu.odak_dk || 0) + oge.govde.dakika;
  } else if (parca[0] === 'ogeler') {
    const liste = veri.ogeler[parca[1]];
    if (!liste) return veri;
    const ad = parca[2] && decodeURIComponent(parca[2]);
    if (oge.dosya && !liste.some((o) => o.ad === oge.ek.ad)) {
      liste.unshift({ ad: oge.ek.ad, boyut: oge.dosya.size, degisme: new Date(oge.zaman).toISOString(), meta: oge.ek.meta || {}, bekliyor: true });
      veri.sayilar[parca[1]] = liste.length;
    } else if (oge.yontem === 'DELETE' && ad) {
      veri.ogeler[parca[1]] = liste.filter((o) => o.ad !== ad);
      veri.sayilar[parca[1]] = veri.ogeler[parca[1]].length;
    } else if (oge.yontem === 'PATCH' && ad) {
      const o = liste.find((x) => x.ad === ad);
      if (o) o.ad = oge.govde.ad;
    } else if (oge.yontem === 'PUT' && ad && parca[3] === 'not') {
      const o = liste.find((x) => x.ad === ad);
      if (o) o.meta = gorselNotuYaz(o.meta, oge.govde.not);
    }
  }
  return veri;
}

/** Görsel notunu meta'ya işler (boş metin notu siler); sunucudaki depo.gorsel_notu ile aynı kural. */
function gorselNotuYaz(meta, metin) {
  const yeni = { ...meta };
  const temiz = String(metin ?? '').trim().slice(0, 300);
  if (temiz) yeni.not = temiz;
  else delete yeni.not;
  return yeni;
}

/** PATCH gövdesi: bitti ve/veya yeni zaman (yeni zaman hatırlatmayı yeniden kurar, sunucudaki kuralın aynısı). */
function hatirlatmayiGuncelle(h, govde) {
  if (govde.zaman !== undefined) { h.zaman = govde.zaman; h.bildirildi = false; h.bitti = false; }
  if (govde.bitti !== undefined) h.bitti = Boolean(govde.bitti);
}

function takvimeUygula(oge, veri) {
  if (!veri) return veri;
  const ajanda = oge.yol.match(/^\/api\/ajanda\/(\d{4}-\d\d-\d\d)$/)?.[1];
  if (ajanda && oge.yontem === 'PUT' && ajanda >= veri.bas && ajanda <= veri.bit) {
    const kutu = veri.gunler[ajanda] ||= { sinav: [], hatirlatma: [], tekrar: [], biten: [], odak: {}, odak_dk: 0 };
    if (oge.govde.not !== undefined) kutu.not = oge.govde.not;
    if (oge.govde.gorevler !== undefined) kutu.gorev = structuredClone(oge.govde.gorevler);
    return veri;
  }
  const { kid, alt } = coz(oge.yol);
  if (!kid) return veri;
  const gunler = Object.values(veri.gunler);
  const ekle = (h) => {
    const gun = String(h.zaman).slice(0, 10);
    if (gun < veri.bas || gun > veri.bit) return;
    const kutu = veri.gunler[gun] ||= { sinav: [], hatirlatma: [], tekrar: [], biten: [], odak: {}, odak_dk: 0 };
    if (kutu.hatirlatma.some((x) => x.kid === kid && x.id === h.id)) return;
    kutu.hatirlatma.push({
      kid, klasor: oge.ek?.klasor || '', id: h.id, metin: h.metin, zaman: h.zaman, bitti: Boolean(h.bitti),
      ...(h.yinele ? { yinele: h.yinele } : {}),
    });
    kutu.hatirlatma.sort(zamanSirasi);
  };
  if (alt === 'odak' && oge.yontem === 'POST') {
    const d = new Date(oge.zaman);
    const gun = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (gun < veri.bas || gun > veri.bit) return veri;
    const kutu = veri.gunler[gun] ||= { sinav: [], hatirlatma: [], tekrar: [], biten: [], odak: {}, odak_dk: 0 };
    kutu.odak = { ...kutu.odak, [kid]: (kutu.odak?.[kid] || 0) + oge.govde.dakika };
    kutu.odak_dk = (kutu.odak_dk || 0) + oge.govde.dakika;
    return veri;
  }
  if (alt === '' && oge.yontem === 'DELETE') {
    for (const g of gunler) for (const tur of ['sinav', 'hatirlatma', 'tekrar', 'biten']) g[tur] = g[tur].filter((x) => x.kid !== kid);
  } else if (alt === 'hatirlatmalar' && oge.yontem === 'POST') {
    ekle(oge.govde);
  } else if (alt === 'hatirlatmalar' && oge.yontem === 'PUT') {
    for (const g of gunler) g.hatirlatma = g.hatirlatma.filter((x) => x.kid !== kid);
    oge.govde.hatirlatmalar.forEach(ekle);
  } else if (alt.startsWith('hatirlatmalar/') && oge.yontem === 'PATCH') {
    const hid = decodeURIComponent(alt.split('/')[1]);
    // Vakti değişen (ertelenen) hatırlatma başka güne geçer: bağlantı gelince takvim zaten yeniden okunur.
    for (const g of gunler) for (const h of g.hatirlatma) if (h.kid === kid && h.id === hid) hatirlatmayiGuncelle(h, oge.govde);
  }
  return veri;
}

/** GET yolunun verisine (bilgisayarın son bilinen hali, yoksa null) bekleyen değişiklikleri uygular. */
export function ortula(yol, veri) {
  let sonuc = veri ? structuredClone(veri) : null;
  if (!kuyruk().length) return sonuc;
  const { kid, alt } = coz(yol);
  for (const oge of kuyruk()) {
    if (yol === '/api/klasorler') sonuc = listeyeUygula(oge, sonuc);
    else if (kid && alt === '') sonuc = detayaUygula(oge, kid, sonuc);
    else if (alt?.startsWith('cizim/') && oge.yontem === 'PUT' && oge.yol === yol) sonuc = { r: oge.govde.r, ...structuredClone(oge.govde.cizim) };
    else if (yol.startsWith('/api/takvim')) sonuc = takvimeUygula(oge, sonuc);
  }
  return sonuc;
}

/** Kuyruğa alınan yazma için, sunucu yanıtının yerine geçen yerel yanıt. ham(yol): son bilinen veri. */
export function yerelYanit(oge, ham) {
  const { kid, alt } = coz(oge.yol);
  const parca = (alt || '').split('/');
  const detay = () => (kid ? ortula(`/api/klasorler/${kid}`, ham(`/api/klasorler/${kid}`)) : null);
  if (oge.yol === '/api/klasorler') return ozetYap(oge.govde);
  if (oge.yol === '/api/sira') return { sira: oge.govde.sira };
  if (oge.yol === '/api/gruplar') return { id: oge.govde.id, ad: oge.govde.ad.trim() };
  if (oge.yol.startsWith('/api/gruplar/') && oge.yontem === 'PATCH') {
    return { id: decodeURIComponent(oge.yol.slice('/api/gruplar/'.length)), ad: oge.govde.ad.trim() };
  }
  if (alt === '' && oge.yontem === 'PATCH') {
    const liste = ortula('/api/klasorler', ham('/api/klasorler'));
    return liste?.klasorler.find((k) => k.id === kid) || { id: kid, ...oge.govde };
  }
  if (listeAlani(oge.yol)) return { [alt]: oge.govde[alt], cakisma: 0 };
  if (alt === 'hatirlatmalar' && oge.yontem === 'POST') return { ...oge.govde, bitti: false, bildirildi: false };
  if (parca[0] === 'hatirlatmalar') return { id: decodeURIComponent(parca[1]), ...oge.govde };
  if (alt === 'odak') {
    const konu = detay()?.konular.find((k) => k.id === oge.govde.konu);
    return { konu: konu?.id ?? null, odak_dk: konu?.odak_dk ?? null, bugun_dk: null };
  }
  if (oge.dosya) return { ad: oge.ek.ad, boyut: oge.dosya.size, degisme: new Date(oge.zaman).toISOString(), meta: oge.ek.meta || {}, bekliyor: true };
  if (parca[0] === 'ogeler' && oge.yontem === 'PATCH') {
    return detay()?.ogeler[parca[1]]?.find((o) => o.ad === oge.govde.ad) || { ad: oge.govde.ad, meta: {} };
  }
  if (alt.endsWith('/goruldu')) return {};
  if (oge.yontem === 'PUT' && parca[0] === 'ogeler' && parca[3] === 'not') {
    return detay()?.ogeler[parca[1]]?.find((o) => o.ad === decodeURIComponent(parca[2]))?.meta || {};
  }
  return { tamam: true };
}
