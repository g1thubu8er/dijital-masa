// Web Push şifreleme ve VAPID testi (Node'un kendi test koşucusu):
//   node --test dagit/worker/test/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { b64u, pushGonder, sifrele, vapidAnahtariUret, vapidBasligi } from '../src/webpush.js';

// RFC 8291 Ek A'daki örnek: sabit anahtarlar ve salt ile üretilen gövde, RFC'deki gövdeyle bayt bayt aynı olmalı.
const RFC = {
  yuk: 'When I grow up, I want to be a watermelon',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  uaGenel: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  gonderenGizli: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  gonderenGenel: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  govde: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

async function gonderenYukle(gizli, genel) {
  const g = b64u.coz(genel);
  const jwk = { kty: 'EC', crv: 'P-256', d: gizli, x: b64u.kodla(g.slice(1, 33)), y: b64u.kodla(g.slice(33, 65)) };
  return { gizli: await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']), genel: g };
}

test('RFC 8291 örneği: şifreli gövde RFC ile bayt bayt aynı', async () => {
  const govde = await sifrele(
    { p256dh: RFC.uaGenel, auth: RFC.auth },
    new TextEncoder().encode(RFC.yuk),
    { gonderen: await gonderenYukle(RFC.gonderenGizli, RFC.gonderenGenel), salt: b64u.coz(RFC.salt) },
  );
  assert.equal(govde.length, 86 + 41 + 1 + 16); // başlık + yük + 0x02 + GCM etiketi (RFC'nin Content-Length: 145 yazısı örnekteki hatadır)
  assert.equal(b64u.kodla(govde), RFC.govde);
});

test('rastgele gönderen anahtarı ve salt: alıcı (kullanıcı ajanı) yükü çözebilir', async () => {
  // alıcı tarafı: RFC 8291'in tersi, bağımsız olarak burada yazıldı
  const alici = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const aliciGenel = new Uint8Array(await crypto.subtle.exportKey('raw', alici.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const govde = await sifrele({ p256dh: b64u.kodla(aliciGenel), auth: b64u.kodla(auth) }, new TextEncoder().encode('{"b":"Merhaba ğüşiöç"}'));
  const salt = govde.slice(0, 16);
  assert.equal(new DataView(govde.buffer).getUint32(16), 4096);
  assert.equal(govde[20], 65);
  const gonderenGenel = govde.slice(21, 86);
  const sifreli = govde.slice(86);
  const gonderenAnahtar = await crypto.subtle.importKey('raw', gonderenGenel, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: gonderenAnahtar }, alici.privateKey, 256));
  const hk = async (ikm, tuz, bilgi, bit) => new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: tuz, info: bilgi }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), bit));
  const te = new TextEncoder();
  const bilgi = new Uint8Array([...te.encode('WebPush: info\0'), ...aliciGenel, ...gonderenGenel]);
  const ikm = await hk(ecdh, auth, bilgi, 256);
  const cek = await hk(ikm, salt, te.encode('Content-Encoding: aes128gcm\0'), 128);
  const nonce = await hk(ikm, salt, te.encode('Content-Encoding: nonce\0'), 96);
  const duz = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), sifreli));
  assert.equal(duz.at(-1), 2); // son kayıt işareti
  assert.equal(new TextDecoder().decode(duz.slice(0, -1)), '{"b":"Merhaba ğüşiöç"}');
});

test('geçersiz abonelik anahtarları reddedilir', async () => {
  await assert.rejects(() => sifrele({ p256dh: 'AAAA', auth: RFC.auth }, new Uint8Array(1)), /geçersiz/);
  await assert.rejects(() => sifrele({ p256dh: RFC.uaGenel, auth: 'AAAA' }, new Uint8Array(1)), /geçersiz/);
});

test('VAPID başlığı: açık anahtarla doğrulanan ES256 imzası, aud ve süre', async () => {
  const vapid = await vapidAnahtariUret();
  assert.equal(b64u.coz(vapid.acik).length, 65);
  const simdi = Date.UTC(2026, 11, 12);
  const baslik = await vapidBasligi('https://fcm.googleapis.com/fcm/send/abc', vapid, { sub: 'https://ornek.github.io', simdi });
  const m = baslik.match(/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/);
  assert.ok(m, baslik);
  assert.equal(m[4], vapid.acik);
  const talepler = JSON.parse(new TextDecoder().decode(b64u.coz(m[2])));
  assert.deepEqual(talepler, { aud: 'https://fcm.googleapis.com', exp: simdi / 1000 + 12 * 3600, sub: 'https://ornek.github.io' });
  assert.deepEqual(JSON.parse(new TextDecoder().decode(b64u.coz(m[1]))), { typ: 'JWT', alg: 'ES256' });
  const acik = await crypto.subtle.importKey('raw', b64u.coz(vapid.acik), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const imza = b64u.coz(m[3]);
  assert.equal(imza.length, 64);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, acik, imza, new TextEncoder().encode(`${m[1]}.${m[2]}`)));
  assert.ok(!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, acik, imza, new TextEncoder().encode('başka'))));
});

test('pushGonder: başlıklar ve durum kodu; hata gövdesi okunmadan serbest bırakılır', async () => {
  const vapid = await vapidAnahtariUret();
  const gelen = [];
  const sahteFetch = async (adres, secenek) => {
    gelen.push({ adres, ...secenek });
    return new Response('gone', { status: 410 });
  };
  const durum = await pushGonder(
    { endpoint: 'https://push.example.net/s/1', p256dh: RFC.uaGenel, auth: RFC.auth },
    { b: 'Ders', g: 'Laplace tekrarı' }, vapid, { sub: 'https://ornek.github.io', fetchFn: sahteFetch },
  );
  assert.equal(durum, 410);
  const [istek] = gelen;
  assert.equal(istek.adres, 'https://push.example.net/s/1');
  assert.equal(istek.method, 'POST');
  assert.equal(istek.headers['Content-Encoding'], 'aes128gcm');
  assert.equal(istek.headers.TTL, '3600');
  assert.match(istek.headers.Authorization, /^vapid t=/);
  assert.ok(istek.body.length > 86);
});
