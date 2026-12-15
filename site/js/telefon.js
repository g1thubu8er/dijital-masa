// Bilgisayarda "Telefonu bağla" penceresi: 6 haneli eşleştirme kodu ve bağlı cihazlar.
// Kod sunucunun belleğinde 5 dakika yaşar; telefon kodu girince kendi anahtarını alır.

import { api } from './api.js';
import {
  el, hataBildir, ikon, onayla, pencereKur, tarihYaz,
} from './ortak.js';

function cihazSatiri(cihaz, yenile) {
  return el('li', { class: 'tel-cihaz' },
    ikon('telefon'),
    el('span', { class: 'tel-cihaz-ad', text: cihaz.ad }),
    el('span', { class: 'mono soluk', text: cihaz.son ? `son ${tarihYaz(cihaz.son)}` : '' }),
    el('button', {
      class: 'dugme dugme-tehlike', type: 'button', text: 'Kaldır',
      on: {
        click: async () => {
          const evet = await onayla({
            baslik: `${cihaz.ad} kaldırılsın mı?`,
            metin: 'Bu cihaz bir daha bağlanamaz; yeniden bağlamak için yeni kod gerekir.',
            evet: 'Kaldır',
          });
          if (!evet) return;
          try {
            await api.cihazSil(cihaz.id);
            yenile();
          } catch (hata) {
            hataBildir(hata);
          }
        },
      },
    }));
}

export async function telefonPenceresi() {
  let durum;
  try {
    durum = await api.uzakDurum();
  } catch (hata) {
    hataBildir(hata);
    return;
  }

  const kodYazi = el('div', { class: 'tel-kod mono', 'aria-live': 'polite' });
  const sureCubuk = el('div', { class: 'tel-sure' }, el('span'));
  const sureYazi = el('p', { class: 'mono soluk tel-sure-yazi' });
  const liste = el('ul', { class: 'tel-cihazlar' });
  const roleYazi = el('p', { class: 'mono soluk tel-role' });
  let saat = 0;

  /** Bulut rölesi (Cloudflare) bağlantısı: telefon bilgisayara bunun üzerinden ulaşır. */
  function roleGoster(role) {
    roleYazi.hidden = !role;
    if (!role) return;
    roleYazi.textContent = role.bagli
      ? `Bulut bağlantısı: açık · ${role.adres.replace(/^https?:\/\//, '')}`
      : `Bulut bağlantısı kurulamadı${role.hata ? ` (${role.hata})` : ''}; yeniden deneniyor`;
    roleYazi.classList.toggle('uyari', !role.bagli);
  }

  async function listeYenile() {
    try {
      const { cihazlar, role } = await api.uzakDurum();
      roleGoster(role);
      liste.replaceChildren(...(cihazlar.length
        ? cihazlar.map((c) => cihazSatiri(c, listeYenile))
        : [el('li', { class: 'soluk', text: 'Henüz bağlı cihaz yok.' })]));
    } catch (hata) {
      hataBildir(hata);
    }
  }

  async function yeniKod() {
    clearInterval(saat);
    try {
      const { kod, sure_sn: sure } = await api.eslestirmeKodu();
      kodYazi.textContent = `${kod.slice(0, 3)} ${kod.slice(3)}`;
      const bitis = Date.now() + sure * 1000;
      const cubuk = sureCubuk.firstChild;
      const tik = () => {
        const kalan = Math.max(0, bitis - Date.now());
        cubuk.style.transform = `scaleX(${kalan / (sure * 1000)})`;
        const dk = Math.floor(kalan / 60000);
        const sn = Math.floor((kalan % 60000) / 1000);
        sureYazi.textContent = kalan ? `${dk}.${String(sn).padStart(2, '0')} içinde geçerli · tek kullanımlık` : 'Süresi doldu';
        if (!kalan) {
          clearInterval(saat);
          kodYazi.classList.add('bitti');
        }
      };
      kodYazi.classList.remove('bitti');
      tik();
      saat = setInterval(tik, 250);
    } catch (hata) {
      hataBildir(hata);
    }
  }

  const kapali = !durum.acik;
  const pencere = pencereKur(
    el('h2', { text: 'Telefonu bağla' }),
    kapali
      ? el('div', { class: 'tel-kapali' },
        el('p', { text: 'Uzak erişim henüz açılmadı. Telefonun bu bilgisayara Cloudflare üzerinden ulaşabilmesi için önce kurulum gerekir (README → “Telefon”).' }),
        el('pre', { class: 'mono tel-komut', text: 'tezgah uzak --ac --koken https://KULLANICI.github.io' }))
      : el('div', { class: 'tel-eslestir' },
        el('p', { class: 'soluk', text: 'Telefonda Dijital Masa’yı aç ve bu kodu yaz.' }),
        kodYazi, sureCubuk, sureYazi, roleYazi,
        el('button', { class: 'dugme', type: 'button', on: { click: yeniKod } }, ikon('tekrar'), 'Yeni kod')),
    el('h3', { class: 'mono soluk tel-baslik', text: 'Bağlı cihazlar' }),
    liste,
    el('div', { class: 'pencere-eylemler' },
      el('a', { class: 'dugme', href: 'indirme/dijital-masa.apk', download: 'dijital-masa.apk', text: 'Android APK İndir' }),
      el('button', { class: 'dugme dugme-birincil', type: 'button', text: 'Kapat', on: { click: () => pencere.close() } })),
  );
  pencere.classList.add('tel-pencere');
  pencere.addEventListener('close', () => clearInterval(saat));
  // telefon bağlanınca listede görünsün diye pencere açıkken arada bir tazele
  const tazele = setInterval(listeYenile, 4000);
  pencere.addEventListener('close', () => clearInterval(tazele));
  await listeYenile();
  pencere.showModal();
  if (!kapali) await yeniKod();
}
