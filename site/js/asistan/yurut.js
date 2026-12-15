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
      await soyle(SOZ.ana);
      return { ozet: 'Ana ekran açıldı' };
    case 'takvim':
      git('#/takvim');
      await soyle(SOZ.takvim);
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
      const liste = (veri.sinavlar || []).slice(0, 3);
      if (!liste.length) {
        await soyle('Yaklaşan kayıtlı bir sınav yok.');
        return { ozet: 'Yaklaşan sınav yok' };
      }
      const parcalar = liste.map((s) => `${s.ad} ${s.kalan_gun === 0 ? 'bugün' : `${s.kalan_gun} gün sonra`}`);
      const yanit = `${parcalar.join(', ')}.`;
      await soyle(yanit);
      return { ozet: `Sınavlar · ${parcalar.join(' · ')}` };
    }
    case 'uygulama_ac': {
      const r = await api.asistanHizli({ islem: 'uygulama_ac', ad: niyet.ad });
      await soyle(r.soz);
      return { ozet: r.ozet };
    }
    case 'web_ara': {
      const r = await api.asistanHizli({ islem: 'web_ara', motor: niyet.motor, sorgu: niyet.sorgu });
      await soyle(r.soz);
      return { ozet: r.ozet };
    }
    case 'guncelle_kontrol': {
      const r = await api.asistanHizli({ islem: 'guncelle_kontrol' });
      await soyle(r.soz);
      return { ozet: r.ozet };
    }
    case 'simdi':
      window.dispatchEvent(new Event('dm:simdi'));
      await soyle('Şimdi kipini açtım.');
      return { ozet: 'Şimdi kipi açıldı' };
    case 'ara':
      window.dispatchEvent(new CustomEvent('dm:ara', { detail: niyet.sorgu || '' }));
      await soyle(niyet.sorgu ? `${niyet.sorgu} aranıyor.` : 'Arama açık.');
      return { ozet: niyet.sorgu ? `Arama · ${niyet.sorgu}` : 'Arama açıldı' };
    case 'odak': {
      const hedef = niyet.hedef || await hedefIste(niyet, araclar);
      if (!hedef) return null;
      window.dispatchEvent(new CustomEvent('dm:odak', { detail: { klasor: hedef.id, dakika: niyet.dakika } }));
      await soyle(`${hedef.ad} için odak başladı.`);
      return { ozet: `Odak başlatıldı · ${hedef.ad}${niyet.dakika ? ` (${niyet.dakika} dk)` : ''}` };
    }
    case 'ac': {
      const hedef = await hedefIste(niyet, araclar);
      if (!hedef) return null;
      git(hedef.tur === 'grup' ? `#/g/${hedef.id}` : klasorAdresi(hedef, niyet.bolum));
      await soyle(`${hedef.ad}.`);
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
  await araclar.soyle(`Notu ${hedef.ad} kartına kaydettim.`);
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
  await araclar.soyle(`${etiket} için ${hedef.ad} kartına hatırlatma kurdum.`);
  return { ozet: `Hatırlatma · ${etiket} · ${hedef.ad}` };
}

async function fotoCek(niyet, araclar) {
  const hedef = await hedefIste(niyet, araclar);
  if (!hedef) return { ozet: 'İşlem yapılmadı' };
  const kamera = await kameraAc(`${hedef.ad} · Görseller`);
  if (!kamera) { // kamera açılamadı (izin/destek yok): dosya seçici/telefon kamerası yedeği
    const yuklenen = await fotografCek(hedef.id);
    if (yuklenen.length) await araclar.soyle(`Görseli ${hedef.ad} kartına kaydettim.`);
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
  await araclar.soyle(`Görseli ${hedef.ad} kartına kaydettim.`);
  return { ozet: `Fotoğraf eklendi · ${hedef.ad}` };
}
