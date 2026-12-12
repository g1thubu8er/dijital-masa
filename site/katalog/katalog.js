// Katalog: kartları çizer, filtreler; karta tıklanınca uygulamadaki gibi gri gradyanla
// yakınlaşarak ayrıntıyı açar. Klasik betik (dosya olarak açıldığında da çalışır).
/* global KATEGORILER, OZELLIKLER, KURULU */

(function katalog() {
  const EGRI = 'cubic-bezier(.65,0,.35,1)';
  const CIKIS = 'cubic-bezier(.22,1,.36,1)';
  const SURE = 820;
  const azHareket = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const katAdi = Object.fromEntries(KATEGORILER);

  function el(etiket, ozellik = {}, ...cocuklar) {
    const d = document.createElement(etiket);
    for (const [k, v] of Object.entries(ozellik)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') d.className = v;
      else if (k === 'text') d.textContent = v;
      else if (k === 'on') Object.entries(v).forEach(([o, f]) => d.addEventListener(o, f));
      else d.setAttribute(k, v === true ? '' : v);
    }
    cocuklar.flat().forEach((c) => c !== null && c !== undefined && d.append(c instanceof Node ? c : String(c)));
    return d;
  }

  function svg(yol) {
    const kap = document.createElement('span');
    kap.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">${yol}</svg>`;
    return kap.firstElementChild;
  }

  function kareler(n) {
    return el('span', { class: 'k-kareler', 'aria-hidden': 'true' },
      [1, 2, 3].map((i) => el('i', { class: i <= n ? 'dolu' : '' })));
  }

  const OLCU = ['', 'düşük', 'orta', 'yüksek'];
  function olcer(o) {
    return el('span', { class: 'k-olcer' },
      el('span', { 'aria-label': `Emek ${OLCU[o.emek]}` }, 'Emek', kareler(o.emek)),
      el('span', { 'aria-label': `Dikkat yükü ${OLCU[o.dikkat]}` }, 'Dikkat', kareler(o.dikkat)));
  }

  function kart(o) {
    return el('button', {
      class: 'k-kart', type: 'button', 'data-no': o.no,
      on: { click: (olay) => ac(o, olay.currentTarget) },
    },
    el('span', { class: 'k-kart-ust' },
      el('span', { text: String(o.no).padStart(2, '0') }),
      el('span', { text: o.kurulu ? 'Kuruldu' : katAdi[o.kat] })),
    el('span', { class: 'k-kart-ad', text: o.ad, lang: 'tr' }),
    el('span', { class: 'k-kart-ozet', text: o.ozet }),
    olcer(o));
  }

  // ------------------------------------------------------------- çizim
  const onerilen = document.getElementById('onerilen');
  const tumu = document.getElementById('tumu');
  const filtre = document.getElementById('filtre');
  let secili = 'hepsi';

  onerilen.append(...OZELLIKLER.filter((o) => o.onerilen).map(kart));
  document.getElementById('siradaki').append(...OZELLIKLER.filter((o) => o.siradaki).map(kart));

  function tumunuCiz() {
    const liste = OZELLIKLER.filter((o) => secili === 'hepsi' || o.kat === secili);
    tumu.replaceChildren(...liste.map(kart));
    if (!azHareket()) {
      [...tumu.children].forEach((k, i) => k.animate(
        [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
        { duration: 360, delay: Math.min(i, 12) * 22, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' },
      ));
    }
  }

  [['hepsi', 'Tümü'], ...KATEGORILER].forEach(([deger, ad]) => {
    filtre.append(el('button', {
      type: 'button', role: 'radio', 'aria-checked': String(deger === secili), text: ad,
      on: {
        click: (olay) => {
          secili = deger;
          filtre.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', 'false'));
          olay.currentTarget.setAttribute('aria-checked', 'true');
          tumunuCiz();
        },
      },
    }));
  });
  tumunuCiz();

  document.getElementById('kurulu').append(...KURULU.map(([ad, aciklama]) => el('div', {},
    el('dt', { text: ad }), el('dd', { text: aciklama }))));

  // ----------------------------------------------------------- ayrıntı
  let acik = null;

  // Perde kartın yuvarlak köşeleriyle doğar, ekranı kaplarken köşeleri düzleşir.
  function kirp(r, yaricap = 0) {
    return `inset(${r.top}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${r.left}px round ${yaricap}px)`;
  }

  const TAM = 'inset(0px 0px 0px 0px round 0px)';
  const koseYaricapi = (el) => parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;

  function perde(r, dis, ic) {
    const p = el('div', { class: 'k-perde' });
    p.style.setProperty('--x', `${r.left + r.width / 2}px`);
    p.style.setProperty('--y', `${r.top + r.height / 2}px`);
    p.style.setProperty('--dis', dis);
    p.style.setProperty('--ic', ic);
    document.body.append(p);
    return p;
  }

  function ayrintiKur(o, ters) {
    const liste = OZELLIKLER;
    const i = liste.indexOf(o);
    const komsu = (adim) => liste[(i + adim + liste.length) % liste.length];
    return el('section', {
      class: `k-ayrinti ${ters ? 'zemin-siyah' : 'zemin-beyaz'}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': o.ad,
    },
    el('div', { class: 'k-ayrinti-ust' },
      el('button', { class: 'k-geri', type: 'button', 'aria-label': 'Kataloğa dön', title: 'Geri (Esc)', on: { click: kapat } },
        svg('<path d="M20 12H4M10 6l-6 6 6 6"/>')),
      el('span', { class: 'k-mono k-soluk', text: `${String(o.no).padStart(2, '0')} · ${katAdi[o.kat]}${o.kurulu ? ' · kuruldu' : o.onerilen ? ' · önerilen' : o.siradaki ? ' · sıradaki' : ''}` }),
      el('span', { class: 'k-ayrinti-gezin' },
        el('button', { class: 'k-geri', type: 'button', 'aria-label': 'Önceki özellik', on: { click: () => degistir(komsu(-1)) } }, svg('<path d="M15 5l-7 7 7 7"/>')),
        el('button', { class: 'k-geri', type: 'button', 'aria-label': 'Sonraki özellik', on: { click: () => degistir(komsu(1)) } }, svg('<path d="M9 5l7 7-7 7"/>')))),
    el('div', { class: 'k-ayrinti-govde' },
      el('div', {},
        el('h2', { text: o.ad, lang: 'tr' }),
        el('p', { class: 'k-ayrinti-ozet', text: o.ozet }),
        olcer(o)),
      el('div', { class: 'k-bloklar' },
        el('div', { class: 'k-blok' }, el('span', { class: 'k-mono k-soluk', text: 'Neden bu amaca hizmet eder' }), el('p', { text: o.neden })),
        el('div', { class: 'k-blok' }, el('span', { class: 'k-mono k-soluk', text: 'Dijital Masa’da nasıl görünür' }), el('p', { text: o.nasil })))));
  }

  async function ac(o, kaynak) {
    if (acik) return;
    const ters = kaynak.closest('.k-onerilen') !== null; // beyaz kart -> siyah ayrıntı
    const dis = ters ? '#fff' : '#000';
    const ic = ters ? '#000' : '#fff';
    const r = kaynak.getBoundingClientRect();
    const ayrinti = ayrintiKur(o, ters);
    acik = { o, kaynak, ayrinti, dis, ic };
    document.body.classList.add('kilitli');
    if (azHareket()) {
      document.body.append(ayrinti);
    } else {
      const p = perde(r, dis, ic);
      await p.animate([{ clipPath: kirp(r, koseYaricapi(kaynak)), '--c': '0%' }, { clipPath: TAM, '--c': '150%' }],
        { duration: SURE, easing: EGRI, fill: 'forwards' }).finished;
      document.body.append(ayrinti);
      ayrinti.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: CIKIS });
      await p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 480, easing: CIKIS, fill: 'forwards' }).finished;
      p.remove();
    }
    ayrinti.querySelector('.k-geri').focus();
  }

  function degistir(o) {
    if (!acik) return;
    const yeni = ayrintiKur(o, acik.ayrinti.classList.contains('zemin-siyah'));
    acik.ayrinti.replaceWith(yeni);
    acik.ayrinti = yeni;
    acik.o = o;
    acik.kaynak = document.querySelector(`#tumu .k-kart[data-no="${o.no}"]`) || acik.kaynak;
    yeni.querySelector('.k-geri').focus();
  }

  async function kapat() {
    if (!acik) return;
    const { ayrinti, kaynak, dis, ic } = acik;
    acik = null;
    if (azHareket() || !kaynak.isConnected) {
      ayrinti.remove();
      document.body.classList.remove('kilitli');
      return;
    }
    kaynak.scrollIntoView({ block: 'nearest' });
    const r = kaynak.getBoundingClientRect();
    const p = perde(r, dis, ic);
    p.style.setProperty('--c', '150%');
    await Promise.all([
      p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished,
      ayrinti.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.97)' }], { duration: 300, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished,
    ]);
    ayrinti.remove();
    document.body.classList.remove('kilitli');
    await p.animate([{ clipPath: TAM, '--c': '150%' }, { clipPath: kirp(r, koseYaricapi(kaynak)), '--c': '0%' }],
      { duration: SURE, easing: EGRI, fill: 'forwards' }).finished;
    p.remove();
    kaynak.focus({ preventScroll: true });
  }

  document.addEventListener('keydown', (olay) => {
    if (!acik) return;
    if (olay.key === 'Escape') {
      kapat(); // acik burada boşalır; aşağıdaki ok tuşu kolları okumamalı
      return;
    }
    const i = OZELLIKLER.indexOf(acik.o);
    if (olay.key === 'ArrowRight') degistir(OZELLIKLER[(i + 1) % OZELLIKLER.length]);
    if (olay.key === 'ArrowLeft') degistir(OZELLIKLER[(i - 1 + OZELLIKLER.length) % OZELLIKLER.length]);
  });
}());
