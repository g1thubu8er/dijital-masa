// Asistan arayüzü: ana ekranda kartların üstündeki küre + altyazı + küçük düğmeler ve sağ altta açılan
// (tam ekran olmayan) sohbet paneli. Durum cekirdek.js'de durur; burası yalnız çizer.

import { bildir, el, hataBildir, ikon, ikonDugme } from '../ortak.js';
import { uzakMi } from '../uzak.js';
import { asistan } from './cekirdek.js';
import { markdownCiz } from './md.js';
import { orbOlustur } from './orb.js';
import { sesAyariAc } from './ses-ayari.js';
import { telefonAraclariAc } from './telefon-araclari.js';

const ORNEKLER = [
  'Bu haftanın hatırlatmalarını özetle',
  'Hangi konulara henüz başlamadım?',
  'Yarın 09:00 için bir hatırlatma kur',
];
const DURUM_YAZISI = {
  dinliyor: 'Dinliyorum…',
  dusunuyor: 'Düşünüyor…',
  konusuyor: '',
  onay: 'Onayın gerekiyor',
};
const saatYaz = (iso) => new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** @returns {{sahne: HTMLElement, panel: HTMLElement, yik: () => void, odak: () => void}} */
export function asistanArayuzu({ kucuk = false } = {}) {
  const s = asistan.durum;
  const orb = orbOlustur({ boyut: 200 });
  const kureDugme = el('button', {
    class: 'as-kure', type: 'button', 'aria-label': 'Asistan: dokun ve konuş', title: 'Dokun ve konuş',
    on: { click: () => asistan.dinleDegistir() },
  }, orb.el);
  // konuşma küre altında yazılmaz; yalnız ekran okuyucu için gizli durum metni
  const altyazi = el('p', { class: 'as-durum-oku', 'aria-live': 'polite' });
  const sohbetDugme = ikonDugme('sohbet', 'Sohbet panelini aç', () => asistan.panelDegistir(), { class: 'ikon-dugme as-yan' });
  const durdurDugme = ikonDugme('dur', 'Durdur', () => asistan.durdur(), { class: 'ikon-dugme as-yan as-durdur' });
  // "Masa" deyince uyan: sürekli dinleme (ses tanıma servisine akar); açık/kapalı durumu hatırlanır
  const uyanDugme = ikonDugme('mikrofon', 'Masa diyerek çağır: kapalı', () => asistan.uyanikDegistir(), { class: 'ikon-dugme as-yan as-uyan', 'aria-pressed': 'false' });
  const anaAyarDugme = ikonDugme('ayar', 'Asistan genel ayarları (ses, yankı/müzik iptali, ses kilidi)', () => sesAyariAc(), { class: 'ikon-dugme as-yan' });
  const telefonDugme = uzakMi() ? ikonDugme('telefon', 'Telefon: ara, mesaj yaz, uygulama aç', () => telefonAraclariAc(), { class: 'ikon-dugme as-yan as-telefon' }) : null;
  const sahne = el('section', { class: kucuk ? 'as-sahne as-sahne-kucuk' : 'as-sahne', 'aria-label': 'Asistan' },
    el('div', { class: 'as-satir' }, sohbetDugme, kureDugme, durdurDugme, uyanDugme, anaAyarDugme, telefonDugme), altyazi);

  // ------------------------------------------------------------------ panel
  const secici = el('select', { class: 'girdi as-model', 'aria-label': 'Model' },
    el('option', { value: 'akilli', text: 'Akıllı (Oto)' }),
    el('option', { value: 'guclu', text: 'Güçlü (Sonnet)' }),
    el('option', { value: 'hizli', text: 'Hızlı (Haiku)' }));
  secici.value = s.model;
  secici.addEventListener('change', () => asistan.modelSec(secici.value));
  const sayac = el('span', { class: 'mono soluk as-sayac' });
  const akis = el('div', { class: 'as-akis', role: 'log', 'aria-live': 'polite', 'aria-label': 'Konuşma' });
  const gunlukKutu = el('section', { class: 'as-gunluk', hidden: true, 'aria-label': 'Asistanın değişiklikleri' });
  const alan = el('textarea', { class: 'girdi as-alan', rows: 1, maxlength: 4000, placeholder: window.matchMedia('(max-width: 640px)').matches ? 'Yaz…' : 'Yaz ya da küreye dokunup konuş (Alt+M)', 'aria-label': 'İstek' });
  const gonderDugme = el('button', { class: 'dugme dugme-birincil as-gonder', type: 'submit', text: 'Gönder' });
  const form = el('form', { class: 'as-giris' }, alan, gonderDugme);
  const yeniSohbetDugme = ikonDugme('sil', 'Sohbeti temizle (yeni sohbet)', () => { asistan.sohbetiTemizle(); bildir('Yeni sohbet'); });
  const sesAyariDugme = ikonDugme('ayar', 'Asistan genel ayarları', () => sesAyariAc());
  const gunlukDugme = ikonDugme('liste', 'Asistanın yaptığı değişiklikler', () => gunlugiAc());
  const kapatDugme = ikonDugme('kapat', 'Paneli kapat (Esc)', () => asistan.panelKapat());
  const panel = el('aside', { class: kucuk ? 'as-panel as-panel-yuzen' : 'as-panel', 'aria-label': 'Asistan sohbeti', hidden: true },
    el('header', { class: 'as-panel-ust' },
      el('div', { class: 'as-panel-baslik' }, el('strong', { text: 'Asistan' }), sayac),
      el('div', { class: 'as-panel-sag' }, secici, sesAyariDugme, gunlukDugme, yeniSohbetDugme, kapatDugme)),
    gunlukKutu, akis, form);

  const elemanlar = new WeakMap(); // mesaj -> {surum, el}: değişmeyen kart yeniden kurulmaz (tıklama kaybolmasın)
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
      const sadeceBilgisayar = m.yerel && uzakMi();
      return el('div', { class: 'as-onay', role: 'group', 'aria-label': 'Onay gerekiyor' },
        el('strong', { text: bekliyor ? 'Onayın gerekiyor' : m.karar ? 'Onaylandı' : 'Reddedildi' }),
        el('span', { text: m.ozet }),
        el('span', { class: 'soluk as-neden', text: m.neden }),
        bekliyor && sadeceBilgisayar
          ? el('span', { class: 'as-neden', text: 'Bu onay yalnız bilgisayardan verilir: Dijital Masa’yı bilgisayarda açıp onayla.' }) : null,
        bekliyor ? el('div', { class: 'as-onay-dugmeler' },
          sadeceBilgisayar ? null : el('button', { class: 'dugme dugme-birincil', type: 'button', text: 'Onayla', on: { click: () => asistan.onayVer(m, true) } }),
          el('button', { class: 'dugme', type: 'button', text: 'Reddet', on: { click: () => asistan.onayVer(m, false) } })) : null);
    }
    return el('div');
  }

  function akisiCiz() {
    const sonda = akis.scrollHeight - akis.scrollTop - akis.clientHeight < 80;
    if (!s.mesajlar.length) {
      const bos = akis.querySelector('.as-bos');
      if (!bos) {
        akis.replaceChildren(el('div', { class: 'as-bos' },
          el('strong', { text: 'Uygulamayı konuşarak ya da yazarak yönet' }),
          el('span', { text: 'Not, konu, hatırlatma ve dosya ekleyip düzenleyebilir. Silme ve toplu işlerde önce sana sorar.' }),
          el('div', { class: 'as-ornekler' }, ...[...ORNEKLER, ...(uzakMi() ? ['WhatsApp’ı aç'] : [])].map((o) => el('button', {
            class: 'dugme', type: 'button', text: o, on: { click: () => { alan.value = o; alan.focus(); boyutla(); } },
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

  function boyutla() {
    alan.style.height = 'auto';
    alan.style.height = `${Math.min(alan.scrollHeight, 120)}px`;
  }

  let acikGoruldu = false;
  function ciz() {
    const dinlemeAcik = s.arkaDinleme || s.uyanik;
    orb.durum(s.durum === 'bosta' && dinlemeAcik ? (s.sohbet ? 'sohbet' : 'uyanik') : s.durum);
    const mesgul = s.durum !== 'bosta';
    const sesAcik = asistan.tanimaVar();
    altyazi.textContent = s.altyazi || DURUM_YAZISI[s.durum] || (
      s.arkaDinleme ? 'Sistem servisi arka planda dinliyor' : (sesAcik ? 'Doğrudan konuş' : 'Dokun ve yaz')
    );
    sahne.dataset.durum = s.durum === 'bosta' && dinlemeAcik ? 'sohbet' : s.durum;
    durdurDugme.hidden = !mesgul;
    durdurDugme.title = 'Durdur';
    uyanDugme.hidden = mesgul || !sesAcik || s.arkaDinleme;
    uyanDugme.setAttribute('aria-pressed', String(s.uyanik));
    uyanDugme.title = s.uyanik ? 'Sürekli akıllı dinleme: açık (Masa demeden konuş; kapatmak için dokun)' : 'Sürekli akıllı dinleme: kapalı (açmak için dokun)';
    uyanDugme.setAttribute('aria-label', uyanDugme.title);
    uyanDugme.classList.toggle('as-yan-acik', s.uyanik);
    sesAyariDugme.classList.toggle('as-yan-acik', Boolean(s.sesProfili?.etkin));
    sesAyariDugme.title = s.sesProfili?.etkin
      ? `Ses kilidi aktif (${s.sesProfili.ornek_sayisi} örnek) · Duyarlılık ayarları`
      : 'Ses duyarlılığı ve kişisel ses profili';
    sohbetDugme.setAttribute('aria-expanded', String(s.panelAcik));
    sohbetDugme.classList.toggle('as-yan-acik', s.panelAcik);
    panel.hidden = !s.panelAcik;
    secici.value = s.model;
    yeniSohbetDugme.disabled = Boolean(s.isId) || !s.mesajlar.length;
    sayac.textContent = s.durum === 'dusunuyor' && s.altyazi ? s.altyazi : (s.kalan === null ? '' : `${s.kalan} iş kaldı`);
    alan.disabled = (!s.hazir && !uzakMi()) || /* telefon komutları bilgisayar kapalıyken de çalışır */ s.durum === 'dusunuyor' || s.durum === 'dinliyor';
    gonderDugme.disabled = !s.hazir && !uzakMi();
    gonderDugme.textContent = s.isId ? 'Durdur' : 'Gönder';
    gonderDugme.classList.toggle('dugme-birincil', !s.isId);
    if (s.panelAcik) {
      akisiCiz();
      if (!acikGoruldu) { acikGoruldu = true; akis.scrollTop = akis.scrollHeight; }
    } else {
      acikGoruldu = false;
    }
  }

  async function gunlugiAc() {
    if (!gunlukKutu.hidden) { gunlukKutu.hidden = true; return; }
    gunlukKutu.replaceChildren(el('p', { class: 'soluk as-yukleniyor', text: 'Yükleniyor…' }));
    gunlukKutu.hidden = false;
    try {
      const { kayitlar } = await asistan.gunluk();
      gunlukKutu.replaceChildren(el('h2', { class: 'as-gunluk-baslik', text: 'Asistanın değişiklikleri' }),
        kayitlar.length ? el('ul', { class: 'as-gunluk-liste' }, ...kayitlar.map((k) => el('li', { class: 'as-gunluk-satir' },
          el('span', { class: 'as-gunluk-bilgi' }, el('span', { text: k.ozet }), el('span', { class: 'mono soluk', text: saatYaz(k.zaman) })),
          k.durum === 'geri_alindi' ? el('span', { class: 'mono soluk', text: 'geri alındı' })
            : k.geri_var ? el('button', {
              class: 'as-geri-al', type: 'button', text: 'Geri al',
              on: { click: async () => {
                try { await asistan.geriAl(k.id); bildir('Geri alındı'); gunlukKutu.hidden = true; gunlugiAc(); } catch (h) { hataBildir(h); }
              } },
            }) : el('span', { class: 'mono soluk', text: 'geri alınamaz' }))))
          : el('p', { class: 'soluk', text: 'Henüz değişiklik yok.' }));
    } catch (h) {
      gunlukKutu.hidden = true;
      hataBildir(h);
    }
  }

  // ----------------------------------------------------------------- olaylar
  form.addEventListener('submit', (olay) => {
    olay.preventDefault();
    if (s.isId) { asistan.durdur(); return; }
    const metin = alan.value.trim();
    if (!metin) return;
    alan.value = '';
    boyutla();
    asistan.yaz(metin);
  });
  alan.addEventListener('input', boyutla);
  const dokunmatik = window.matchMedia('(pointer: coarse)').matches;
  alan.addEventListener('keydown', (olay) => {
    if (olay.key === 'Enter' && !olay.shiftKey && !dokunmatik && !olay.isComposing) {
      olay.preventDefault();
      form.requestSubmit();
    }
    if (olay.key === 'Escape') { olay.stopPropagation(); asistan.panelKapat(); }
  });
  const escKapat = (olay) => {
    if (olay.key !== 'Escape' || olay.defaultPrevented || !s.panelAcik) return;
    if (document.querySelector('dialog[open], .isik-kutusu, .acilir-menu, .odak-ekran, .arama')) return;
    olay.preventDefault();
    asistan.panelKapat();
  };
  document.addEventListener('keydown', escKapat, true);

  const birakAbone = asistan.abone(ciz);
  const birakSeviye = asistan.seviyeAbone((v) => orb.seviye(v));
  ciz();
  asistan.durumuYenile(); // kalan iş sayısı + sürmekte olan iş

  return {
    sahne,
    panel,
    /** Canvas DOM'a girdikten sonra çağrılır. */
    baslat: () => {
      orb.baslat();
      akis.scrollTop = akis.scrollHeight; // DOM'a girdikten sonra: sohbet en son mesajda açılsın
    },
    odak: () => kureDugme.focus({ preventScroll: true }),
    yik: () => {
      birakAbone();
      birakSeviye();
      orb.yik();
      document.removeEventListener('keydown', escKapat, true);
    },
  };
}
