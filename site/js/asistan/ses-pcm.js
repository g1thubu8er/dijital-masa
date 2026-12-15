// Saf PCM ve WAV yardımcıları (DOM bağımlılığı yok; node --test ile doğrudan test edilir).
// Tarayıcı mikrofon akışını Whisper'ın doğal biçimi olan 16 kHz tek kanal 16-bit WAV'a çevirir
// ve ön-tampon (pre-roll) halkasıyla cümle başındaki ilk hecelerin kesilmesini önler.

export const HEDEF_HZ = 16000;

/**
 * Float32 PCM parçasını kaynakHz'den hedefHz'ye doğrusal ara değerlemeyle yeniden örnekler.
 * 48 kHz -> 16 kHz gibi tam oranlarda düşük geçirgen (kutu ortalama) süzgeçle örtüşmeyi azaltır.
 */
export function yenidenOrnekle(girdi, kaynakHz, hedefHz = HEDEF_HZ) {
  if (!girdi?.length) return new Float32Array(0);
  if (!kaynakHz || kaynakHz === hedefHz) return new Float32Array(girdi);
  const oran = kaynakHz / hedefHz;
  const yeniUzunluk = Math.max(1, Math.round(girdi.length / oran));
  const cikti = new Float32Array(yeniUzunluk);
  if (oran >= 1.5) {
    // Aşağı örnekleme: kutu ortalama (anti-aliasing) + sınır koruması
    for (let i = 0; i < yeniUzunluk; i += 1) {
      const bas = Math.floor(i * oran);
      const bit = Math.min(girdi.length, Math.max(bas + 1, Math.floor((i + 1) * oran)));
      let toplam = 0;
      for (let j = bas; j < bit; j += 1) toplam += girdi[j];
      cikti[i] = toplam / (bit - bas);
    }
    return cikti;
  }
  for (let i = 0; i < yeniUzunluk; i += 1) {
    const konum = i * oran;
    const alt = Math.floor(konum);
    const ust = Math.min(girdi.length - 1, alt + 1);
    const pay = konum - alt;
    cikti[i] = girdi[alt] * (1 - pay) + girdi[ust] * pay;
  }
  return cikti;
}

/** Float32 PCM parçasının RMS ses şiddetini döndürür. */
export function rmsHesapla(parca) {
  if (!parca?.length) return 0;
  let toplam = 0;
  for (let i = 0; i < parca.length; i += 1) toplam += parca[i] * parca[i];
  return Math.sqrt(toplam / parca.length);
}

/**
 * Ön-tampon (pre-roll) halkasına yeni PCM parçası ekler; toplam örnek sayısı azamiOrnek'i aşarsa
 * en eski parçaları baştan kırpar. Böylece konuşma başladığında önceki ~600 ms ses elde durur.
 */
export function onTamponEkle(tampon, parca, azamiOrnek) {
  if (!parca?.length || azamiOrnek <= 0) return tampon;
  tampon.push(parca);
  let toplam = 0;
  for (let i = 0; i < tampon.length; i += 1) toplam += tampon[i].length;
  while (toplam > azamiOrnek && tampon.length > 1) {
    const fazlalik = toplam - azamiOrnek;
    if (tampon[0].length <= fazlalik) {
      toplam -= tampon[0].length;
      tampon.shift();
    } else {
      tampon[0] = tampon[0].subarray(fazlalik);
      toplam -= fazlalik;
    }
  }
  if (tampon.length === 1 && tampon[0].length > azamiOrnek) {
    tampon[0] = tampon[0].subarray(tampon[0].length - azamiOrnek);
  }
  return tampon;
}

/** Float32Array parçalarından standart 16-bit tek kanal RIFF/WAVE (PCM) ArrayBuffer üretir. */
export function wavOlustur(parcalar, oran = HEDEF_HZ) {
  let toplamOrnek = 0;
  for (let i = 0; i < parcalar.length; i += 1) toplamOrnek += parcalar[i].length;
  const veriBayt = toplamOrnek * 2;
  const tampon = new ArrayBuffer(44 + veriBayt);
  const v = new DataView(tampon);
  const yaz = (konum, metin) => {
    for (let i = 0; i < metin.length; i += 1) v.setUint8(konum + i, metin.charCodeAt(i));
  };
  yaz(0, 'RIFF');
  v.setUint32(4, 36 + veriBayt, true);
  yaz(8, 'WAVE');
  yaz(12, 'fmt ');
  v.setUint32(16, 16, true); // PCM alt başlık uzunluğu
  v.setUint16(20, 1, true); // PCM biçimi
  v.setUint16(22, 1, true); // tek kanal (mono)
  v.setUint32(24, oran, true);
  v.setUint32(28, oran * 2, true); // bayt/sn
  v.setUint16(32, 2, true); // blok hizalama
  v.setUint16(34, 16, true); // 16 bit
  yaz(36, 'data');
  v.setUint32(40, veriBayt, true);

  let konum = 44;
  for (let p = 0; p < parcalar.length; p += 1) {
    const d = parcalar[p];
    for (let i = 0; i < d.length; i += 1) {
      const s = Math.max(-1, Math.min(1, d[i]));
      v.setInt16(konum, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
      konum += 2;
    }
  }
  return tampon;
}
