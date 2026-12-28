// Hızlı komutların yürütülmesi (niyeti komutlar.js çözer): gezinme, not kaydetme, fotoğraf. Konuşma ve soru sorma
// çekirdekten verilir (bağımlılık enjeksiyonu), böylece bu modül sesten bağımsızdır.

import { api } from '../api.js';
import { bildir, kimlik } from '../ortak.js';
import { dosyalariYukle } from '../yukleyici.js';
import { fotografCek } from '../yakala.js';
import { kameraAc } from './kamera.js';

const git = (hash) => window.dispatchEvent(new CustomEvent('dm:git', { detail: hash }));

/** Klasör adresi: grubu varsa grubun altında (geri tuşu gruba döner). */
export const klasorAdresi = (k, bolum = null) => `${k.grup ? `#/g/${k.grup}` : '#'}/k/${k.id}${bolum ? `/${bolum}` : ''}`;

const SOZ = { ana: 'Ana ekran.', takvim: 'Takvim.', tamam: 'Tamam.' };

/**
 * Niyeti yürütür. araclar: {soyle(metin) → Promise, sor(soru) → Promise<string|null>, baglam}.
 * Dönüş: {ozet} (panele yazılacak satır) ya da null (modele bırak / işlem yapılmadı).
 */
export async function yurut(niyet, araclar) {
  const { soyle, sor, adaylar } = araclar;
  switch (niyet.tur) {
    case 'ana':
      git('#/');
      // sessiz tamamlandı: eylemin ardından anlatma yok (kullanıcı isteği)
      return { ozet: 'Ana ekran açıldı' };
    case 'takvim':
      git('#/takvim');
      // sessiz tamamlandı: eylemin ardından anlatma yok (kullanıcı isteği)
      return { ozet: 'Takvim açıldı' };
    case 'geri':
      history.back();
      return { ozet: 'Geri' };
    case 'iptal':
      return { ozet: 'Vazgeçildi' };
    case 'saat_tarih': {
      const simdi = new Date();
      const saat = simdi.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      const tarih = simdi.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      const yanit = niyet.soru.includes('saat') ? `Saat ${saat}.` : `Bugün ${tarih}.`;
      await soyle(yanit);
      return { ozet: yanit };
    }
    case 'sinavlar': {
      const veri = await api.sinavPlani();
      const liste = (veri.sinavlar || []).filter((s) => !s.tur || s.tur === 'ders').slice(0, 3); // proje/kişisel tarihleri teslimdir
      if (!liste.length) {
        await soyle('Yaklaşan kayıtlı bir sınav yok.');
        return { ozet: 'Yaklaşan sınav yok' };
      }
      const parcalar = liste.map((s) => `${s.ad} ${s.gun === 0 ? 'bugün' : `${s.gun} gün sonra`}`);
      const yanit = `${parcalar.join(', ')}.`;
      await soyle(yanit);
      return { ozet: `Sınavlar · ${parcalar.join(' · ')}` };
    }
    case 'uygulama_ac': {
      const r = await api.asistanHizli({ islem: 'uygulama_ac', ad: niyet.ad });
      // sessiz tamamlandı: eylemin ardından anlatma yok (kullanıcı isteği)
      return { ozet: r.ozet };
    }
    case 'web_ara': {
      const r = await api.asistanHizli({ islem: 'web_ara', motor: niyet.motor, sorgu: niyet.sorgu });
      // sessiz tamamlandı: eylemin ardından anlatma yok (kullanıcı isteği)
      return { ozet: r.ozet };
    }
    case 'hizli': {
      // hizli_komutlar.json'dan gelen doğrudan sunucu işlemi (islem listesini sunucu denetler)
      const { tur, kaynak, ...veri } = niyet;
      const r = await api.asistanHizli(veri);
      if (r.soz && niyet.sesli !== false) await soyle(r.soz);
      return { ozet: r.ozet || 'Tamam' };
    }
    case 'guncelle_kontrol': {
      const r = await api.asistanHizli({ islem: 'guncelle_kontrol' });
      await soyle(r.soz);
      return { ozet: r.ozet };
    }
    case 'simdi':
      window.dispatchEvent(new Event('dm:simdi'));
      // sessiz tamamlandı: eylemin ardından anlatma yok (kullanıcı isteği)
      return { ozet: 'Şimdi kipi açıldı' };
    case 'ara':
      window.dispatchEvent(new CustomEvent('dm:ara', { detail: niyet.sorgu || '' }));
      // sessiz tamamlandı: eylemin ardından anlatma yok (kullanıcı isteği)
      return { ozet: niyet.sorgu ? `Arama · ${niyet.sorgu}` : 'Arama açıldı' };
    case 'odak': {
      const hedef = niyet.hedef || await hedefIste(niyet, araclar);
      if (!hedef) return null;
      window.dispatchEvent(new CustomEvent('dm:odak', { detail: { klasor: hedef.id, dakika: niyet.dakika } }));
      // sessiz tamamlandı: eylemin ardından anlatma yok (kullanıcı isteği)
      return { ozet: `Odak başlatıldı · ${hedef.ad}${niyet.dakika ? ` (${niyet.dakika} dk)` : ''}` };
    }
    case 'ac': {
      const hedef = await hedefIste(niyet, araclar);
      if (!hedef) return null;
      git(hedef.tur === 'grup' ? `#/g/${hedef.id}` : klasorAdresi(hedef, niyet.bolum));
      // sessiz tamamlandı: eylemin ardından anlatma yok (kullanıcı isteği)
      return { ozet: `${hedef.tur === 'grup' ? 'Grup' : 'Klasör'} açıldı · ${hedef.ad}${niyet.bolum ? ` · ${niyet.bolum}` : ''}` };
    }
    case 'not':
      return notYaz(niyet, araclar);
    case 'hatirlatma':
      return hatirlatmaKur(niyet, araclar);
    case 'foto':
      return fotoCek(niyet, araclar);
    default:
      return null;
  }
}

async function belirsizSec(adaylar, araclar) {
  if (!adaylar?.length) return null;
  const metin = await araclar.sor(`Hangisi: ${adaylar.slice(0, 3).map((a) => a.ad).join(', ')}?`);
  if (!metin) return null;
  const { hedefBul } = await import('./komutlar.js');
  const h = hedefBul(metin, adaylar);
  return h.durum === 'tamam' ? h.aday : null;
}

async function hedefIste(niyet, araclar) {
  if (niyet.hedef) return niyet.hedef;
  if (niyet.belirsiz?.length) return belirsizSec(niyet.belirsiz, araclar);
  const metin = await araclar.sor('Hangi kart?');
  if (!metin) return null;
  const { hedefBul } = await import('./komutlar.js');
  const h = hedefBul(metin, araclar.adaylar, 'klasor');
  if (h.durum === 'tamam') return h.aday;
  await araclar.soyle('Bulamadım.');
  return null;
}

async function notYaz(niyet, araclar) {
  const hedef = await hedefIste(niyet, araclar);
  if (!hedef) return { ozet: 'İşlem yapılmadı' };
  const icerik = niyet.icerik || await araclar.sor('Ne yazayım?');
  if (!icerik) return { ozet: 'İşlem yapılmadı' };
  const d = await api.detay(hedef.id);
  const an = new Date().toISOString();
  const not = { id: kimlik(), metin: icerik.charAt(0).toLocaleUpperCase('tr-TR') + icerik.slice(1), olusturma: an, guncelleme: an };
  await api.notlar(hedef.id, [not, ...d.notlar]);
  araclar.yenile();
  bildir(`Not eklendi · ${hedef.ad}`, {
    eylem: {
      ad: 'Geri al',
      fn: async () => {
        const g = await api.detay(hedef.id);
        await api.notlar(hedef.id, g.notlar.filter((n) => n.id !== not.id));
        araclar.yenile();
      },
    },
    sure: 8000,
  });
  // sessiz tamamlandı: eylemin ardından anlatma yok (kullanıcı isteği)
  return { ozet: `Not eklendi · ${hedef.ad}` };
}

async function hatirlatmaKur(niyet, araclar) {
  const { hedef, icerik, zaman, etiket } = niyet;
  const metin = icerik.charAt(0).toLocaleUpperCase('tr-TR') + icerik.slice(1);
  const eklenen = await api.hatirlatmaEkle(hedef.id, metin, zaman);
  araclar.yenile();
  bildir(`Hatırlatma kuruldu · ${etiket}`, {
    eylem: eklenen?.id ? {
      ad: 'Geri al',
      fn: async () => {
        const g = await api.detay(hedef.id);
        await api.hatirlatmalar(hedef.id, (g.hatirlatmalar || []).filter((h) => h.id !== eklenen.id));
        araclar.yenile();
      },
    } : undefined,
    sure: 8000,
  });
  // sessiz tamamlandı: eylemin ardından anlatma yok (kullanıcı isteği)
  return { ozet: `Hatırlatma · ${etiket} · ${hedef.ad}` };
}

async function fotoCek(niyet, araclar) {
  const hedef = await hedefIste(niyet, araclar);
  if (!hedef) return { ozet: 'İşlem yapılmadı' };
  const kamera = await kameraAc(`${hedef.ad} · Görseller`);
  if (!kamera) { // kamera açılamadı (izin/destek yok): dosya seçici/telefon kamerası yedeği
    const yuklenen = await fotografCek(hedef.id);
    // sessiz tamamlandı: görsel kaydı anlatılmaz
    araclar.yenile();
    return yuklenen.length ? { ozet: `Fotoğraf eklendi · ${hedef.ad}` } : null;
  }
  // "çek" demeyi bekle (ya da düğmeye bas); duyulmazsa birkaç kez daha dinle
  let hazir = false;
  kamera.sonuc.then(() => { hazir = true; });
  await araclar.soyle('Hazır. Çek de.');
  for (let deneme = 0; deneme < 3 && !hazir; deneme += 1) {
    const soz = await Promise.race([araclar.dinle(), kamera.sonuc.then(() => null)]);
    if (hazir || soz === undefined) break;
    if (soz && /\b(cek|tamam|hazir|simdi|evet|olur|cekelim)\b/.test(araclar.sade(soz))) { kamera.cek(); break; }
    if (soz && /\b(vazgec|iptal|hayir|kapat)\b/.test(araclar.sade(soz))) { kamera.iptal(); break; }
  }
  const dosya = await kamera.sonuc;
  if (!dosya) return { ozet: 'Kamera kapatıldı' };
  const yuklenen = await dosyalariYukle(hedef.id, [dosya], 'gorsel');
  araclar.yenile();
  if (!yuklenen.length) return { ozet: 'Fotoğraf yüklenemedi' };
  bildir(`Fotoğraf eklendi · ${hedef.ad}`);
  // sessiz tamamlandı: eylemin ardından anlatma yok (kullanıcı isteği)
  return { ozet: `Fotoğraf eklendi · ${hedef.ad}` };
}
