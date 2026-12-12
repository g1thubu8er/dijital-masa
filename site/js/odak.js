// Odak zamanlayıcı: ekran kararır, ortadaki beyaz kare süre bitene kadar küçülür.
// Süre Date.now() farkından hesaplanır; sekme arka plana düşse de sayaç kaymaz.

import { api } from './api.js';
import { azHareket, el, hataBildir, ikon } from './ortak.js';

const SURELER = [25, 50];
const SURE_ANAHTARI = 'tezgah:odak-sure';

function sesCal() {
  try {
    const ses = new AudioContext();
    [0, 0.28].forEach((gecikme) => {
      const osc = ses.createOscillator();
      const kazanc = ses.createGain();
      osc.frequency.value = 660;
      kazanc.gain.setValueAtTime(0.0001, ses.currentTime + gecikme);
      kazanc.gain.exponentialRampToValueAtTime(0.12, ses.currentTime + gecikme + 0.02);
      kazanc.gain.exponentialRampToValueAtTime(0.0001, ses.currentTime + gecikme + 0.22);
      osc.connect(kazanc).connect(ses.destination);
      osc.start(ses.currentTime + gecikme);
      osc.stop(ses.currentTime + gecikme + 0.25);
    });
    setTimeout(() => ses.close(), 900);
  } catch {
    // ses yoksa sessiz biter
  }
}

const ikiHane = (n) => String(n).padStart(2, '0');
const saatYaz = (ms) => {
  const sn = Math.max(0, Math.ceil(ms / 1000));
  return `${ikiHane(Math.floor(sn / 60))}:${ikiHane(sn % 60)}`;
};

/**
 * Odak ekranını açar.
 * bitince({ sonuc, dakika, konuBitti }) yalnız en az bir dakika çalışıldıysa çağrılır.
 */
export function odakAc({ klasorId, konu, bitince }) {
  if (document.querySelector('.odak-ekran')) return;
  const eskiBaslik = document.title;
  const onceOdak = document.activeElement;
  let sure = Number(localStorage.getItem(SURE_ANAHTARI)) || SURELER[0];
  let bitis = 0;
  let kalanDurakta = 0;  // duraklatıldığında kalan ms
  let toplam = 0;
  let sayacId = 0;
  let kilit = null;
  let kapandi = false;

  const kare = el('div', { class: 'odak-kare', 'aria-hidden': 'true' });
  const saat = el('div', { class: 'odak-saat mono', role: 'timer', 'aria-live': 'off' });
  const konuAdi = el('div', { class: 'odak-konu', text: konu?.ad || 'Serbest çalışma', lang: 'tr' });
  const eylemler = el('div', { class: 'odak-eylemler' });
  const ipucu = el('div', { class: 'odak-ipucu mono soluk' });
  const ekran = el('div', {
    class: 'odak-ekran zemin-siyah', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Odak',
  }, el('div', { class: 'odak-sahne' }, kare), el('div', { class: 'odak-alt' }, konuAdi, saat, eylemler, ipucu));

  function dugme(metin, fn, birincil = false, ikonAdi = null) {
    return el('button', {
      class: `dugme${birincil ? ' dugme-birincil' : ''}`, type: 'button', on: { click: fn },
    }, ikonAdi ? ikon(ikonAdi) : null, metin);
  }

  function kareCiz(oran) {
    kare.style.transform = `scale(${Math.max(0, Math.min(1, oran))})`;
  }

  // ------------------------------------------------------------ durumlar
  function secimGoster() {
    kareCiz(1);
    saat.textContent = saatYaz(sure * 60000);
    eylemler.replaceChildren(
      ...SURELER.map((dk) => dugme(`${dk} dakika`, () => baslat(dk), dk === sure)),
    );
    ipucu.textContent = 'Esc · vazgeç';
    eylemler.querySelector('.dugme-birincil')?.focus();
  }

  async function baslat(dk) {
    sure = dk;
    localStorage.setItem(SURE_ANAHTARI, String(dk));
    toplam = dk * 60000;
    bitis = Date.now() + toplam;
    ekran.classList.add('calisiyor');
    calisirGoster();
    try {
      kilit = await navigator.wakeLock?.request('screen');
    } catch {
      kilit = null;  // ekran kilidi desteklenmiyorsa sorun değil
    }
  }

  function calisirGoster() {
    eylemler.replaceChildren(dugme('Duraklat', duraklat, false, 'duraklat'), dugme('Bitir', erkenBitir));
    ipucu.textContent = 'Boşluk · duraklat   Esc · bitir';
    clearInterval(sayacId);
    sayacId = setInterval(tik, 250);
    tik();
  }

  function tik() {
    const kalan = bitis - Date.now();
    saat.textContent = saatYaz(kalan);
    document.title = `${saatYaz(kalan)} · ${konu?.ad || 'Odak'}`;
    kareCiz(kalan / toplam);
    if (kalan <= 0) tamamlandi();
  }

  function duraklat() {
    if (!bitis) return;
    clearInterval(sayacId);
    kalanDurakta = bitis - Date.now();
    bitis = 0;
    ekran.classList.add('durakta');
    eylemler.replaceChildren(dugme('Sürdür', surdur, true, 'oynat'), dugme('Bitir', erkenBitir));
    eylemler.querySelector('.dugme-birincil').focus();
  }

  function surdur() {
    bitis = Date.now() + kalanDurakta;
    ekran.classList.remove('durakta');
    calisirGoster();
  }

  const gecenDakika = () => {
    const kalan = bitis ? bitis - Date.now() : kalanDurakta;
    return Math.floor((toplam - Math.max(0, kalan)) / 60000);
  };

  async function kaydet(dakika) {
    if (dakika < 1) return null;
    try {
      return await api.odak(klasorId, dakika, konu?.id ?? null);
    } catch (h) {
      hataBildir(h);
      return null;
    }
  }

  async function tamamlandi() {
    clearInterval(sayacId);
    bitis = 0;
    kalanDurakta = 0;
    kareCiz(0);
    saat.textContent = '00:00';
    document.title = eskiBaslik;
    ekran.classList.add('tamam');
    sesCal();
    const sonuc = await kaydet(sure);
    const bugun = sonuc?.bugun_dk ? `Bugün bu klasörde ${sonuc.bugun_dk} dakika.` : '';
    ipucu.textContent = bugun;
    const sonra = (konuBitti) => { kapat(); bitince?.({ sonuc, dakika: sure, konuBitti }); };
    eylemler.replaceChildren(
      ...(konu ? [dugme('Konu bitti', () => sonra(true), true, 'tik')] : []),
      dugme(konu ? 'Daha var' : 'Kapat', () => sonra(false), !konu),
    );
    eylemler.querySelector('.dugme-birincil').focus();
  }

  async function erkenBitir() {
    const dakika = gecenDakika();
    clearInterval(sayacId);
    const sonuc = await kaydet(dakika);
    kapat();
    if (dakika >= 1) bitince?.({ sonuc, dakika, konuBitti: false });
  }

  function kapat() {
    if (kapandi) return;
    kapandi = true;
    clearInterval(sayacId);
    kilit?.release().catch(() => {});
    document.title = eskiBaslik;
    document.removeEventListener('keydown', tus, true);
    const son = () => { ekran.remove(); onceOdak?.focus?.({ preventScroll: true }); };
    if (azHareket()) son();
    else ekran.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.then(son);
  }

  function tus(olay) {
    if (olay.key === 'Escape') {
      olay.preventDefault();
      olay.stopPropagation();
      if (ekran.classList.contains('tamam')) eylemler.querySelector('.dugme:last-child')?.click();
      else if (toplam) erkenBitir();
      else kapat();
    } else if (olay.key === ' ' && toplam && !ekran.classList.contains('tamam') && olay.target.tagName !== 'BUTTON') {
      olay.preventDefault();
      if (bitis) duraklat();
      else surdur();
    }
  }

  document.addEventListener('keydown', tus, true);
  document.body.append(ekran);
  if (!azHareket()) {
    ekran.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' });
    kare.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1)' }], { duration: 620, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }
  secimGoster();
}
