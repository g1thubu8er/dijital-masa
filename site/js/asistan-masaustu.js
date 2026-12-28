// Bağımsız Masaüstü Asistanı giriş noktası (web/asistan.html).
// Başka uygulamadayken bile arka planda "Masa, …" uyandırmasını dinlemeye devam eder (Siri kipi).
window.__DM_MASAUSTU__ = true;

import { asistan } from './asistan/cekirdek.js';
import { isListesi } from './asistan/isler.js';
import { markdownCiz } from './asistan/md.js';
import { orbOlustur } from './asistan/orb.js';
import { sesAyariAc } from './asistan/ses-ayari.js';
import { bildir, el, hataBildir, ikon, ikonDugme } from './ortak.js';
import { temaAl, temaDegistir, temaSinifi } from './tema.js';

const ORNEKLER = [
  'Cisco Packet Tracer’ı aç',
  'Güncellemeleri kontrol et',
  'Masaüstündeki dosyaları göster',
  'Sınav planımı özetle',
];

const DURUM_YAZISI = {
  dinliyor: 'Dinliyorum…',
  dusunuyor: 'Düşünüyor…',
  konusuyor: 'Konuşuyor…',
  onay: 'Onayın gerekiyor',
};

const saatYaz = (iso) => new Date(iso).toLocaleString('tr-TR', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

const kok = document.getElementById('masaustu-kok');
const s = asistan.durum;

const durumNokta = el('span', { class: 'ma-durum-nokta', 'aria-hidden': 'true' });
const sayac = el('span', { class: 'mono soluk as-sayac' });
const secici = el('select', { class: 'girdi as-model', 'aria-label': 'Model' },
  el('option', { value: 'akilli', text: 'Akıllı' }),
  el('option', { value: 'guclu', text: 'Sonnet' }),
  el('option', { value: 'hizli', text: 'Haiku' }));
secici.value = s.model;
secici.addEventListener('change', () => asistan.modelSec(secici.value));

const sesAyariDugme = ikonDugme('ayar', 'Asistan genel ayarları', () => sesAyariAc());
const gunlukDugme = ikonDugme('liste', 'Yapılan değişiklikler', () => gunlugiAc());
const yeniSohbetDugme = ikonDugme('sil', 'Sohbeti temizle', () => { asistan.sohbetiTemizle(); bildir('Yeni sohbet'); });
const temaDugme = ikonDugme('tema', 'Tema değiştir', async () => { await temaDegistir(temaDugme); });
const masaAcDugme = ikonDugme('disari', 'Dijital Masa çalışma panosunu aç', () => window.open('/', '_blank'));

const orb = orbOlustur({ boyut: 180 });
const kureDugme = el('button', {
  class: 'as-kure', type: 'button', 'aria-label': 'Asistan: dokun ve konuş (Alt+M)', title: 'Dokun ve konuş (Alt+M)',
  on: { click: () => asistan.dinleDegistir() },
}, orb.el);
const uyanDugme = ikonDugme('mikrofon', 'Sürekli akıllı dinleme', () => asistan.uyanikDegistir(), { class: 'ikon-dugme as-yan as-uyan', 'aria-pressed': 'false' });
const durdurDugme = ikonDugme('dur', 'Durdur', () => asistan.durdur(), { class: 'ikon-dugme as-yan as-durdur' });
const altyazi = el('p', { class: 'ma-altyazi mono', 'aria-live': 'polite' });

const gunlukKutu = el('section', { class: 'ma-gunluk', hidden: true, 'aria-label': 'Asistan günlüğü' });
const akis = el('div', { class: 'ma-akis', role: 'log', 'aria-live': 'polite', 'aria-label': 'Konuşma' });
const alan = el('textarea', {
  class: 'girdi as-alan', rows: 1, maxlength: 4000,
  placeholder: 'Bilgisayarda ya da Masada ne yapayım? (Alt+M)', 'aria-label': 'İstek',
});
const gonderDugme = el('button', { class: 'dugme dugme-birincil as-gonder', type: 'submit', text: 'Gönder' });
const isler = isListesi();
const form = el('form', { class: 'ma-giris' }, alan, gonderDugme);

const kabuk = el('div', { class: `ma-kabuk ${temaSinifi()}` },
  el('header', { class: 'ma-ust' },
    el('div', { class: 'ma-marka' }, durumNokta, el('strong', { text: 'Atlas' }), sayac),
    el('div', { class: 'ma-ust-sag' }, secici, sesAyariDugme, gunlukDugme, yeniSohbetDugme, temaDugme, masaAcDugme)),
  el('section', { class: 'ma-kure-alan', 'aria-label': 'Sesli asistan' },
    el('div', { class: 'ma-kure-satir' }, uyanDugme, kureDugme, durdurDugme),
    altyazi),
  gunlukKutu,
  akis,
  isler.el,
  form);

kok.replaceChildren(kabuk);

const elemanlar = new WeakMap();
async function geriAl(m) {
  try {
    await asistan.geriAl(m.gunluk, m);
    bildir('Geri alındı');
  } catch (h) {
    hataBildir(h);
  }
}

function kart(m) {
  if (m.tur === 'k') return el('div', { class: 'as-k', text: m.m });
  if (m.tur === 'a') return el('div', { class: 'as-a' }, markdownCiz(m.m));
  if (m.tur === 'bilgi') return el('div', { class: 'as-bilgi mono soluk', text: m.m });
  if (m.tur === 'hata') return el('div', { class: 'as-hata', role: 'alert', text: m.m });
  if (m.tur === 'arac') {
    const geri = m.gunluk && !m.geriAlindi
      ? el('button', { class: 'as-geri-al', type: 'button', text: 'Geri al', on: { click: () => geriAl(m) } })
      : null;
    return el('div', { class: 'as-arac', 'data-durum': m.durum },
      el('span', { class: 'as-arac-metin', text: `${m.geriAlindi ? 'Geri alındı · ' : ''}${m.ozet}` }), geri);
  }
  if (m.tur === 'onay') {
    const bekliyor = m.karar === null;
    return el('div', { class: 'as-onay', role: 'group', 'aria-label': 'Onay gerekiyor' },
      el('strong', { text: bekliyor ? 'Onayın gerekiyor' : m.karar ? 'Onaylandı' : 'Reddedildi' }),
      el('span', { text: m.ozet }),
      el('span', { class: 'soluk as-neden', text: m.neden }),
      bekliyor ? el('div', { class: 'as-onay-dugmeler' },
        el('button', { class: 'dugme dugme-birincil', type: 'button', text: 'Onayla', on: { click: () => asistan.onayVer(m, true) } }),
        el('button', { class: 'dugme', type: 'button', text: 'Reddet', on: { click: () => asistan.onayVer(m, false) } })) : null);
  }
  return el('div');
}

function akisiCiz() {
  const sonda = akis.scrollHeight - akis.scrollTop - akis.clientHeight < 80;
  if (!s.mesajlar.length) {
    if (!akis.querySelector('.as-bos')) {
      akis.replaceChildren(el('div', { class: 'as-bos' },
        el('strong', { text: 'Masaüstünde bağımsız çalışıyorum' }),
        el('span', { text: 'Cisco Packet Tracer, yerel dosya/resim açma, sistem güncellemeleri, tarayıcı ve Dijital Masa’yı tek yerden yönetebilirsin.' }),
        el('div', { class: 'ma-ornekler' }, ...ORNEKLER.map((o) => el('button', {
          class: 'dugme', type: 'button', text: o,
          on: { click: () => { alan.value = o; alan.focus(); boyutla(); } },
        })))));
    }
    return;
  }
  const yeni = s.mesajlar.map((m) => {
    const onbellek = elemanlar.get(m);
    if (onbellek && onbellek.surum === (m.surum || 0)) return onbellek.el;
    const e = kart(m);
    elemanlar.set(m, { surum: m.surum || 0, el: e });
    return e;
  });
  const mevcut = [...akis.children];
  if (yeni.length !== mevcut.length || yeni.some((e, i) => e !== mevcut[i])) akis.replaceChildren(...yeni);
  if (sonda) akis.scrollTop = akis.scrollHeight;
}

async function gunlugiAc() {
  if (!gunlukKutu.hidden) { gunlukKutu.hidden = true; return; }
  gunlukKutu.hidden = false;
  gunlukKutu.replaceChildren(el('p', { class: 'mono soluk', text: 'Yükleniyor…' }));
  try {
    const { kayitlar } = await asistan.gunluk();
    if (!kayitlar.length) {
      gunlukKutu.replaceChildren(el('p', { class: 'mono soluk', text: 'Henüz kayıt yok.' }));
      return;
    }
    gunlukKutu.replaceChildren(...kayitlar.slice(0, 20).map((k) => el('div', { class: 'as-gunluk-satir' },
      el('div', {},
        el('span', { text: k.ozet }),
        el('span', { class: 'mono soluk', text: saatYaz(k.zaman) })),
      k.geri_alinabilir && k.durum === 'uygulandi'
        ? el('button', {
          class: 'as-geri-al', type: 'button', text: 'Geri al',
          on: { click: async () => { await asistan.geriAl(k.id); bildir('Geri alındı'); gunlukKutu.hidden = true; } },
        })
        : el('span', { class: 'mono soluk', text: k.durum === 'geri_alindi' ? 'geri alındı' : '' }))));
  } catch (h) {
    gunlukKutu.replaceChildren(el('p', { class: 'as-hata', text: h.message }));
  }
}

function boyutla() {
  alan.style.height = 'auto';
  alan.style.height = `${Math.min(alan.scrollHeight, 120)}px`;
}

function ciz() {
  const mesgul = s.durum !== 'bosta';
  const sesAcik = asistan.tanimaVar();
  const dinlemeAcik = s.arkaDinleme || s.uyanik;
  const arkada = s.durum === 'bosta' && s.isler.length > 0; // iş arkada sürüyor, yeni istek alınabilir
  isler.ciz();
  orb.durum(arkada ? 'dusunuyor' : s.durum === 'bosta' && dinlemeAcik ? (s.sohbet ? 'sohbet' : 'uyanik') : s.durum);
  durumNokta.classList.toggle('etkin', s.hazir && (dinlemeAcik || mesgul));
  altyazi.textContent = s.altyazi || DURUM_YAZISI[s.durum] || (
    s.arkaDinleme
      ? 'Sistem servisi arka planda dinliyor · “Atlas, …” de'
      : s.uyanik && sesAcik
        ? (s.siriKipi ? 'Arka planda dinliyor · “Atlas, …” de' : 'Sürekli dinliyor · doğrudan konuş')
        : 'Dokun ya da yaz'
  );
  durdurDugme.hidden = !mesgul && !arkada;
  durdurDugme.title = arkada && s.isler.length > 1 ? 'Bütün işleri durdur' : 'Durdur';
  durdurDugme.setAttribute('aria-label', durdurDugme.title);
  uyanDugme.hidden = mesgul || !sesAcik || s.arkaDinleme;
  uyanDugme.setAttribute('aria-pressed', String(s.uyanik));
  uyanDugme.classList.toggle('as-yan-acik', s.uyanik);
  uyanDugme.title = s.uyanik ? 'Sürekli dinleme açık (kapatmak için dokun)' : 'Sürekli dinleme kapalı (açmak için dokun)';
  sesAyariDugme.classList.toggle('as-yan-acik', Boolean(s.sesProfili?.etkin));
  secici.value = s.model;
  yeniSohbetDugme.disabled = s.isler.length > 0 || !s.mesajlar.length;
  sayac.textContent = s.kalan === null ? '' : `${s.kalan}`;
  sayac.title = s.kalan === null ? '' : `Bugün ${s.kalan} iş kaldı`;
  alan.disabled = !s.hazir || s.durum === 'dusunuyor' || s.durum === 'dinliyor';
  gonderDugme.disabled = !s.hazir;
  akisiCiz();
}

form.addEventListener('submit', (o) => {
  o.preventDefault();
  const metin = alan.value.trim();
  if (!metin) return;
  alan.value = '';
  boyutla();
  asistan.yaz(metin);
});

alan.addEventListener('input', boyutla);
alan.addEventListener('keydown', (o) => {
  if (o.key === 'Enter' && !o.shiftKey) { o.preventDefault(); form.requestSubmit(); }
});

document.addEventListener('keydown', (o) => {
  if (o.altKey && !o.ctrlKey && !o.metaKey && !o.shiftKey && o.key.toLowerCase() === 'm') {
    o.preventDefault();
    asistan.dinleDegistir();
  }
});

// Asistan "şu klasörü/grubu aç" derse tam Dijital Masa sekmesini o adreste aç
window.addEventListener('dm:git', (olay) => {
  const hash = String(olay.detail || '');
  if (!/^#\/(?:takvim|(?:g\/[0-9A-Za-z_-]{1,32}\/?)?(?:k\/[0-9a-f]{8}(?:\/[a-z]{3,10})?)?)?$/.test(hash)) return;
  window.open(`/${hash}`, 'dijital-masa-ana');
});
window.addEventListener('dm:simdi', () => window.open('/#/', 'dijital-masa-ana'));

asistan.abone(ciz);
asistan.seviyeAbone((v) => orb.seviye(v));
orb.baslat();
ciz();
asistan.durumuYenile();
