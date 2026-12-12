// İmleç gölgesi: imlecin altında, onu yumuşakça izleyen hafif bir hale. Arkasında iz bırakmaz.
// mix-blend-mode: difference (yumusak.css): siyah zeminde açık, beyaz zeminde koyu görünür.
// Ayrıca imlecin üstünde olduğu kare/kart, ışık konumunu --mx/--my ile alır.
//
// Yalnız fareyle çalışır; dokunmatikte ve "az hareket" tercihinde gölge çizilmez.
// Gölge imlece yetişince döngü durur: boşta işlemci harcamaz.

const TAKIP = 0.28;    // kare başına imlece yaklaşma oranı; küçüldükçe gölge daha süzülür
const ISIKLI = '.kutu, .kart, .k-kart';

function golgeBaslat() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const azHareket = matchMedia('(prefers-reduced-motion: reduce)');

  const golge = document.createElement('div');
  golge.className = 'imlec-golgesi';
  golge.setAttribute('aria-hidden', 'true');
  document.body.append(golge);

  let hedef = null;   // gerçek imleç
  let konum = null;   // gölgenin merkezi
  let kare = 0;
  let isikli = null;

  const yerlestir = () => {
    golge.style.transform = `translate3d(${konum.x}px, ${konum.y}px, 0) translate(-50%, -50%)`;
  };

  function ciz() {
    kare = 0;
    if (!hedef || !konum) return;
    const dx = hedef.x - konum.x;
    const dy = hedef.y - konum.y;
    if (Math.hypot(dx, dy) < 0.2) {
      konum = { ...hedef };
      yerlestir();
      return;
    }
    konum.x += dx * TAKIP;
    konum.y += dy * TAKIP;
    yerlestir();
    kare = requestAnimationFrame(ciz);
  }

  function isikla(olay) {
    const yeni = olay.target instanceof Element ? olay.target.closest(ISIKLI) : null;
    if (yeni !== isikli) isikli = yeni;
    if (!isikli) return;
    const r = isikli.getBoundingClientRect();
    isikli.style.setProperty('--mx', `${olay.clientX - r.left}px`);
    isikli.style.setProperty('--my', `${olay.clientY - r.top}px`);
  }

  addEventListener('pointermove', (olay) => {
    if (olay.pointerType !== 'mouse') return;
    isikla(olay);
    if (azHareket.matches) return;
    hedef = { x: olay.clientX, y: olay.clientY };
    if (!konum) {
      konum = { ...hedef };
      yerlestir();
    }
    golge.classList.add('gorunur');
    if (!kare) kare = requestAnimationFrame(ciz);
  }, { passive: true });

  // İmleç pencereden çıkınca gölge söner; döndüğünde kaldığı yerden değil imleçten başlar.
  document.documentElement.addEventListener('pointerleave', () => {
    golge.classList.remove('gorunur');
    hedef = null;
    konum = null;
  });
}

golgeBaslat();
