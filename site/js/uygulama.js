// Giriş noktası: adres çubuğundaki #/... rotasını görünüme çevirir ve geçişi seçer.
//   #/                 ana ekran
//   #/k/<id>           klasör tezgâhı
//   #/k/<id>/<panel>   tam sayfa panel
//   #/takvim           aylık takvim
// Bütün seviyeler aynı temadadır (tema.js); geçişte perdenin ortasından gri bir bant geçer.

import './iz.js'; // imleç gölgesi ve kart ışığı (yan etkili modül)
import * as gecis from './gecis.js';
import { anaGorunum } from './gorunumler/ana.js';
import { klasorGorunum } from './gorunumler/klasor.js';
import { panelGorunum } from './gorunumler/panel.js';
import { takvimGorunum } from './gorunumler/takvim.js';
import { bildir, el, yaziAlanindaMi } from './ortak.js';
import { PANELLER } from './paneller/index.js';
import { temaSinifi, zeminRengi } from './tema.js';
import { baglanGoster } from './gorunumler/baglan.js';
import { anahtar, uzakMi } from './uzak.js';
import { kuyrukHazirla } from './kuyruk.js';
import { esitlemeyiBaslat } from './esitle.js';
import { esitlemeDurumunuKur } from './esitleme-durumu.js';

const sahne = document.getElementById('sahne');

const ctx = {
  sonKlasor: null,
  sonPanel: null,
  git,
  geri,
};

let aktif = null;
let mesgul = false;
let bekleyen = false;
let derinlik = 0; // uygulama içinde kaç adım ileri gidildi (geri tuşu için)

function rotaCoz(hash) {
  const p = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (p[0] === 'k' && /^[0-9a-f]{8}$/.test(p[1] || '')) {
    const panel = PANELLER[p[2]] ? p[2] : null;
    return { seviye: panel ? 2 : 1, klasor: p[1], panel };
  }
  if (p[0] === 'takvim') return { seviye: 1, klasor: null, panel: null, takvim: true };
  return { seviye: 0, klasor: null, panel: null };
}

function rotaYaz(r) {
  if (r.seviye === 0) return '#/';
  if (r.takvim) return '#/takvim';
  if (r.seviye === 1) return `#/k/${r.klasor}`;
  return `#/k/${r.klasor}/${r.panel}`;
}

function ust(r) {
  if (r.seviye === 2) return { seviye: 1, klasor: r.klasor, panel: null };
  return { seviye: 0, klasor: null, panel: null };
}

function ayni(a, b) {
  return rotaYaz(a) === rotaYaz(b);
}

function git(rota) {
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

function kur(rota) {
  if (rota.seviye === 0) return anaGorunum(ctx);
  if (rota.takvim) return takvimGorunum(ctx);
  if (rota.seviye === 1) return klasorGorunum(rota.klasor, ctx);
  return panelGorunum(rota.klasor, rota.panel, ctx);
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

async function rotaDegisti() {
  if (eslesmeBekliyor()) return;
  if (mesgul) {
    bekleyen = true;
    return;
  }
  const hedef = rotaCoz(location.hash);
  if (aktif && ayni(aktif.rota, hedef)) return;
  mesgul = true;
  const yeniHazir = kur(hedef);
  try {
    if (!aktif) {
      aktif = await gecis.belir({ sahne, yeniHazir });
    } else {
      const eski = aktif;
      const e = eski.rota;
      if (hedef.seviye === e.seviye + 1 && ayni(ust(hedef), e)) {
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
    if (hedef.panel) ctx.sonPanel = hedef.panel;
    if (hedef.seviye === 0) ctx.sonPanel = null;
    document.title = hedef.seviye === 0 ? 'Dijital Masa' : `${aktif.el.getAttribute('aria-label')} · Dijital Masa`;
    aktif.odak?.();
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
  }
}

window.addEventListener('hashchange', rotaDegisti);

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
  aktif?.yik?.();
  aktif = null;
  baglanGoster(sahne);
});

// Telefona kurulabilir uygulama (PWA): çevrimdışıyken son görülen hal önbellekten gelir.
let sonUyari = 0;
function onbellekUyarisi() {
  if (uzakMi()) return; // telefonda alttaki eşitleme hapı söyler
  if (Date.now() - sonUyari < 60000) return;
  sonUyari = Date.now();
  bildir(uzakMi() ? 'Bilgisayara ulaşılamıyor: son kaydedilen hal gösteriliyor' : 'Sunucu kapalı: son kaydedilen hal gösteriliyor');
}

window.addEventListener('dm:onbellek', onbellekUyarisi);

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch((hata) => console.warn('Hizmet çalışanı kurulamadı', hata));
}

// Telefonda: çevrimdışı kuyruk ilk görünümden önce yüklenir (bekleyen değişiklikler ekranda olsun).
if (uzakMi()) {
  await kuyrukHazirla();
  esitlemeDurumunuKur();
  if (!eslesmeBekliyor()) esitlemeyiBaslat();
}

if (eslesmeBekliyor()) baglanGoster(sahne);
else rotaDegisti();
