// Asistan küresi: siyah-beyaz-gri, camsı, içinde süzülen ışık kütleleri (Siri küresi gibi, renksiz).
// Durumlar: bosta | dinliyor | dusunuyor | konusuyor | onay. Parametreler durumlar arasında yumuşakça akar;
// seviye(0..1) ses şiddetini (mikrofon / konuşma) küreye yansıtır. Canvas 2B; sekme gizliyken ya da
// kürenin sahibi ekrandan kalkınca çizim durur.

const DURUMLAR = {
  //            dönüş hızı, kütle yayılımı, parlaklık, halka (düşünme/onay)
  bosta: { hiz: 0.36, genlik: 0.2, parlak: 0.72, halka: 0 },
  dinliyor: { hiz: 0.95, genlik: 0.32, parlak: 1.05, halka: 0 },
  dusunuyor: { hiz: 1.9, genlik: 0.26, parlak: 0.9, halka: 1 },
  konusuyor: { hiz: 0.8, genlik: 0.3, parlak: 0.98, halka: 0 },
  onay: { hiz: 0.5, genlik: 0.16, parlak: 0.8, halka: 0.55 },
  uyanik: { hiz: 0.5, genlik: 0.24, parlak: 0.9, halka: 0.22 }, // "Masa" bekliyor: bir tık canlı, ince halka
  sohbet: { hiz: 0.82, genlik: 0.29, parlak: 1.02, halka: 0.42 }, // Birebir sohbet kipi: sürekli dinliyor, "Masa" gerekmez
};

// Işık kütleleri: [yörünge x-hızı, y-hızı, faz, yarıçap (kürenin payı), gri tonu, saydamlık]
const KUTLELER = [
  [0.9, 1.3, 0.0, 0.78, 255, 0.55],
  [1.1, 0.7, 1.7, 0.66, 225, 0.5],
  [0.6, 1.0, 3.1, 0.72, 190, 0.46],
  [1.4, 0.8, 4.4, 0.52, 255, 0.4],
  [0.8, 1.5, 5.3, 0.6, 160, 0.42],
  [1.2, 1.1, 2.4, 0.46, 240, 0.34],
];

const dolgu = (g, a) => `rgba(${g},${g},${g},${a})`;

export function orbOlustur({ boyut = 148 } = {}) {
  const canvas = document.createElement('canvas');
  const azaltilmis = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d');
  let dpr = 1;
  let hedef = 'bosta';
  let simdi = { ...DURUMLAR.bosta };
  let seviye = 0;
  let seviyeHedef = 0;
  let t = 0;
  let son = 0;
  let kare = 0;
  let acik = false; // açık temada (beyaz zemin) ışıltı koyu olur
  let calisiyor = false;
  let kopuk = 0; // canvas'ın DOM'a girmesini beklerken geçen kare sayısı

  function boyutla(b = boyut) {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(b * dpr);
    canvas.height = Math.round(b * dpr);
  }
  boyutla();

  function ciz(S) {
    const c = S / 2;
    const R = S * 0.355;
    const guc = simdi.parlak * (0.7 + seviye * 0.6);
    ctx.clearRect(0, 0, S, S);

    // dış ışıma
    // ışıma tuvalin içinde biter: yarıçap yarı kenarı aşarsa kare kenarla kesilmiş görünür
    const hale = ctx.createRadialGradient(c, c, R * 0.8, c, c, Math.min(c, R * (1.55 + seviye * 0.45)));
    const hg = acik ? 0 : 255;
    hale.addColorStop(0, `rgba(${hg},${hg},${hg},${(acik ? 0.16 : 0.2) * guc})`);
    hale.addColorStop(1, `rgba(${hg},${hg},${hg},0)`);
    ctx.fillStyle = hale;
    ctx.fillRect(0, 0, S, S);

    // küre gövdesi
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R, 0, Math.PI * 2);
    ctx.clip();
    const govde = ctx.createRadialGradient(c - R * 0.3, c - R * 0.35, R * 0.1, c, c, R);
    govde.addColorStop(0, '#3a3a3a');
    govde.addColorStop(0.6, '#121212');
    govde.addColorStop(1, '#000');
    ctx.fillStyle = govde;
    ctx.fillRect(0, 0, S, S);

    // süzülen ışık kütleleri
    ctx.globalCompositeOperation = 'lighter';
    const yay = R * simdi.genlik * (1 + seviye * 1.5) * 2.2;
    for (const [fx, fy, faz, pay, ton, alfa] of KUTLELER) {
      const x = c + Math.cos(t * fx + faz) * yay;
      const y = c + Math.sin(t * fy + faz * 1.3) * yay;
      const r = R * pay * (0.85 + seviye * 0.35);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, dolgu(ton, Math.min(0.8, alfa * guc * 1.2)));
      g.addColorStop(0.5, dolgu(ton, Math.min(0.5, alfa * guc * 0.6)));
      g.addColorStop(1, dolgu(ton, 0));
      ctx.fillStyle = g;
      ctx.fillRect(c - R, c - R, R * 2, R * 2);
    }
    // iki çapraz ışık kuşağı (dalga hissi)
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 2; i += 1) {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(t * (0.5 + i * 0.35) * (i ? -1 : 1) + i * 1.4);
      const g = ctx.createLinearGradient(-R, 0, R, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, dolgu(255, 0.17 * guc * (1 + seviye)));
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 1.1, R * (0.25 + 0.12 * Math.sin(t + i)), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';

    // cam parlaması
    const parlama = ctx.createRadialGradient(c - R * 0.38, c - R * 0.5, 0, c - R * 0.38, c - R * 0.5, R * 0.62);
    parlama.addColorStop(0, 'rgba(255,255,255,0.34)');
    parlama.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = parlama;
    ctx.fillRect(0, 0, S, S);
    ctx.restore();

    // iç kenar ışığı
    ctx.lineWidth = Math.max(1, S * 0.008);
    const kenar = ctx.createLinearGradient(c - R, c - R, c + R, c + R);
    kenar.addColorStop(0, 'rgba(255,255,255,0.62)');
    kenar.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    kenar.addColorStop(1, 'rgba(255,255,255,0.3)');
    ctx.strokeStyle = kenar;
    ctx.beginPath();
    ctx.arc(c, c, R - ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.stroke();

    // dönen halka (düşünme / onay bekleme)
    if (simdi.halka > 0.02) {
      const hr = R * 1.2;
      const donus = t * (simdi.hiz > 1 ? 2.4 : 0.9);
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.5, S * 0.012);
      for (let i = 0; i < 3; i += 1) {
        const bas = donus + (i * Math.PI * 2) / 3;
        ctx.strokeStyle = acik ? `rgba(0,0,0,${0.55 * simdi.halka})` : `rgba(255,255,255,${0.7 * simdi.halka})`;
        ctx.beginPath();
        ctx.arc(c, c, hr, bas, bas + 0.7);
        ctx.stroke();
      }
    }
  }

  function dongu(zaman) {
    if (!calisiyor) return;
    if (!canvas.isConnected) { // henüz eklenmedi ya da sahibi ekrandan kalktı: biraz bekle, sonra döngüyü bırak
      kopuk += 1;
      if (kopuk > 180) { calisiyor = false; return; }
      requestAnimationFrame(dongu);
      return;
    }
    kopuk = 0;
    const dt = Math.min(0.05, (zaman - son) / 1000 || 0.016);
    son = zaman;
    if (!document.hidden) {
      const hedefP = DURUMLAR[hedef];
      const k = 1 - Math.exp(-dt * 4);
      for (const ad of Object.keys(hedefP)) simdi[ad] += (hedefP[ad] - simdi[ad]) * k;
      seviye += (seviyeHedef - seviye) * (1 - Math.exp(-dt * (seviyeHedef > seviye ? 14 : 5)));
      seviyeHedef *= Math.exp(-dt * 3); // sessizlikte kendiliğinden söner
      const hizCarpani = azaltilmis.matches ? 0.12 : 1;
      t += dt * simdi.hiz * hizCarpani;
      kare += 1;
      if (kare % 45 === 0) acik = Boolean(canvas.closest('.zemin-beyaz'));
      ciz(canvas.width);
    }
    requestAnimationFrame(dongu);
  }

  return {
    el: canvas,
    /** Çizim döngüsünü başlatır (canvas DOM'a eklendikten sonra çağrılır). */
    baslat() {
      if (calisiyor) return;
      calisiyor = true;
      son = performance.now();
      acik = Boolean(canvas.closest('.zemin-beyaz'));
      requestAnimationFrame(dongu);
    },
    durum(yeni) {
      if (DURUMLAR[yeni]) hedef = yeni;
    },
    seviye(v) {
      seviyeHedef = Math.max(seviyeHedef, Math.min(1, v));
    },
    boyutla,
    yik() {
      calisiyor = false;
    },
  };
}
