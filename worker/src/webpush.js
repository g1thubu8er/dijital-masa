// Web Push gönderici (RFC 8030 + RFC 8291 yük şifreleme + RFC 8292 VAPID): Worker'da yalnız WebCrypto ile,
// ek paket olmadan. Röle bunu, bilgisayar kapalıyken bile telefona hatırlatma göndermek için kullanır.
//
// Abonelik: { endpoint, p256dh, auth } (tarayıcının PushSubscription.toJSON() çıktısındaki keys alanlarıyla aynı).
// Yük: JSON; en çok ~3 KB (push servisleri 4 KB sınırı koyar).

const te = new TextEncoder();
const KAYIT_BOYUTU = 4096;
const VAPID_OMRU_SN = 12 * 3600; // RFC 8292: 24 saati geçemez
const P256 = { name: 'ECDH', namedCurve: 'P-256' };

export const b64u = {
  kodla(bayt) {
    let s = '';
    for (const b of bayt) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  coz(metin) {
    const t = String(metin).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  },
};

function birlestir(...parcalar) {
  const cikti = new Uint8Array(parcalar.reduce((t, p) => t + p.length, 0));
  let i = 0;
  for (const p of parcalar) {
    cikti.set(p, i);
    i += p.length;
  }
  return cikti;
}

/** HKDF (extract + expand tek adımda): ikm, salt, info → bit uzunluğunda anahtar malzemesi. */
async function hkdf(ikm, salt, info, bit) {
  const anahtar = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, anahtar, bit));
}

/** Her gönderim için geçici ECDH çifti: { gizli: CryptoKey, genel: Uint8Array(65) }. */
export async function geciciCift() {
  const cift = await crypto.subtle.generateKey(P256, true, ['deriveBits']);
  return { gizli: cift.privateKey, genel: new Uint8Array(await crypto.subtle.exportKey('raw', cift.publicKey)) };
}

/**
 * Yükü aes128gcm ile şifreler ve içerik kodlama başlığıyla birlikte tek gövde olarak döner.
 * secenek.gonderen ve secenek.salt yalnız RFC 8291 örneğiyle doğrulama içindir; üretimde rastgele üretilir.
 */
export async function sifrele(abone, yuk, secenek = {}) {
  const uaGenel = b64u.coz(abone.p256dh);
  const auth = b64u.coz(abone.auth);
  if (uaGenel.length !== 65 || uaGenel[0] !== 4 || auth.length !== 16) throw new Error('Abonelik anahtarları geçersiz');
  const gonderen = secenek.gonderen || await geciciCift();
  const salt = secenek.salt || crypto.getRandomValues(new Uint8Array(16));
  const uaAnahtar = await crypto.subtle.importKey('raw', uaGenel, P256, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaAnahtar }, gonderen.gizli, 256));
  const ikm = await hkdf(ecdh, auth, birlestir(te.encode('WebPush: info\0'), uaGenel, gonderen.genel), 256);
  const cek = await hkdf(ikm, salt, te.encode('Content-Encoding: aes128gcm\0'), 128);
  const nonce = await hkdf(ikm, salt, te.encode('Content-Encoding: nonce\0'), 96);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // tek kayıt: yükün sonuna 0x02 (son kayıt işareti) eklenir
  const sifreli = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, birlestir(yuk, new Uint8Array([2]))));
  const baslik = new Uint8Array(21);
  baslik.set(salt, 0);
  new DataView(baslik.buffer).setUint32(16, KAYIT_BOYUTU);
  baslik[20] = gonderen.genel.length;
  return birlestir(baslik, gonderen.genel, sifreli);
}

/** VAPID anahtar çifti: { acik: base64url(65 bayt), gizli: JWK }. Bir kez üretilir, röle depolamasında durur. */
export async function vapidAnahtariUret() {
  const cift = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return {
    acik: b64u.kodla(new Uint8Array(await crypto.subtle.exportKey('raw', cift.publicKey))),
    gizli: await crypto.subtle.exportKey('jwk', cift.privateKey),
  };
}

/** Authorization başlığı: "vapid t=<jwt>, k=<açık anahtar>". aud push servisinin kökenidir. */
export async function vapidBasligi(endpoint, vapid, { sub, simdi = Date.now() } = {}) {
  const baslik = b64u.kodla(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const govde = b64u.kodla(te.encode(JSON.stringify({
    aud: new URL(endpoint).origin, exp: Math.floor(simdi / 1000) + VAPID_OMRU_SN, sub,
  })));
  const anahtar = await crypto.subtle.importKey('jwk', vapid.gizli, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  // WebCrypto ECDSA imzası ham r||s (64 bayt) verir: JOSE'nin istediği biçim
  const imza = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, anahtar, te.encode(`${baslik}.${govde}`)));
  return `vapid t=${baslik}.${govde}.${b64u.kodla(imza)}, k=${vapid.acik}`;
}

/**
 * Tek aboneliğe bir yük gönderir; push servisinin HTTP durum kodunu döner.
 * 201: kuyruğa alındı. 404/410: abonelik artık yok (silinmeli). Diğerleri geçici hata sayılır.
 */
export async function pushGonder(abone, yuk, vapid, { sub, ttl = 3600, aciliyet = 'high', fetchFn = fetch, simdi } = {}) {
  const govde = await sifrele(abone, te.encode(JSON.stringify(yuk)));
  const yanit = await fetchFn(abone.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidBasligi(abone.endpoint, vapid, { sub, simdi }),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttl),
      Urgency: aciliyet,
    },
    body: govde,
  });
  await yanit.arrayBuffer().catch(() => {}); // bağlantı serbest kalsın
  return yanit.status;
}
