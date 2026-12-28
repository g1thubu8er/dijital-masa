// Giriş noktası: adres çubuğundaki #/... rotasını görünüme çevirir ve geçişi seçer.
//   #/                 ana ekran
//   #/k/<id>           klasör tezgâhı
//   #/k/<id>/<panel>   panel: klasörün üstünde ortada açılan pencere (klasör görünümü altında durur: gorunum.alt)
//   #/g/<grup>         grup sayfası (ana ekrandaki grup karesi); grubun içindeki klasör ve paneli
//   #/g/<grup>/k/<id>[/<panel>]  aynı klasör/panel, bir seviye aşağıda (geri grup sayfasına döner)
//   #/takvim           aylık takvim
//   #/gelen            gelen kutusu (telefonun Paylaş menüsünden gelen dosyalar)
// Bütün seviyeler aynı temadadır (tema.js); geçişte perdenin ortasından gri bir bant geçer.

import './iz.js'; // imleç gölgesi ve kart ışığı (yan etkili modül)
import * as gecis from './gecis.js';
import { aramaAc } from './arama.js';
import { anaGorunum } from './gorunumler/ana.js';
import { gelenGorunum } from './gorunumler/gelen.js';
import { grupGorunum } from './gorunumler/grup.js';
import { klasorGorunum } from './gorunumler/klasor.js';
import { panelGorunum } from './gorunumler/panel.js';
import { takvimGorunum } from './gorunumler/takvim.js';
import { bildir, el, yaziAlanindaMi } from './ortak.js';
import { PANELLER } from './paneller/index.js';
import { simdiAc } from './simdi.js';
import { odakAc } from './odak.js';
import { api, telefonaIndir } from './api.js';
import { temaSinifi, zeminRengi } from './tema.js';
import { dokunmatikMi } from './yakala.js';
import { baglanGoster } from './gorunumler/baglan.js';
import { anahtar, uzakMi } from './uzak.js';
import { kuyrukHazirla } from './kuyruk.js';
import { asistan } from './asistan/cekirdek.js';
import { yuzenAyarla } from './asistan/yuzen.js';
import { esitlemeyiBaslat } from './esitle.js';
import { esitlemeDurumunuKur } from './esitleme-durumu.js';

const sahne = document.getElementById('sahne');

const ctx = {
  sonKlasor: null,
  sonGrup: null,
  sonPanel: null,
  git,
  geri,
  ara: () => aramaAc(ctx),
  aramaHedefi: null, // arama sonucundan açılan panelde öne çıkarılacak öge (panel.js)
  hemenKayit: false, // hızlı yakalamadan açılan Ses paneli kaydı hemen başlatır (yakala.js, panel.js)
};

let aktif = null;
let mesgul = false;
let bekleyen = false;
let yenileniyor = false;
let yenileBekliyor = false;
let derinlik = 0; // uygulama içinde kaç adım ileri gidildi (geri tuşu için)

function rotaCoz(hash) {
  const p = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  // grubun içindeyse tüm seviyeler bir aşağıdadır: ana ekran > grup > klasör > panel
  const grup = p[0] === 'g' && /^[0-9A-Za-z_-]{1,32}$/.test(p[1] || '') ? p[1] : null;
  const i = grup ? 2 : 0;
  const taban = grup ? 1 : 0;
  if (p[i] === 'k' && /^[0-9a-f]{8}$/.test(p[i + 1] || '')) {
    const panel = PANELLER[p[i + 2]] ? p[i + 2] : null;
    return { seviye: taban + (panel ? 2 : 1), klasor: p[i + 1], panel, grup };
  }
  if (grup) return { seviye: 1, klasor: null, panel: null, grup };
  if (p[0] === 'gelen') return { seviye: 1, klasor: null, panel: null, gelen: true };
  if (p[0] === 'takvim') return { seviye: 1, klasor: null, panel: null, takvim: true };
  return { seviye: 0, klasor: null, panel: null };
}

function rotaYaz(r) {
  if (r.seviye === 0) return '#/';
  if (r.takvim) return '#/takvim';
  if (r.gelen) return '#/gelen';
  const on = r.grup ? `#/g/${r.grup}` : '#';
  if (!r.klasor) return on;
  return `${on}/k/${r.klasor}${r.panel ? `/${r.panel}` : ''}`;
}

function ust(r) {
  if (r.panel) return { ...r, panel: null, seviye: r.seviye - 1 };
  if (r.klasor && r.grup) return { seviye: 1, klasor: null, panel: null, grup: r.grup };
  return { seviye: 0, klasor: null, panel: null };
}

function ayni(a, b) {
  return rotaYaz(a) === rotaYaz(b);
}

function git(rota) {
  // görünümler grubu bilmez: grup sayfasından açılan klasör ve paneller grubun altında kalır
  const grup = aktif?.rota.grup;
  if (grup && rota.klasor && !rota.grup) rota = { ...rota, grup, seviye: rota.seviye + 1 };
  derinlik += 1;
  location.hash = rotaYaz(rota);
}

function geri() {
  if (!aktif || aktif.rota.seviye === 0) return;
  if (derinlik > 0) {
    derinlik -= 1;
    history.back();
  } else {
    location.replace(rotaYaz(ust(aktif.rota)));
  }
}

async function kur(rota) {
  let gorunum;
  if (rota.seviye === 0) gorunum = await anaGorunum(ctx);
  else if (rota.takvim) gorunum = await takvimGorunum(ctx);
  else if (rota.gelen) gorunum = await gelenGorunum(ctx);
  else if (rota.grup && !rota.klasor) gorunum = await grupGorunum(rota.grup, ctx);
  else if (!rota.panel) gorunum = await klasorGorunum(rota.klasor, ctx);
  else {
    // Pencerenin altındaki klasör: açık olan (ya da açık pencerenin altındaki) kullanılır, yoksa kurulur.
    const altRota = ust(rota);
    const acik = [aktif, aktif?.alt].find((g) => g && ayni(g.rota, altRota));
    const alt = acik || await klasorGorunum(rota.klasor, ctx);
    alt.rota = altRota;
    try {
      gorunum = await panelGorunum(rota.klasor, rota.panel, ctx, alt);
    } catch (hata) {
      if (!acik) alt.yik?.();
      throw hata;
    }
  }
  gorunum.rota = rota; // klasör ve panel görünümleri grubu bilmez: tam rotayı yönlendirici yazar
  yuzenAyarla(rota.seviye > 0); // ana ekranda büyük küre görünümün içinde; diğerlerinde köşede küçük
  return gorunum;
}

/** İlk açılışta sunucuya ulaşılamadı (telefonda bilgisayar kapalı olabilir). */
function acilamadi(hata) {
  const kok = el('section', { class: `gorunum acilamadi ${temaSinifi()}`, 'aria-label': 'Açılamadı' },
    el('header', { class: 'ust' }, el('div', { class: 'marka', text: 'Dijital Masa' })),
    el('div', { class: 'acilamadi-govde' },
      el('h1', { text: 'Açılamadı' }),
      el('p', { class: 'soluk', text: hata?.message || 'Sunucuya ulaşılamadı.' }),
      el('button', { class: 'dugme dugme-birincil', type: 'button', text: 'Tekrar dene', on: { click: () => location.reload() } })));
  sahne.replaceChildren(kok);
  kok.querySelector('button').focus();
}

/** Telefondan açılmış ama henüz eşleşmemiş: önce bağlanma ekranı. */
const eslesmeBekliyor = () => uzakMi() && !anahtar();

let asistanBasladi = false;

async function rotaDegisti() {
  if (eslesmeBekliyor()) return;
  if (!asistanBasladi) { asistanBasladi = true; asistan.durumuYenile(); } // açılıştan itibaren "Masa" dinlensin (hangi ekranda olursa olsun)
  if (mesgul) {
    bekleyen = true;
    return;
  }
  const hedef = rotaCoz(location.hash);
  if (aktif && ayni(aktif.rota, hedef)) return;
  mesgul = true;
  // Pencere kapanıyorsa altındaki klasör zaten hazır: yeniden kurulmaz.
  const kapanis = Boolean(aktif?.alt && ayni(hedef, aktif.alt.rota));
  const yeniHazir = kapanis ? null : kur(hedef);
  try {
    if (!aktif) {
      aktif = await gecis.belir({ sahne, yeniHazir });
    } else {
      const eski = aktif;
      const e = eski.rota;
      if (hedef.panel && ayni(ust(hedef), e)) {
        aktif = await gecis.pencereAc({ sahne, eski, yeniHazir, kaynak: eski.kaynak(hedef), renk: zeminRengi() });
      } else if (hedef.panel && eski.alt && ayni(ust(hedef), eski.alt.rota)) {
        aktif = await gecis.pencereDegis({ sahne, eski, yeniHazir });
      } else if (eski.alt && ayni(hedef, eski.alt.rota)) {
        aktif = await gecis.pencereKapat({ eski, hedefBul: (alt) => alt.kaynak(e), renk: zeminRengi() });
      } else if (hedef.seviye === e.seviye + 1 && ayni(ust(hedef), e)) {
        aktif = await gecis.iceri({
          sahne, eski, yeniHazir, kaynak: eski.kaynak(hedef), dis: zeminRengi(), ic: zeminRengi(),
        });
      } else if (hedef.seviye === e.seviye - 1 && ayni(ust(e), hedef)) {
        aktif = await gecis.disari({
          sahne, eski, yeniHazir, hedefBul: (yeni) => yeni.kaynak(e), dis: zeminRengi(), ic: zeminRengi(),
        });
      } else {
        aktif = await gecis.solgun({ sahne, eski, yeniHazir });
      }
    }
    if (hedef.seviye > 0) ctx.sonTakvim = Boolean(hedef.takvim); // dönüşte odak takvim düğmesine
    if (hedef.klasor) ctx.sonKlasor = hedef.klasor;
    if (hedef.seviye > 0) ctx.sonGrup = hedef.grup || null; // ana ekrana dönüşte odak grup karesine
    if (hedef.panel) ctx.sonPanel = hedef.panel;
    if (hedef.seviye === 0) ctx.sonPanel = null;
    document.title = hedef.seviye === 0 ? 'Dijital Masa' : `${aktif.el.getAttribute('aria-label')} · Dijital Masa`;
    if (dokunmatikMi()) {
      // Parmakla kullanımda ilk karta/alana odak verilmez (çerçeve çizer, klavye açar); ekran okuyucu görünümün başına gelir.
      aktif.el.tabIndex = -1;
      aktif.el.focus({ preventScroll: true });
      aktif.hedefeGit?.();
    } else {
      aktif.odak?.();
    }
  } catch (hata) {
    // Anahtar reddedildi: bağlanma ekranı zaten açıldı (dm:eslesme-gerek), üstüne yazma.
    if (eslesmeBekliyor()) {
      mesgul = false;
      bekleyen = false;
      if (!document.querySelector('.gorunum.baglan')) baglanGoster(sahne);
      return;
    }
    console.error(hata);
    bildir(hata.message || 'Açılamadı');
    if (!aktif) {
      mesgul = false;
      // Ana ekran da açılamadıysa yeniden denemek döngüye girer: "tekrar dene" ekranı göster.
      if (hedef.seviye === 0) {
        acilamadi(hata);
        return;
      }
      location.replace('#/');
      rotaDegisti();
      return;
    }
    location.replace(rotaYaz(aktif.rota));
  } finally {
    mesgul = false;
  }
  if (bekleyen) {
    bekleyen = false;
    rotaDegisti();
  } else if (yenileBekliyor) {
    yenileBekliyor = false;
    yerindeYenile();
  }
}

async function yerindeYenile() {
  if (eslesmeBekliyor() || !aktif) return;
  if (mesgul || yenileniyor) {
    yenileBekliyor = true;
    return;
  }
  yenileniyor = true;
  try {
    if (aktif.yenile) {
      // Yerinde güncelle: küre/sohbet paneli, kaydırma konumu ve aktif etkileşim bozulmaz.
      await aktif.yenile();
    } else {
      const elAktif = document.activeElement;
      if (yaziAlanindaMi(elAktif) && !elAktif?.closest?.('.as-panel')) return;
      const hedef = aktif.rota;
      const yeni = await kur(hedef);
      aktif.yik?.();
      sahne.replaceChildren(yeni.el);
      yeni.eklendi?.();
      aktif = yeni;
    }
  } catch { /* arka plan tazeleme hatası yok sayılır */ } finally {
    yenileniyor = false;
    if (yenileBekliyor && !mesgul) {
      yenileBekliyor = false;
      yerindeYenile();
    }
  }
}

window.addEventListener('hashchange', rotaDegisti);
// Asistan "şunu aç" derse: adres rotaCoz'dan geçer (yalnız bilinen biçimler), geri tuşu normal çalışır.
window.addEventListener('dm:git', (olay) => {
  const hash = String(olay.detail || '');
  if (!/^#\/(?:takvim|(?:g\/[0-9A-Za-z_-]{1,32}\/?)?(?:k\/[0-9a-f]{8}(?:\/[a-z]{3,10})?)?)?$/.test(hash)) return;
  const rota = rotaCoz(hash);
  if (!aktif || !ayni(aktif.rota, rota)) git(rota);
});
window.addEventListener('dm:simdi', () => { if (!eslesmeBekliyor()) simdiAc(ctx); });
window.addEventListener('dm:yenile', () => yerindeYenile());
window.addEventListener('dm:esitlendi', () => yerindeYenile());
let sonGizli = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sonGizli = Date.now();
  else if (sonGizli && Date.now() - sonGizli > 8000) yerindeYenile();
});
window.addEventListener('dm:ara', (olay) => { if (!eslesmeBekliyor()) aramaAc(ctx, String(olay.detail || '')); });
window.addEventListener('dm:odak', async (olay) => {
  if (eslesmeBekliyor()) return;
  const { klasor, dakika } = olay.detail || {};
  if (!klasor) return;
  if (dakika === 25 || dakika === 50) localStorage.setItem('tezgah:odak-sure', String(dakika));
  try {
    const d = await api.detay(klasor);
    const siradaki = (d.konular || []).find((k) => k.durum === 'yarim') || (d.konular || []).find((k) => !k.bitti && k.durum !== 'bitti') || null;
    odakAc({
      klasorId: klasor,
      konu: siradaki || { id: null, ad: d.ad },
      bitince: async () => {},
    });
  } catch (h) {
    bildir(h.message || 'Odak açılamadı');
  }
});

// Ctrl+K (Mac: Cmd+K): genel arama. Alt+M: asistanı dinlet / sustur.
document.addEventListener('keydown', (olay) => {
  if (eslesmeBekliyor()) return;
  if ((olay.ctrlKey || olay.metaKey) && !olay.altKey && !olay.shiftKey && olay.key.toLowerCase() === 'k') {
    olay.preventDefault();
    aramaAc(ctx);
    return;
  }
  if (olay.altKey && !olay.ctrlKey && !olay.metaKey && !olay.shiftKey && olay.key.toLowerCase() === 'm') {
    olay.preventDefault();
    asistan.dinleDegistir();
  }
});

document.addEventListener('keydown', (olay) => {
  if (olay.key !== 'Escape' || olay.defaultPrevented) return;
  if (document.querySelector('dialog[open], .isik-kutusu, .acilir-menu, .odak-ekran')) return;
  if (yaziAlanindaMi()) {
    document.activeElement.blur();
    return;
  }
  geri();
});

// Anahtar reddedilirse (cihaz bilgisayardan kaldırıldı) bağlanma ekranına dön.
window.addEventListener('dm:eslesme-gerek', () => {
  if (document.querySelector('.gorunum.baglan')) return;
  if (aktif) gecis.kaldir(aktif);
  aktif = null;
  baglanGoster(sahne);
});

// Telefona kurulabilir uygulama (PWA): çevrimdışıyken son görülen hal önbellekten gelir.
let sonUyari = 0;
function onbellekUyarisi() {
  if (uzakMi()) return; // telefonda alttaki eşitleme hapı söyler
  if (Date.now() - sonUyari < 60000) return;
  sonUyari = Date.now();
  bildir('Sunucu kapalı: son kaydedilen hal gösteriliyor');
}

window.addEventListener('dm:onbellek', onbellekUyarisi);

// Paylaş menüsünden gelindi (sw.js dosyaları aldı ve ?gelen ile buraya yönlendirdi): gelen kutusunu aç.
if (new URLSearchParams(location.search).has('gelen')) history.replaceState(null, '', `${location.pathname}#/gelen`);

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch((hata) => console.warn('Hizmet çalışanı kurulamadı', hata));
  // İlk açılışta ve sürüm değişince yüklü dosyalar hizmet çalışanından geçmemiştir: önbelleğe alınmazsa
  // uygulama bilgisayar/internet yokken açılmaz.
  const kabuguSakla = () => navigator.serviceWorker.ready.then((kayit) => kayit.active?.postMessage({
    tur: 'kabuk',
    adresler: [location.href.split(/[?#]/)[0], ...performance.getEntriesByType('resource').map((x) => x.name)],
  })).catch(() => {});
  setTimeout(kabuguSakla, 3000);
  // Uygulama kapatılmadan günlerce açık kalabilir: öne gelince yeni sürüm var mı diye bakılır.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) navigator.serviceWorker.getRegistration().then((kayit) => kayit?.update()).catch(() => {});
  });
  navigator.serviceWorker.addEventListener('controllerchange', kabuguSakla);
}

// Telefonda: çevrimdışı kuyruk ilk görünümden önce yüklenir (bekleyen değişiklikler ekranda olsun).
if (uzakMi()) {
  await kuyrukHazirla();
  esitlemeDurumunuKur();
  if (!eslesmeBekliyor()) {
    esitlemeyiBaslat();
    navigator.storage?.persist?.().catch(() => {}); // telefon yer açarken kayıtlı kopyayı silmesin
    // Bilgisayar açıkken her şeyi telefona al: açılışta, geri gelince ve uygulama öne gelince.
    setTimeout(telefonaIndir, 2500);
    window.addEventListener('dm:esitleme', (olay) => { if (!olay.detail.cevrimdisi) setTimeout(telefonaIndir, 1500); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(telefonaIndir, 1500); });
  }
} else if (typeof EventSource !== 'undefined') {
  // Bilgisayarda: telefondan, başka sekmeden veya asistandan gelen değişiklikleri anında yakala
  let sseZaman = null;
  const olayAkisi = new EventSource('/api/olaylar');
  olayAkisi.addEventListener('degisti', () => {
    clearTimeout(sseZaman);
    sseZaman = setTimeout(() => { yerindeYenile(); }, 180);
  });
  // Sesle/asistanla "şuraya git": uygulama.js'in dm:git dinleyicisi adresi doğrulayıp ekranı açar
  olayAkisi.addEventListener('git', (olay) => {
    try { window.dispatchEvent(new CustomEvent('dm:git', { detail: JSON.parse(olay.data).hash })); } catch { /* bozuk veri */ }
  });
  window.addEventListener('beforeunload', () => olayAkisi.close());
}

if (eslesmeBekliyor()) baglanGoster(sahne);
else rotaDegisti();
