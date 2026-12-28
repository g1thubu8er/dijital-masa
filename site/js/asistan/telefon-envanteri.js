// Telefon envanteri: asistanın telefonda yapabildikleri (arama, SMS, WhatsApp, uygulamalar). Burası SAF ayrıştırıcıdır
// (DOM/ağ yok): metin → niyet. Bilgisayardaki uygulama listesinin (komutlar.js, uygHarita) telefon karşılığıdır.
// Adresler yalnız tel:, sms: ve https: kullanır: hem tarayıcı hem Android uygulaması bunları ilgili uygulamaya devreder;
// uygulama kurulu değilse web sayfası açılır (whatsapp:// gibi şemalar kurulu değilken hata verir).

import { sade } from './komutlar.js';

export const TELEFON_UYGULAMALARI = [
  { ad: 'WhatsApp', re: /^(whats?\s?app|vatsap|watsap|whatsap)\w*$/, adres: 'https://wa.me/' },
  { ad: 'YouTube', re: /^(you\s?tube|yutup)\w*$/, adres: 'https://www.youtube.com/', ara: 'https://www.youtube.com/results?search_query=' },
  { ad: 'Instagram', re: /^(instagram|insta)\w*$/, adres: 'https://www.instagram.com/' },
  { ad: 'Spotify', re: /^(spotify|spotifay)\w*$/, adres: 'https://open.spotify.com/', ara: 'https://open.spotify.com/search/' },
  { ad: 'Haritalar', re: /^(google\s+)?(harita|maps)\w*$/, adres: 'https://www.google.com/maps', ara: 'https://www.google.com/maps/search/?api=1&query=' },
  { ad: 'Telegram', re: /^telegram\w*$/, adres: 'https://t.me/' },
  { ad: 'X', re: /^(x|twitter)\w{0,3}$/, adres: 'https://x.com/' },
  { ad: 'LinkedIn', re: /^linked\s?in\w*$/, adres: 'https://www.linkedin.com/' },
  { ad: 'GitHub', re: /^git\s?hub\w*$/, adres: 'https://github.com/' },
  { ad: 'Gmail', re: /^(gmail|g\s?mail)\w*$/, adres: 'https://mail.google.com/' },
  { ad: 'Google Drive', re: /^(google\s+)?drive\w*$/, adres: 'https://drive.google.com/' },
  { ad: 'Google Meet', re: /^(google\s+)?meet\w*$/, adres: 'https://meet.google.com/' },
];

const KANAL = [
  ['whatsapp', /\b(whats?\s?app|vatsap|watsap|whatsap)\w*/],
  ['sms', /\b(sms|kisa mesaj|mesaj)\w*/],
];
// Kendi işini asistanın başka komutları yapar: "Ahmet'i aramayı hatırlat", "karta not al: ..."
const BASKA_IS = /\b(hatirlat\w*|not al\w*|not ekle\w*|kart\w*|klasor\w*|konu\w*|takvim\w*|ozetle\w*)\b/;
const YAKIN = /^(anne|baba|abi|agabey|abla|kardes|dede|anneanne|babaanne|teyze|hala|amca|dayi|es|hoca|kuzen)(m|n)?(i|yi)?$/;

/** Türkçe telefon numarasını +90… biçimine getirir; numara değilse null. 112 gibi kısa numaralar aynen kalır. */
export function numaraDuzelt(metin) {
  const ham = String(metin || '').trim();
  if (!/^\+?[\d\s().-]+$/.test(ham)) return null;
  const r = ham.replace(/\D/g, '');
  if (ham.startsWith('+')) return r.length >= 8 && r.length <= 15 ? `+${r}` : null;
  if (r.startsWith('00')) return r.length >= 10 && r.length <= 17 ? `+${r.slice(2)}` : null;
  if (r.length === 12 && r.startsWith('90')) return `+${r}`;
  if (r.length === 11 && r.startsWith('0')) return `+90${r.slice(1)}`;
  if (r.length === 10 && /^[2-58]/.test(r)) return `+90${r}`;
  return /^(1\d\d|444\d{4}|0?850\d{7})$/.test(r) ? r : null;
}

/** Sondaki yönelme/belirtme ekini atar: "Ahmet'i" → "Ahmet", "Ayşe'ye" → "Ayşe". Kesme yoksa ada dokunulmaz. */
const ekAt = (ad) => ad.trim().replace(/['’][a-zçğıöşü]{1,4}$/i, '').trim();

/** Kayıtlı kişiler içinde ad (ekli de olabilir): [{ad, no}] → kişi ya da null. İki kişi uyuyorsa seçmez. */
export function kisiBul(ad, kisiler) {
  const aranan = sade(ekAt(ad));
  if (!aranan) return null;
  const tam = kisiler.filter((k) => sade(k.ad) === aranan);
  if (tam.length === 1) return tam[0];
  const ekli = kisiler.filter((k) => {
    const s = sade(k.ad);
    return s.length >= 3 && aranan.startsWith(s) && /^(y|n)?(i|u|e|a)?$/.test(aranan.slice(s.length));
  });
  if (ekli.length === 1) return ekli[0];
  const ilkAd = kisiler.filter((k) => sade(k.ad).split(' ')[0] === aranan.split(' ')[0] && !aranan.includes(' '));
  return ilkAd.length === 1 ? ilkAd[0] : null;
}

/**
 * Metin → niyet:
 *   {tur:'tel', kanal:'ara'|'sms'|'whatsapp', kisi, no, metin}   kisi/no boş olabilir: ekranda tamamlanır
 *   {tur:'tel_uygulama', ad, adres}
 * Telefonla ilgisi yoksa null (öteki komutlara ve modele kalır).
 */
export function telefonCoz(metin, kisiler = []) {
  const m = String(metin || '').trim().replace(/[.!?]+$/, '');
  const n = sade(m);
  if (!n || m.length > 1200) return null;
  const kimle = (ham) => {
    const no = numaraDuzelt(ham.replace(/['’][a-zçğıöşü]{1,4}$/i, ''));
    if (no) return { kisi: '', no };
    const k = kisiBul(ham, kisiler);
    return k ? { kisi: k.ad, no: k.no } : { kisi: ekAt(ham), no: '' };
  };

  // "WhatsApp'tan Ahmet'e yaz: geç kalıyorum" · "Ahmet'e mesaj at: ..." · "0532... numarasına sms gönder ..."
  const ayrac = m.indexOf(':');
  const bas = ayrac > 0 ? m.slice(0, ayrac) : m;
  const govde = ayrac > 0 ? m.slice(ayrac + 1).trim() : '';
  const nb = sade(bas);
  const kanal = KANAL.find(([, re]) => re.test(nb))?.[0];
  if (kanal && !BASKA_IS.test(nb) && /\b(yaz|at|gonder|yolla)\w*$/.test(nb)) {
    const kim = bas
      .replace(/(?:whats?\s?app|vatsap|watsap|whatsap)['’]?(?:tan|ten|dan|den|la|le)?/i, ' ')
      .replace(/(?:^|\s)(?:üzerinden|k[ıi]sa mesaj|sms|mesaj[ıi]?|bir|numaras[ıi]na|numaraya)(?=\s|$)/gi, ' ')
      .replace(/\s(?:yaz|at|gönder|gonder|yolla)[a-zçğıöşü]*$/i, ' ')
      .replace(/\s+/g, ' ').trim();
    if (kim.split(' ').length <= 4) return { tur: 'tel', kanal, ...kimle(kim), metin: govde };
  }
  if (BASKA_IS.test(n)) return null;

  // "YouTube'da Bode diyagramı aç", "Haritada Üsküdar'ı göster": uygulamanın kendi araması
  const ic = m.match(/^(\S+?(?:\s\S+?)?)['’]?(?:da|de|ta|te)\s+(.{2,80}?)\s+(?:ara|arat|a[çc]|göster|goster|bul)$/i);
  if (ic) {
    const u = TELEFON_UYGULAMALARI.find((x) => x.ara && x.re.test(sade(ic[1])));
    if (u) return { tur: 'tel_uygulama', ad: `${u.ad}: ${ic[2]}`, adres: u.ara + encodeURIComponent(ic[2]) };
  }
  // "WhatsApp'ı aç"
  const acilan = m.match(/^(.{1,30}?)\s+(?:a[çc]|ba[şs]lat)$/i);
  if (acilan) {
    const u = TELEFON_UYGULAMALARI.find((x) => x.re.test(sade(ekAt(acilan[1]))));
    if (u) return { tur: 'tel_uygulama', ad: u.ad, adres: u.adres };
  }

  // Arama: "laplace ara" uygulama içi aramadır; telefon araması için açık bir işaret gerekir.
  const arama = m.match(/^(?:telefonla\s+)?(.{2,40}?)\s+(?:telefonla\s+|telefondan\s+)?ara(?:r\s+m[ıi]s[ıi]n)?$/i);
  if (arama) {
    const kim = arama[1].replace(/\s*(?:numaras[ıi]n[ıi]|numaray[ıi])$/i, '');
    const isaret = /\btelefon(la|dan)\b/.test(n) || /['’](?:[ıiuü]|y[ıiuü])$/i.test(kim)
      || numaraDuzelt(kim) || kisiBul(kim, kisiler) || YAKIN.test(sade(kim));
    if (isaret) return { tur: 'tel', kanal: 'ara', ...kimle(kim), metin: '' };
  }
  return null;
}

/** Niyetin açacağı adres; numara yoksa null. */
export function telefonAdresi({ kanal, no, metin }) {
  const temiz = numaraDuzelt(no);
  if (!temiz) return null;
  if (kanal === 'ara') return `tel:${temiz}`;
  if (kanal === 'whatsapp') {
    if (!temiz.startsWith('+')) return null; // WhatsApp yalnız uluslararası numarayla çalışır
    return `https://wa.me/${temiz.slice(1)}${metin ? `?text=${encodeURIComponent(metin)}` : ''}`;
  }
  return `sms:${temiz}${metin ? `?body=${encodeURIComponent(metin)}` : ''}`;
}
