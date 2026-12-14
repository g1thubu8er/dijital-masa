// Soru kartları (Flashcards): notlardaki "soru :: cevap" ve "Soru :: ... / Cevap :: ..." satırlarından
// çalışma destesi çıkarır; 1, 3, 7 ve 21 günlük aralıklı tekrar ile çalıştırır.

import { api } from './api.js';
import { isaretGoster } from './isaretci.js';
import { kartAnahtari, kartlariCikar, kartVadesiGeldiMi } from './kart-mantik.js';
import { bildir, el, hataBildir, ikon, pencereKur } from './ortak.js';

export { kartAnahtari, kartlariCikar, kartVadesiGeldiMi };

/** Soru kartları çalışma penceresi. */
export function kartlariCalis(k) {
  const tumu = kartlariCikar(k.notlar);
  if (!tumu.length) {
    bildir('Notlarda soru kartı yok. "Soru :: Cevap" yazarak kart oluşturabilirsin.');
    return;
  }
  k.kartlar ||= {};
  const vadesiGelen = tumu.filter((c) => kartVadesiGeldiMi(k.kartlar[c.anahtar]));
  let deste = vadesiGelen.length ? [...vadesiGelen] : [...tumu];
  let sira = 0;
  let acik = false;
  let bildiSayisi = 0;

  const sayac = el('span', { class: 'mono soluk' });
  const soruKutu = el('div', { class: 'kart-yuz kart-soru not-gorunum', lang: 'tr' });
  const cevapKutu = el('div', { class: 'kart-yuz kart-cevap not-gorunum', lang: 'tr', hidden: true });
  const eylemAlani = el('div', { class: 'pencere-eylemler kart-eylemler' });
  const kapatDugme = el('button', { class: 'dugme', type: 'button', text: 'Kapat', on: { click: () => pencere.close() } });
  const pencere = pencereKur(
    el('div', { class: 'kart-ust' }, el('h2', { text: 'Soru kartları' }), sayac),
    soruKutu,
    cevapKutu,
    eylemAlani,
  );
  pencere.classList.add('kart-pencere');

  function goster() {
    if (sira >= deste.length) {
      sayac.textContent = `${deste.length}/${deste.length}`;
      soruKutu.replaceChildren(el('p', { class: 'kart-bitti-baslik', text: 'Oturum tamamlandı' }),
        el('p', { class: 'mono soluk', text: `${bildiSayisi} / ${deste.length} kart doğru · aralıklar güncellendi` }));
      cevapKutu.hidden = true;
      const tekrarDugme = el('button', {
        class: 'dugme', type: 'button', text: 'Hepsini yeniden çalış',
        on: { click: () => { deste = [...tumu]; sira = 0; bildiSayisi = 0; goster(); } },
      });
      eylemAlani.replaceChildren(tekrarDugme, kapatDugme);
      kapatDugme.focus();
      return;
    }
    const kart = deste[sira];
    acik = false;
    const kayit = k.kartlar[kart.anahtar];
    const etiket = vadesiGelen.length ? 'vadesi gelen' : 'tümü';
    sayac.textContent = `${sira + 1} / ${deste.length} · ${etiket}${kayit?.tekrar ? ` · adım ${kayit.tekrar}` : ''}`;
    isaretGoster(soruKutu, kart.soru);
    cevapKutu.hidden = true;
    const cevir = el('button', { class: 'dugme dugme-birincil', type: 'button', text: 'Cevabı göster', on: { click: cevapAc } });
    eylemAlani.replaceChildren(kapatDugme, cevir);
    cevir.focus();
  }

  function cevapAc() {
    if (acik || sira >= deste.length) return;
    acik = true;
    const kart = deste[sira];
    isaretGoster(cevapKutu, kart.cevap);
    cevapKutu.hidden = false;
    const bilemedim = el('button', { class: 'dugme', type: 'button', text: 'Bilemedim', on: { click: () => karar(false) } });
    const bildim = el('button', { class: 'dugme dugme-birincil', type: 'button', on: { click: () => karar(true) } }, ikon('tik'), 'Bildim');
    eylemAlani.replaceChildren(kapatDugme, bilemedim, bildim);
    bildim.focus();
  }

  async function karar(bildi) {
    const kart = deste[sira];
    if (!kart) return;
    if (bildi) bildiSayisi += 1;
    try {
      const sonuc = await api.kartTekrar(k.id, kart.anahtar, bildi);
      k.kartlar[kart.anahtar] = { tekrar: sonuc.tekrar, son_tekrar: sonuc.son_tekrar, son_bildi: sonuc.son_bildi };
    } catch (h) {
      hataBildir(h);
    }
    sira += 1;
    goster();
  }

  pencere.addEventListener('keydown', (o) => {
    if (sira >= deste.length) return;
    if (!acik && (o.code === 'Space' || o.key === 'Enter')) {
      o.preventDefault();
      cevapAc();
    } else if (acik && (o.key === '1' || o.key === 'ArrowLeft')) {
      o.preventDefault();
      karar(false);
    } else if (acik && (o.key === '2' || o.key === 'ArrowRight')) {
      o.preventDefault();
      karar(true);
    }
  });

  pencere.showModal();
  goster();
}
