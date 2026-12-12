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

export const PROTOKOL = 1;
const PARCA = 256 * 1024;
const YANIT_SURESI_MS = 30_000;
// Bilgisayar uyuyunca soketi uç düğümde uzun süre "açık" görünür; istekler ölü sokete gidip YANIT_SURESI_MS
// boyunca bekler. Bu yüzden canlılık ayrıca ölçülür: bilgisayar 25 sn'de bir metin CANLILIK_ISTEK yollar,
// çalışma zamanı bunu nesneyi uyandırmadan CANLILIK_YANIT ile yanıtlayıp zamanını tutar.
export const CANLILIK_ISTEK = 'masa-ping';
export const CANLILIK_YANIT = 'masa-pong';
export const CANLILIK_SURESI_MS = 60_000;
const ILETILEN_ISTEK = new Set([
  'accept', 'authorization', 'content-type', 'content-length', 'origin', 'range', 'if-range',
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
