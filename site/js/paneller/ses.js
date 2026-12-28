// Ses kayıtları: tek düğmeyle kayıt, canlı dalga, kayıtlar listede birikir.
// Panelden çıkarken kayıt sürüyorsa kendiliğinden durdurulup kaydedilir.

import { api } from '../api.js';
import { bildir, el, govde as adGovde, hataBildir, ikon, onayla, sureYaz, tarihYaz } from '../ortak.js';
import { KABUL, birakmaAlani, dosyaSec, dosyalariYukle } from '../yukleyici.js';

const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function kayitAdi(t = new Date()) {
  const iki = (n) => String(n).padStart(2, '0');
  return `Kayıt ${t.getDate()} ${AYLAR[t.getMonth()]} ${t.getFullYear()} ${iki(t.getHours())}.${iki(t.getMinutes())}`;
}

function toplamSure(ogeler) {
  return ogeler.reduce((t, o) => t + (o.meta?.sure || 0), 0);
}

/** Adın özetinden türetilen sabit, süs amaçlı dalga çubukları. */
function dalgaIzi(ad, adet = 28) {
  let tohum = [...ad].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return Array.from({ length: adet }, () => {
    tohum = (tohum * 1103515245 + 12345) >>> 0;
    return 0.18 + ((tohum >>> 16) % 1000) / 1250;
  });
}

function seciliTur() {
  for (const tur of ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm', 'audio/mp4']) {
    if (window.MediaRecorder?.isTypeSupported(tur)) return tur;
  }
  return '';
}

function uzantiSec(mime) {
  const m = (mime || '').toLowerCase();
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'm4a';
  return 'webm';
}

export default {
  ad: 'ses',
  baslik: 'Ses Kayıtları',
  kat: 'ses',

  sayac(k) {
    return k.ogeler.ses.length ? String(k.ogeler.ses.length) : '';
  },

  onizleme(k) {
    const liste = k.ogeler.ses;
    if (!liste.length) return el('span', { class: 'kart-bos', text: 'Ses kaydı al; kayıtlar burada birikir.' });
    const son = liste[0];
    return el('span', { class: 'ses-onizleme' },
      el('span', { class: 'dalga-izi', 'aria-hidden': 'true' },
        ...dalgaIzi(son.ad).map((y) => el('i', { style: { '--y': String(y) } }))),
      el('span', { class: 'satir-ad', text: adGovde(son.ad) }),
      el('span', { class: 'mono soluk', text: `${liste.length} kayıt · ${sureYaz(toplamSure(liste))}` }));
  },

  kur(govde, k, ctx) {
    const oynatici = new Audio();
    oynatici.preload = 'metadata';
    let calan = null;
    let yikildi = false;

    // ------------------------------------------------------------- kayıt
    let kaydedici = null;
    let akis = null;
    let parcalar = [];
    let baslangic = 0;
    let saat = null;
    let ses = null;
    let analiz = null;
    let kare = null;

    const kayitDugme = el('button', { class: 'kayit-dugme', type: 'button', 'aria-label': 'Kaydı başlat', on: { click: () => (kaydedici ? durdur() : baslat()) } }, ikon('kayit'));
    const sureYazi = el('span', { class: 'kayit-sure', text: '0:00' });
    const ipucu = el('span', { class: 'mono soluk', text: 'Kayda başlamak için bas' });
    const tuval = el('canvas', { class: 'dalga', 'aria-hidden': 'true' });
    const kaydediciEl = el('section', { class: 'kaydedici', 'aria-label': 'Kaydedici' },
      kayitDugme, el('div', { class: 'kayit-bilgi' }, sureYazi, ipucu), tuval);

    function dalgaCiz() {
      const g = tuval.getContext('2d');
      const oran = devicePixelRatio || 1;
      const { width, height } = tuval.getBoundingClientRect();
      if (tuval.width !== Math.round(width * oran)) {
        tuval.width = Math.round(width * oran);
        tuval.height = Math.round(height * oran);
      }
      g.clearRect(0, 0, tuval.width, tuval.height);
      g.lineWidth = 1.5 * oran;
      g.strokeStyle = getComputedStyle(tuval).color || '#fff';
      g.beginPath();
      if (analiz) {
        const veri = new Uint8Array(analiz.fftSize);
        analiz.getByteTimeDomainData(veri);
        for (let i = 0; i < veri.length; i += 1) {
          const x = (i / (veri.length - 1)) * tuval.width;
          const y = (veri[i] / 255) * tuval.height;
          if (i) g.lineTo(x, y); else g.moveTo(x, y);
        }
      } else {
        g.moveTo(0, tuval.height / 2);
        g.lineTo(tuval.width, tuval.height / 2);
      }
      g.stroke();
      if (kaydedici) kare = requestAnimationFrame(dalgaCiz);
    }

    async function baslat() {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        bildir('Bu pencere ses kaydını desteklemiyor');
        return;
      }
      try {
        akis = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      } catch (h) {
        bildir(h.name === 'NotAllowedError' ? 'Mikrofon izni verilmedi' : 'Mikrofon açılamadı');
        return;
      }
      oynatici.pause();
      const tur = seciliTur();
      kaydedici = new MediaRecorder(akis, tur ? { mimeType: tur } : undefined);
      parcalar = [];
      kaydedici.ondataavailable = (o) => o.data.size && parcalar.push(o.data);
      kaydedici.start(1000);
      baslangic = performance.now();
      ses = new AudioContext();
      analiz = ses.createAnalyser();
      analiz.fftSize = 1024;
      ses.createMediaStreamSource(akis).connect(analiz);
      kaydediciEl.classList.add('kaydediyor');
      kayitDugme.replaceChildren(ikon('dur'));
      kayitDugme.setAttribute('aria-label', 'Kaydı durdur ve sakla');
      ipucu.textContent = 'Kaydediliyor · durdurunca saklanır';
      saat = setInterval(() => { sureYazi.textContent = sureYaz((performance.now() - baslangic) / 1000); }, 250);
      dalgaCiz();
    }

    function durdur() {
      if (!kaydedici) return Promise.resolve();
      const yerel = kaydedici;
      const sure = (performance.now() - baslangic) / 1000;
      kaydedici = null;
      clearInterval(saat);
      cancelAnimationFrame(kare);
      return new Promise((coz) => {
        yerel.onstop = async () => {
          akis?.getTracks().forEach((t) => t.stop());
          ses?.close();
          analiz = null;
          akis = null;
          kaydediciEl.classList.remove('kaydediyor');
          kayitDugme.replaceChildren(ikon('kayit'));
          kayitDugme.setAttribute('aria-label', 'Kaydı başlat');
          sureYazi.textContent = '0:00';
          ipucu.textContent = 'Kayda başlamak için bas';
          dalgaCiz();
          const blob = new Blob(parcalar, { type: yerel.mimeType || 'audio/webm' });
          const uzanti = uzantiSec(yerel.mimeType);
          try {
            await api.yukle(k.id, 'ses', blob, { ad: `${kayitAdi()}.${uzanti}`, sure: Math.round(sure * 100) / 100 });
            if (!yikildi) {
              await ctx.yenile();
              ciz();
            }
            bildir(`Kayıt saklandı · ${sureYaz(sure)}`);
          } catch (h) {
            hataBildir(h);
          }
          coz();
        };
        yerel.stop();
      });
    }

    // ------------------------------------------------------------ liste
    const liste = el('ul', { class: 'ses-listesi', 'aria-label': 'Kayıtlar' });
    const bos = el('div', { class: 'bos' }, el('strong', { text: 'Henüz kayıt yok' }), el('span', { text: 'Ders anlatımını, bir fikri ya da hatırlatmayı sesli kaydet.' }));

    function sureOf(oge) {
      return Number.isFinite(oynatici.duration) && calan === oge.ad ? oynatici.duration : oge.meta?.sure || 0;
    }

    function satirKur(oge) {
      const oynat = el('button', {
        class: 'oynat', type: 'button', 'aria-label': `${oge.ad} oynat`,
        on: { click: () => cal(oge) },
      }, ikon(calan === oge.ad && !oynatici.paused ? 'duraklat' : 'oynat'));
      const cubuk = el('button', {
        class: 'cubuk ses-cubuk', type: 'button', 'aria-label': `${oge.ad} içinde atla`,
        on: {
          click: (olay) => {
            const r = olay.currentTarget.getBoundingClientRect();
            const oran = Math.min(1, Math.max(0, (olay.clientX - r.left) / r.width));
            if (calan !== oge.ad) cal(oge, oran);
            else oynatici.currentTime = oran * sureOf(oge);
          },
        },
      }, el('i'));
      const ad = el('span', { class: 'satir-ad', text: adGovde(oge.ad), title: 'Yeniden adlandırmak için çift tıkla' });
      ad.addEventListener('dblclick', () => adlandir(oge, ad));
      return el('li', { class: 'ses-satir', dataset: { ad: oge.ad } },
        oynat,
        el('span', { class: 'ses-baslik' }, ad, el('span', { class: 'mono soluk', text: tarihYaz(oge.degisme) })),
        cubuk,
        el('span', { class: 'mono ses-sure', text: sureYaz(oge.meta?.sure) }),
        el('span', { class: 'satir-eylem' },
          el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': 'Yeniden adlandır', title: 'Yeniden adlandır', on: { click: () => adlandir(oge, ad) } }, ikon('kalem')),
          el('button', { class: 'ikon-dugme', type: 'button', 'aria-label': 'Kaydı sil', title: 'Sil', on: { click: () => sil(oge) } }, ikon('sil'))));
    }

    function ciz() {
      bos.hidden = k.ogeler.ses.length > 0;
      liste.replaceChildren(...k.ogeler.ses.map(satirKur));
      ilerlet();
    }

    function satir(ad) {
      return liste.querySelector(`[data-ad="${CSS.escape(ad)}"]`);
    }

    function cal(oge, oran = null) {
      if (calan === oge.ad && oran === null) {
        if (oynatici.paused) oynatici.play(); else oynatici.pause();
        return;
      }
      calan = oge.ad;
      oynatici.src = api.ogeUrl(k.id, 'ses', oge.ad);
      if (oran !== null) oynatici.addEventListener('loadedmetadata', () => { oynatici.currentTime = oran * sureOf(oge); }, { once: true });
      oynatici.play().catch(hataBildir);
    }

    function ilerlet() {
      liste.querySelectorAll('.ses-satir').forEach((s) => {
        const etkin = s.dataset.ad === calan;
        s.classList.toggle('caliyor', etkin && !oynatici.paused);
        const dugme = s.querySelector('.oynat');
        const ikonAdi = etkin && !oynatici.paused ? 'duraklat' : 'oynat';
        if (dugme.dataset.ikon !== ikonAdi) {
          dugme.dataset.ikon = ikonAdi;
          dugme.replaceChildren(ikon(ikonAdi));
        }
        if (!etkin) s.querySelector('.ses-cubuk').style.setProperty('--oran', '0');
      });
      const s = calan && satir(calan);
      if (s) {
        const oge = k.ogeler.ses.find((o) => o.ad === calan);
        const toplam = oge ? sureOf(oge) : 0;
        s.querySelector('.ses-cubuk').style.setProperty('--oran', toplam ? String(Math.min(1, oynatici.currentTime / toplam)) : '0');
      }
    }
    for (const olay of ['play', 'pause', 'timeupdate', 'ended']) oynatici.addEventListener(olay, ilerlet);

    function adlandir(oge, adEl) {
      const alan = el('input', { class: 'girdi', value: adGovde(oge.ad), maxlength: 160, 'aria-label': 'Kayıt adı' });
      adEl.replaceWith(alan);
      alan.focus();
      alan.select();
      let bitti = false;
      const tamamla = async (kaydet) => {
        if (bitti) return;
        bitti = true;
        const yeni = alan.value.trim();
        if (kaydet && yeni && yeni !== adGovde(oge.ad)) {
          try {
            const sonuc = await api.ogeAdlandir(k.id, 'ses', oge.ad, yeni);
            if (calan === oge.ad) calan = sonuc.ad;
            await ctx.yenile();
          } catch (h) {
            hataBildir(h);
          }
        }
        ciz();
      };
      alan.addEventListener('keydown', (o) => {
        if (o.key === 'Enter') tamamla(true);
        if (o.key === 'Escape') { o.stopPropagation(); tamamla(false); }
      });
      alan.addEventListener('blur', () => tamamla(true));
    }

    async function sil(oge) {
      const evet = await onayla({ baslik: 'Kayıt silinsin mi?', metin: `${adGovde(oge.ad)} depodaki .cop dizinine taşınır.`, evet: 'Sil' });
      if (!evet) return;
      try {
        if (calan === oge.ad) { oynatici.pause(); oynatici.removeAttribute('src'); calan = null; }
        await api.ogeSil(k.id, 'ses', oge.ad);
        await ctx.yenile();
        ciz();
      } catch (h) {
        hataBildir(h);
      }
    }

    async function yukle(dosyalar) {
      const sonuc = await dosyalariYukle(k.id, dosyalar, 'ses');
      if (!sonuc.length) return;
      await ctx.yenile();
      ciz();
    }

    ctx.ustSag.append(el('button', { class: 'dugme', type: 'button', on: { click: () => dosyaSec(KABUL.ses, yukle) } }, ikon('yukle'), el('span', { class: 'yalniz-genis', text: 'Ses dosyası ekle' }), el('span', { class: 'yalniz-dar', text: 'Ekle' })));
    govde.append(kaydediciEl, bos, liste);
    const kaldir = birakmaAlani(govde, yukle);
    ciz();
    requestAnimationFrame(dalgaCiz);
    if (ctx.hemenKayit) baslat(); // hızlı yakalama: panel açılır açılmaz kayıt

    return {
      odak: () => kayitDugme.focus({ preventScroll: true }),
      yenile: () => {
        if (liste.querySelector('input')) return;
        ciz();
      },
      yik: () => {
        yikildi = true;
        kaldir();
        oynatici.pause();
        oynatici.removeAttribute('src');
        if (kaydedici) durdur();
      },
    };
  },
};
