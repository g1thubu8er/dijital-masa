// Klasör dışa aktarma: tüm konu listesi, açık hatırlatmalar ve notları temiz Markdown (.md)
// ya da yazdırılabilir / PDF kaydedilebilir siyah-beyaz belgeye dönüştürür.

const TUR_ADI = { ders: 'Ders', proje: 'Proje', kisisel: 'Kişisel' };

function konuDurum(k) {
  if (k.durum) return k.durum;
  return k.bitti ? 'bitti' : 'yok';
}

function htmlKacir(metin) {
  return String(metin || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/** Klasör verisinden (api.detay) temiz, okunabilir Markdown metni üretir (DOM bağımsız, saf). */
export function klasorMarkdown(k) {
  const satirlar = [`# ${k.ad || 'Klasör'}`];
  const konular = k.konular || [];
  const biten = konular.filter((x) => konuDurum(x) === 'bitti').length;
  const meta = [
    TUR_ADI[k.tur] || k.tur,
    k.sinav && `Sınav: ${k.sinav}`,
    konular.length && `İlerleme: ${biten}/${konular.length} (%${Math.round((biten / konular.length) * 100)})`,
  ].filter(Boolean);
  if (meta.length) satirlar.push('', `> ${meta.join(' · ')}`);

  if (konular.length) {
    satirlar.push('', '## Konular', '');
    for (const x of konular) {
      const d = konuDurum(x);
      const isaret = d === 'bitti' ? 'x' : d === 'yarim' ? '-' : ' ';
      const ek = x.odak_dk ? ` _(${x.odak_dk} dk)_` : '';
      satirlar.push(`- [${isaret}] ${x.ad}${ek}`);
    }
  }

  const acikHat = (k.hatirlatmalar || []).filter((h) => !h.bitti);
  if (acikHat.length) {
    satirlar.push('', '## Hatırlatmalar', '');
    for (const h of acikHat) {
      satirlar.push(`- **${String(h.zaman || '').replace('T', ' ')}** — ${h.metin}`);
    }
  }

  const notlar = [...(k.notlar || []).filter((n) => n.sabit), ...(k.notlar || []).filter((n) => !n.sabit)]
    .filter((n) => String(n.metin || '').trim() || n.cizim);
  if (notlar.length) {
    satirlar.push('', '## Notlar');
    for (const n of notlar) {
      satirlar.push('', String(n.metin || '').trim(), ...(n.cizim ? ['', '_(Kalem yazısı: Dijital Masa’da)_'] : []), '', '---');
    }
    satirlar.pop(); // son ayırıcıyı kaldır
  }

  return `${satirlar.join('\n').trim()}\n`;
}

/** Klasörü temiz Markdown dosyası (.md) olarak indirir. */
export function markdownIndir(k) {
  const dosyaAdi = `${String(k.ad || 'klasor').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'klasor'}.md`;
  const blob = new Blob([klasorMarkdown(k)], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = dosyaAdi;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Klasörü yazdırılabilir / "PDF olarak kaydet" uyumlu siyah-beyaz belge olarak yazdırır (açılır pencere engeline takılmaz). */
export async function klasorYazdir(k) {
  const konular = k.konular || [];
  const notlar = [...(k.notlar || []).filter((n) => n.sabit), ...(k.notlar || []).filter((n) => !n.sabit)]
    .filter((n) => String(n.metin || '').trim() || n.cizim);
  const { cizimResmi } = await import('./cizim/onizleme.js'); // tarayıcı ister: Markdown üretimi saf kalsın
  const resimler = new Map(await Promise.all(notlar.filter((n) => n.cizim).map(
    async (n) => [n.id, await cizimResmi(k.id, n).catch(() => null)],
  )));
  const konuHtml = konular.length
    ? `<h2>Konular</h2><ul>${konular.map((x) => {
      const d = konuDurum(x);
      const simge = d === 'bitti' ? '☑' : d === 'yarim' ? '◐' : '☐';
      return `<li>${simge} ${htmlKacir(x.ad)}${x.odak_dk ? ` <small>(${x.odak_dk} dk)</small>` : ''}</li>`;
    }).join('')}</ul>`
    : '';
  const notHtml = notlar.length
    ? `<h2>Notlar</h2>${notlar.map((n) => `<article class="not"><pre>${htmlKacir(String(n.metin || '').trim())}</pre>${resimler.get(n.id) ? `<img src="${resimler.get(n.id)}" alt="Kalem yazısı">` : ''}</article>`).join('')}`
    : '';
  const belge = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${htmlKacir(k.ad)} · Dijital Masa</title><style>
    body{font:14px/1.6 system-ui,-apple-system,sans-serif;color:#111;max-width:760px;margin:24px auto;padding:0 16px}
    h1{font-size:24px;margin:0 0 6px;border-bottom:2px solid #111;padding-bottom:6px}
    .meta{font:12px ui-monospace,monospace;color:#555;margin:0 0 18px}
    h2{font-size:16px;margin:22px 0 8px;text-transform:uppercase;letter-spacing:.04em}
    ul{list-style:none;padding:0;margin:0} li{padding:3px 0;border-bottom:1px solid #eee}
    .not{border:1px solid #ddd;padding:12px 14px;margin:10px 0;break-inside:avoid}
    .not img{display:block;width:100%;margin-top:8px}
    pre{margin:0;white-space:pre-wrap;font:inherit}
  </style></head><body>
    <h1>${htmlKacir(k.ad)}</h1>
    <p class="meta">${htmlKacir([TUR_ADI[k.tur] || k.tur, k.sinav && `Sınav: ${k.sinav}`, new Date().toLocaleDateString('tr-TR')].filter(Boolean).join(' · '))}</p>
    ${konuHtml}${notHtml}
  </body></html>`;

  const cerceve = document.createElement('iframe');
  cerceve.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.append(cerceve);
  cerceve.srcdoc = belge;
  cerceve.onload = () => {
    try {
      cerceve.contentWindow?.focus();
      cerceve.contentWindow?.print();
    } finally {
      setTimeout(() => cerceve.remove(), 2000);
    }
  };
}
