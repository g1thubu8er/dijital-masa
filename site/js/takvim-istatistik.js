// Takvim haftalık çalışma istatistiği ve seri (streak) hesaplayıcı (saf modül, DOM bağımsız).

const GUN_KISA = ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'];

function isoGun(d) {
  const iki = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
}

function gunOku(iso) {
  const [y, a, g] = String(iso).split('-').map(Number);
  return new Date(y, a - 1, g);
}

/**
 * `gunler`: api.takvim().gunler haritası; `bugunIso`: 'YYYY-AA-GG'; `klasorler`: [{id, ad}].
 * Döner: { gunler7, toplamDk, toplamBiten, seri, enCok }
 */
export function haftalikOzet(gunler, bugunIso, klasorler = []) {
  const bugun = gunOku(bugunIso);
  const gunler7 = [];
  const klasorDk = new Map();
  let toplamDk = 0;
  let toplamBiten = 0;
  let enYuksekDk = 0;

  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate() - i);
    const iso = isoGun(d);
    const g = gunler[iso] || {};
    const odakDk = Number(g.odak_dk || 0);
    const biten = (g.biten || []).length;
    toplamDk += odakDk;
    toplamBiten += biten;
    if (odakDk > enYuksekDk) enYuksekDk = odakDk;
    for (const [kid, dk] of Object.entries(g.odak || {})) {
      klasorDk.set(kid, (klasorDk.get(kid) || 0) + Number(dk || 0));
    }
    gunler7.push({ iso, kisaGun: GUN_KISA[d.getDay()], odakDk, biten, bugun: i === 0 });
  }

  for (const s of gunler7) {
    s.oran = enYuksekDk > 0 ? Math.max(s.odakDk > 0 ? 0.14 : 0, s.odakDk / enYuksekDk) : (s.biten > 0 ? 0.25 : 0);
  }

  // Seri (streak): bugün çalışıldıysa bugünden, henüz çalışılmadıysa dünden geriye kesintisiz aktif günler
  const aktifMi = (iso) => {
    const g = gunler[iso];
    return Boolean(g && ((g.odak_dk || 0) > 0 || (g.biten || []).length > 0));
  };
  let seri = 0;
  let baslangic = aktifMi(bugunIso) ? 0 : 1;
  for (let i = baslangic; i < 60; i += 1) {
    const d = new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate() - i);
    if (!aktifMi(isoGun(d))) break;
    seri += 1;
  }

  const adHarita = new Map(klasorler.map((k) => [k.id, k.ad]));
  const enCok = [...klasorDk.entries()]
    .filter(([, dk]) => dk > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([kid, dk]) => ({ id: kid, ad: adHarita.get(kid) || 'Klasör', dk }));

  return { gunler7, toplamDk, toplamBiten, seri, enCok };
}
