// Dijital Masa rölesi: telefonla bilgisayar arasında köprü (Durable Object'in çekirdeği).
//
//   telefon ──HTTP──► Worker ──► bu nesne ══WebSocket══ bilgisayar (tezgah/role.py) ──► 127.0.0.1:26411
//
// Bağlantıyı bilgisayar dışarıya doğru kendisi açar: tünel programı, alan adı ya da açık port
// gerekmez. Röle veri saklamaz; her isteği bilgisayara iletir, yanıtı akış olarak geri verir.
// Eşleştirme, cihaz anahtarı ve CORS denetimi bilgisayardaki sunucudadır. Bilgisayar bağlı değilse
// 503 + X-Masa-Cevrimdisi döner; telefon bunu görünce değişiklikleri kendi kuyruğunda tutar.
//
// Çerçeveler (protokol 1):
//   metin  röle → pc   {"t":"i","id":N,"m":"PUT","u":"/api/...","h":{...},"g":true}   (g: gövde var)
//   metin  pc → röle   {"t":"y","id":N,"s":200,"h":{...}}
//   ikili  iki yönde   [id: 4 bayt BE][son: 1 bayt][parça]  — gövde parçaları, son=1 ile biter

import { pushGonder, vapidAnahtariUret } from './webpush.js';

export const PROTOKOL = 1;
const PARCA = 256 * 1024;
const YANIT_SURESI_MS = 30_000;
// Bilgisayar uyuyunca soketi uç düğümde uzun süre "açık" görünür; istekler ölü sokete gidip YANIT_SURESI_MS
// boyunca bekler. Bu yüzden canlılık ayrıca ölçülür: bilgisayar 25 sn'de bir metin CANLILIK_ISTEK yollar,
// çalışma zamanı bunu nesneyi uyandırmadan CANLILIK_YANIT ile yanıtlayıp zamanını tutar.
export const CANLILIK_ISTEK = 'masa-ping';
export const CANLILIK_YANIT = 'masa-pong';
export const CANLILIK_SURESI_MS = 60_000;
// Telefona bildirim (Web Push): bilgisayar programı (abonelikler + zamanlı olaylar) bir kez yollar, röle saklar ve
// bilgisayar kapalıyken bile vakti gelince gönderir. Bu, rölenin sakladığı tek veridir (hatırlatma metni ve vakti).
export const PUSH_AZAMI_ABONE = 20;
export const PUSH_AZAMI_OLAY = 400;
export const PUSH_GECIKME_MS = 15 * 60_000; // bundan fazla geçmiş olay atlanır (röle uzun süre ulaşılamamıştır)
const PUSH_ALT_ISTEK = 40; // Workers Free: bir çağrıda en çok 50 alt istek
const PUSH_ATES_KAYDI = 300; // gönderilmiş olay kimlikleri: bilgisayar programı yeniden yollayınca aynı bildirim ikinci kez gitmesin
// Push adresi yalnız bilinen servislere gidebilir: ana makine adı URL ayrıştırıcısından alınır (PC'deki denetimle aynı kural).
const PUSH_TAM = new Set(['fcm.googleapis.com']);
const PUSH_ALT = ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];
export function pushAdresiGecerli(adres) {
  let u;
  try { u = new URL(adres); } catch { return false; }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || u.hash) return false;
  if (/[\s\\]/.test(adres) || adres.length > 700) return false;
  const konak = u.hostname.toLowerCase();
  return PUSH_TAM.has(konak) || PUSH_ALT.some((s) => konak.endsWith(s));
}
const ILETILEN_ISTEK = new Set([
  'accept', 'authorization', 'content-type', 'content-length', 'if-none-match', 'origin', 'range', 'if-range',
  'x-tezgah', 'x-dosya-adi', 'x-sure', 'x-islem',
  'access-control-request-method', 'access-control-request-headers',
]);
const ILETILMEYEN_YANIT = new Set(['connection', 'keep-alive', 'transfer-encoding', 'content-length', 'server', 'date']);

export function cerceve(id, parca, son) {
  const bayt = new Uint8Array(5 + parca.byteLength);
  new DataView(bayt.buffer).setUint32(0, id);
  bayt[4] = son ? 1 : 0;
  bayt.set(parca, 5);
  return bayt;
}

function izinliKoken(env, koken) {
  return Boolean(koken) && String(env.KOKENLER || '').split(',').map((k) => k.trim()).includes(koken);
}

/** Bilgisayar bağlı değilken röle kendisi yanıtlar; izinli kökene CORS açılır ki telefon okuyabilsin. */
export function cevrimdisiYanit(istek, env, durum = 503, mesaj = 'Bilgisayar kapalı ya da çevrimdışı') {
  const basliklar = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Masa-Cevrimdisi': '1',
  });
  const koken = istek.headers.get('Origin');
  if (izinliKoken(env, koken)) {
    basliklar.set('Access-Control-Allow-Origin', koken);
    basliklar.set('Access-Control-Expose-Headers', 'X-Masa-Cevrimdisi');
    basliklar.set('Vary', 'Origin');
    if (istek.method === 'OPTIONS') {
      basliklar.set('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, PATCH, DELETE');
      basliklar.set('Access-Control-Allow-Headers', istek.headers.get('Access-Control-Request-Headers') || '*');
      basliklar.set('Access-Control-Max-Age', '600');
      return new Response(null, { status: 204, headers: basliklar });
    }
  }
  if (istek.method === 'GET' && (istek.headers.get('Accept') || '').includes('text/html')) {
    basliklar.set('Content-Type', 'text/html; charset=utf-8');
    return new Response(cevrimdisiSayfasi(mesaj), { status: durum, headers: basliklar });
  }
  return new Response(JSON.stringify({ hata: mesaj, cevrimdisi: true }), { status: durum, headers: basliklar });
}

/** Tarayıcı sayfayı doğrudan açtıysa (ve servis çalışanının önbelleği yoksa) ham JSON yerine bu görünür. */
function cevrimdisiSayfasi(mesaj) {
  return `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dijital Masa</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#fff;font:16px/1.6 system-ui,sans-serif;text-align:center">
<main style="max-width:26rem;padding:2rem"><h1 style="font-size:1.4rem;margin:0 0 .75rem">${mesaj}</h1>
<p style="margin:0;color:#aaa">Bilgisayar açılınca bu sayfa kendiliğinden yeniden dener. Uygulamayı daha önce açıp ana ekrana eklediysen oradan aç: kayıtlı verilerin çevrimdışı görünür.</p></main>
<script>setTimeout(function(){location.reload()},20000)</script></body></html>`;
}

export class Role {
  /** ctx: Durable Object durumu (getWebSockets/acceptWebSocket); env: KOKENLER. */
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.bekleyen = new Map(); // id -> {coz, reddet, zaman, yazici}
    this.sayac = 0;
    this.pushGonder = pushGonder; // testte sahtesi verilir
    if (typeof WebSocketRequestResponsePair !== 'undefined' && typeof ctx.setWebSocketAutoResponse === 'function') {
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(CANLILIK_ISTEK, CANLILIK_YANIT));
    }
  }

  /** Canlı bilgisayar bağlantısı; sessiz kalmış (uyumuş) soket bağlı sayılmaz. */
  pc() {
    return this.ctx.getWebSockets('pc').find((ws) => this.canliMi(ws)) ?? null;
  }

  canliMi(ws) {
    // Canlılık arayüzü yoksa (birim testindeki sahte nesne) soket bağlı kabul edilir.
    if (typeof this.ctx.getWebSocketAutoResponseTimestamp !== 'function' || typeof ws.deserializeAttachment !== 'function') return true;
    let ek = ws.deserializeAttachment();
    if (!ek || typeof ek.ba !== 'number') {
      // Eski sürümden kalma bağlantı: ilk görüldüğü an kalıcı yazılır (nesne uyuyup uyansa da sıfırlanmaz).
      ek = { ba: Date.now() };
      ws.serializeAttachment(ek);
    }
    const baglanma = ek.ba;
    const nabiz = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0;
    return Date.now() - Math.max(baglanma, nabiz) < CANLILIK_SURESI_MS;
  }

  /** Bilgisayarın WebSocket'ini kabul eder (yetki Worker'da denetlendi); eski bağlantı kapanır. */
  baglan() {
    for (const eski of this.ctx.getWebSockets('pc')) {
      try { eski.close(4000, 'Yeni bağlantı geldi'); } catch { /* zaten kapalı */ }
    }
    const [istemci, sunucu] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(sunucu, ['pc']); // hibernation: boşta beklerken ücret/süre işlemez
    sunucu.serializeAttachment({ ba: Date.now() }); // bağlanma anı: ilk nabza kadar canlılık ölçüsü
    return new Response(null, { status: 101, webSocket: istemci });
  }

  async ilet(istek) {
    const ws = this.pc();
    if (!ws) return cevrimdisiYanit(istek, this.env);
    const adres = new URL(istek.url);
    this.sayac = (this.sayac % 0xfffffffe) + 1;
    const id = this.sayac;
    const h = {};
    for (const [ad, deger] of istek.headers) if (ILETILEN_ISTEK.has(ad)) h[ad] = deger;
    const govdeVar = istek.body !== null && istek.method !== 'GET' && istek.method !== 'HEAD';
    const yanit = new Promise((coz, reddet) => {
      const zaman = setTimeout(() => reddet(new Error('zaman aşımı')), YANIT_SURESI_MS);
      this.bekleyen.set(id, { coz, reddet, zaman, yazici: null, yontem: istek.method });
    });
    try {
      ws.send(JSON.stringify({ t: 'i', id, m: istek.method, u: adres.pathname + adres.search, h, g: govdeVar }));
      if (govdeVar) {
        const okuyucu = istek.body.getReader();
        for (;;) {
          const { value, done } = await okuyucu.read();
          if (done) break;
          for (let i = 0; i < value.byteLength; i += PARCA) ws.send(cerceve(id, value.subarray(i, i + PARCA), false));
        }
        ws.send(cerceve(id, new Uint8Array(0), true));
      }
      return await yanit;
    } catch {
      this.kapat(id);
      return cevrimdisiYanit(istek, this.env, 504, 'Bilgisayar yanıt vermedi');
    }
  }

  mesaj(ws, veri) {
    if (typeof veri === 'string') {
      let m;
      try { m = JSON.parse(veri); } catch { return; }
      if (m && m.t === 'pp') return this.pushProgrami(m).catch(() => {});
      const b = m && m.t === 'y' ? this.bekleyen.get(m.id) : null;
      if (!b || b.yazici) return;
      clearTimeout(b.zaman);
      const basliklar = new Headers();
      let uzunluk = null;
      for (const [ad, deger] of Object.entries(m.h || {})) {
        const kucuk = ad.toLowerCase();
        if (kucuk === 'content-length') uzunluk = Number(deger);
        if (!ILETILMEYEN_YANIT.has(kucuk)) basliklar.set(ad, String(deger));
      }
      const govdesiz = [204, 205, 304].includes(m.s) || b.yontem === 'HEAD';
      // Uzunluk biliniyorsa (dosya, ses) Content-Length korunur: oynatıcılar aralık isteyebilsin.
      const akis = uzunluk !== null && Number.isFinite(uzunluk) && typeof FixedLengthStream !== 'undefined'
        ? new FixedLengthStream(uzunluk) : new TransformStream();
      b.yazici = akis.writable.getWriter();
      b.coz(new Response(govdesiz ? null : akis.readable, { status: m.s, headers: basliklar }));
      return;
    }
    const bayt = new Uint8Array(veri);
    if (bayt.byteLength < 5) return;
    const id = new DataView(bayt.buffer, bayt.byteOffset, bayt.byteLength).getUint32(0);
    const b = this.bekleyen.get(id);
    if (!b || !b.yazici) return;
    const parca = bayt.subarray(5);
    if (parca.byteLength) b.yazici.write(parca).catch(() => {});
    if (bayt[4] === 1) {
      b.yazici.close().catch(() => {});
      this.bekleyen.delete(id);
    }
  }

  // ------------------------------------------------------------ telefona bildirim (Web Push)
  /** VAPID açık anahtarı; ilk istekte üretilir. Bilgisayar bunu alıp telefona verir (telefon abone olurken kullanır). */
  async pushAnahtari() {
    let vapid = await this.ctx.storage.get('vapid');
    if (!vapid) {
      vapid = await vapidAnahtariUret();
      await this.ctx.storage.put('vapid', vapid);
    }
    return vapid;
  }

  /**
   * Bilgisayardan gelen program: {t:'pp', a:[{u,p,a,c}], o:[{id,z,b,g}]}. Eskisinin yerine geçer.
   * a: abonelikler (u adres, p ve a anahtarlar, c cihaz), o: olaylar (id, z vakit ms UTC, b başlık, g metin).
   */
  async pushProgrami(m) {
    const abonelikler = (Array.isArray(m.a) ? m.a : []).slice(0, PUSH_AZAMI_ABONE).filter((x) => x
      && typeof x.u === 'string' && pushAdresiGecerli(x.u) && typeof x.p === 'string' && typeof x.a === 'string')
      .map((x) => ({ u: x.u, p: x.p, a: x.a, c: String(x.c || '').slice(0, 16) }));
    const olaylar = (Array.isArray(m.o) ? m.o : []).slice(0, PUSH_AZAMI_OLAY).filter((x) => x
      && typeof x.id === 'string' && x.id.length <= 64 && Number.isFinite(x.z))
      .map((x) => ({ id: x.id, z: Math.floor(x.z), b: String(x.b ?? '').slice(0, 100), g: String(x.g ?? '').slice(0, 300) }))
      .sort((a, b) => a.z - b.z);
    await this.ctx.storage.put({ abonelikler, olaylar });
    await this.alarmKur();
  }

  /** Sıradaki olayın vaktine alarm kurar; olay yoksa alarmı kaldırır. */
  async alarmKur() {
    const olaylar = (await this.ctx.storage.get('olaylar')) || [];
    if (!olaylar.length) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.ctx.storage.setAlarm(Math.max(olaylar[0].z, Date.now() + 1000));
  }

  /** Durable Object alarmı: vakti gelen olayları bütün aboneliklere gönderir, düşmüş abonelikleri ayıklar. */
  async alarm() {
    const simdi = Date.now();
    const depo = await this.ctx.storage.get(['olaylar', 'abonelikler', 'ates', 'vapid']);
    const olaylar = depo.get('olaylar') || [];
    const ates = depo.get('ates') || [];
    let abonelikler = depo.get('abonelikler') || [];
    const vapid = depo.get('vapid');
    // her olay her aboneliğe bir alt istektir; fazlası bir sonraki alarma kalır
    const vadesi = olaylar.filter((o) => o.z <= simdi).slice(0, Math.max(1, Math.floor(PUSH_ALT_ISTEK / Math.max(1, (depo.get('abonelikler') || []).length))));
    const sub = String(this.env.KOKENLER || '').split(',')[0].trim() || undefined;
    const dusen = [];
    if (vapid) {
      for (const o of vadesi) {
        if (ates.includes(o.id) || simdi - o.z > PUSH_GECIKME_MS) continue;
        const yuk = { id: o.id, b: o.b, g: o.g };
        const sonuclar = await Promise.all(abonelikler.map(async (a) => {
          const abone = { endpoint: a.u, p256dh: a.p, auth: a.a };
          for (let deneme = 0; deneme < 2; deneme += 1) {
            try {
              const durum = await this.pushGonder(abone, yuk, vapid, { sub, simdi });
              if (durum !== 429 && durum < 500) return durum;
            } catch { /* ağ hatası: bir kez daha dene */ }
          }
          return 0;
        }));
        abonelikler.forEach((a, i) => { if (sonuclar[i] === 404 || sonuclar[i] === 410) dusen.push(a.u); });
        ates.push(o.id);
      }
    }
    if (dusen.length) abonelikler = abonelikler.filter((a) => !dusen.includes(a.u));
    await this.ctx.storage.put({
      olaylar: olaylar.filter((o) => !vadesi.includes(o)), abonelikler, ates: ates.slice(-PUSH_ATES_KAYDI),
    });
    await this.alarmKur();
    const pc = dusen.length ? this.pc() : null;
    for (const u of dusen) { try { pc?.send(JSON.stringify({ t: 'pd', e: u })); } catch { /* bilgisayar kopmuş */ } }
  }

  kapat(id) {
    const b = this.bekleyen.get(id);
    if (!b) return;
    clearTimeout(b.zaman);
    if (b.yazici) b.yazici.abort('Bağlantı koptu').catch(() => {});
    else b.reddet(new Error('Bağlantı koptu'));
    this.bekleyen.delete(id);
  }

  /** Bilgisayarın bağlantısı koptu: bekleyen bütün istekler hatayla biter. */
  koptu() {
    for (const id of [...this.bekleyen.keys()]) this.kapat(id);
  }
}
