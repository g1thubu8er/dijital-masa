// Süren işlerin listesi (ana ekrandaki panel ile bağımsız asistan penceresi ortak kullanır) ve ayarlardaki token takibi.

import { el } from '../ortak.js';
import { asistan } from './cekirdek.js';

const MODEL = { haiku: 'Haiku', sonnet: 'Sonnet' };
const bin = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} milyon` : n >= 1000 ? `${Math.round(n / 1000)} bin` : String(n || 0));
const yuzde = (n) => `%${n < 10 ? Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) : Math.round(n)}`;
const an = (sn) => new Date(sn * 1000).toLocaleString('tr-TR', sn * 1000 - Date.now() < 86_400_000 ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'long', hour: '2-digit', minute: '2-digit' });

/** Ayar penceresindeki sayısal takip: iki pencere, çubuk ve rakamlarla. `ciz(kota)` yerinde günceller. */
export function tokenTakibi() {
  const gozler = [['bes_saat', '5 saatlik sınır'], ['hafta', 'Haftalık sınır']].map(([ad, baslik]) => {
    const oran = el('strong', { class: 'as-token-oran' });
    const dolgu = el('span', { class: 'ses-olcer-dolgu' });
    const olcer = el('div', { class: 'ses-olcer', role: 'meter', 'aria-label': `${baslik}: Atlas'ın payının doluluğu`, 'aria-valuemin': '0', 'aria-valuemax': '100' }, dolgu);
    const rakam = {};
    const satir = (anahtar, yazi) => el('div', {}, el('dt', { text: yazi }), rakam[anahtar] = el('dd'));
    const kutu = el('section', { class: 'as-token', 'aria-label': baslik },
      el('div', { class: 'as-token-bas' }, el('h4', { text: baslik }), oran),
      olcer,
      el('dl', { class: 'as-token-rakam' },
        satir('token', 'Kullandığı token'), satir('sinir', 'Atlas’ın sınırı'), satir('kalan', 'Kalan'),
        satir('pay', 'Atlas’a ayrılan'), satir('hesap', 'Aboneliğin tamamı'), satir('sifir', 'Sıfırlanma')));
    return { ad, oran, dolgu, olcer, rakam, kutu };
  });
  const model = el('p', { class: 'as-satir-not' });
  return {
    el: el('div', { class: 'as-token-kap' }, ...gozler.map((g) => g.kutu), model),
    ciz(kota) {
      for (const g of gozler) {
        const p = kota?.[g.ad];
        if (!p) { g.oran.textContent = '–'; for (const x of Object.values(g.rakam)) x.textContent = '–'; continue; }
        const y = Math.min(100, p.kullanilan);
        g.oran.textContent = yuzde(p.kullanilan);
        g.dolgu.style.width = `${y}%`;
        g.olcer.setAttribute('aria-valuenow', String(Math.round(y)));
        g.olcer.setAttribute('aria-valuetext', `${yuzde(p.kullanilan)} dolu`);
        g.rakam.token.textContent = bin(p.token);
        g.rakam.sinir.textContent = p.sinir_token ? `≈ ${bin(p.sinir_token)}` : '–';
        g.rakam.kalan.textContent = p.sinir_token ? `≈ ${bin(p.kalan_token)}` : '–';
        g.rakam.pay.textContent = `%${p.pay} (${yuzde(p.abonelik)} kullanıldı)`;
        g.rakam.hesap.textContent = p.hesap === null || p.hesap === undefined ? 'henüz bilinmiyor' : `%${p.hesap} dolu`;
        g.rakam.sifir.textContent = p.sifir ? an(p.sifir) : 'ilk kullanımda başlar';
      }
      const m = Object.entries(kota?.modeller || {}).map(([ad, x]) => `${MODEL[ad] || ad} ${bin(x.token)} token, ${x.is} iş`);
      model.textContent = m.length ? `Son 7 gün: ${m.join(' · ')}` : 'Son 7 günde kullanım yok.';
    },
  };
}

function durumYazisi(i) {
  if (i.onay) return 'Onayını bekliyor';
  if (i.sirada) return 'Sırada bekliyor';
  const kim = (i.isciler || []).map((a) => `${a.ajan} (${MODEL[a.model] || a.model})`).join(', ');
  return [kim || 'Atlas düşünüyor', i.son, i.token ? `${bin(i.token)} token` : ''].filter(Boolean).join(' · ');
}

/** @returns {{el: HTMLElement, ciz: () => void}} */
export function isListesi() {
  const s = asistan.durum;
  const baslik = el('span', { class: 'mono soluk as-isler-baslik' });
  const liste = el('ul', { class: 'as-isler-liste' });
  const kutu = el('section', { class: 'as-isler', 'aria-label': 'Süren işler', hidden: true }, baslik, liste);
  const satirlar = new Map(); // id -> {satir, istem, durum}: düğme yeniden kurulmaz (tıklama kaybolmasın)
  return {
    el: kutu,
    ciz() {
      kutu.hidden = !s.isler.length;
      for (const [id, x] of satirlar) if (!s.isler.some((i) => i.id === id)) { x.satir.remove(); satirlar.delete(id); }
      if (!s.isler.length) return;
      const pay = s.kota?.bes_saat;
      baslik.textContent = `${s.isler.length} iş sürüyor${pay ? ` · 5 saatlik payın ${yuzde(pay.kullanilan)} kadarı kullanıldı` : ''}`;
      for (const i of s.isler) {
        let x = satirlar.get(i.id);
        if (!x) {
          const istem = el('span', { class: 'as-is-istem' });
          const durum = el('span', { class: 'soluk as-is-durum' });
          const dur = el('button', { class: 'as-geri-al', type: 'button', text: 'Durdur', on: { click: () => { dur.disabled = true; asistan.isDurdur(i.id); } } });
          x = { istem, durum, dur, satir: el('li', { class: 'as-is' }, el('span', { class: 'as-is-yazi' }, istem, durum), dur) };
          satirlar.set(i.id, x);
          liste.append(x.satir);
        }
        const ad = i.istem || 'İş';
        if (x.istem.textContent !== ad) { x.istem.textContent = ad; x.dur.setAttribute('aria-label', `Durdur: ${ad.slice(0, 60)}`); }
        const d = durumYazisi(i);
        if (x.durum.textContent !== d) x.durum.textContent = d;
      }
    },
  };
}
