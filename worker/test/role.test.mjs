// Röle çekirdeğinin birim testi (Node'un kendi test koşucusu; Cloudflare çalışma zamanı gerekmez):
//   node --test dagit/worker/test/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cerceve, Role } from '../src/role.js';

class SahteSoket {
  constructor() { this.giden = []; }
  send(veri) { this.giden.push(veri); }
}

function kur(soketVar = true) {
  const soket = new SahteSoket();
  const ctx = { getWebSockets: () => (soketVar ? [soket] : []) };
  return { role: new Role(ctx, { KOKENLER: 'https://ornek.github.io' }), soket };
}

const bekle = () => new Promise((coz) => setTimeout(coz, 0));
const yazi = (s) => new TextEncoder().encode(s);

test('bilgisayar bağlı değilken 503 ve izinli kökene CORS', async () => {
  const { role } = kur(false);
  const y = await role.ilet(new Request('https://r.dev/api/klasorler', { headers: { Origin: 'https://ornek.github.io' } }));
  assert.equal(y.status, 503);
  assert.equal(y.headers.get('X-Masa-Cevrimdisi'), '1');
  assert.equal(y.headers.get('Access-Control-Allow-Origin'), 'https://ornek.github.io');
  const yabanci = await role.ilet(new Request('https://r.dev/api/x', { headers: { Origin: 'https://kotu.example' } }));
  assert.equal(yabanci.headers.get('Access-Control-Allow-Origin'), null);
  const on = await role.ilet(new Request('https://r.dev/api/x', {
    method: 'OPTIONS', headers: { Origin: 'https://ornek.github.io', 'Access-Control-Request-Headers': 'x-islem' },
  }));
  assert.equal(on.status, 204);
  assert.equal(on.headers.get('Access-Control-Allow-Headers'), 'x-islem');
});

test('istek gövdesiyle iletilir, yanıt parça parça akar', async () => {
  const { role, soket } = kur();
  const sonuc = role.ilet(new Request('https://r.dev/api/klasorler/0badc0de/notlar?x=1', {
    method: 'PUT', body: '{"notlar":[]}',
    headers: { Authorization: 'Bearer a', 'Content-Type': 'application/json', Cookie: 'iletilmez' },
  }));
  for (let i = 0; i < 5 && soket.giden.length < 3; i++) await bekle();
  const baslik = JSON.parse(soket.giden[0]);
  assert.deepEqual(
    { t: baslik.t, m: baslik.m, u: baslik.u, g: baslik.g, yetki: baslik.h.authorization, cerez: baslik.h.cookie },
    { t: 'i', m: 'PUT', u: '/api/klasorler/0badc0de/notlar?x=1', g: true, yetki: 'Bearer a', cerez: undefined },
  );
  const govde = soket.giden.slice(1).map((c) => new TextDecoder().decode(c.subarray(5))).join('');
  assert.equal(govde, '{"notlar":[]}');
  assert.equal(soket.giden.at(-1)[4], 1); // son parça işareti

  role.mesaj(soket, JSON.stringify({ t: 'y', id: baslik.id, s: 200, h: { 'Content-Type': 'application/json', Connection: 'close' } }));
  role.mesaj(soket, cerceve(baslik.id, yazi('{"notlar":'), false).buffer);
  role.mesaj(soket, cerceve(baslik.id, yazi('[]}'), true).buffer);
  const yanit = await sonuc;
  assert.equal(yanit.status, 200);
  assert.equal(yanit.headers.get('Connection'), null);
  assert.deepEqual(await yanit.json(), { notlar: [] });
  assert.equal(role.bekleyen.size, 0);
});

test('bağlantı koparsa bekleyen istek 504 ile biter', async () => {
  const { role, soket } = kur();
  const sonuc = role.ilet(new Request('https://r.dev/api/klasorler'));
  await bekle();
  assert.equal(soket.giden.length, 1);
  role.koptu();
  const yanit = await sonuc;
  assert.equal(yanit.status, 504);
  assert.equal(yanit.headers.get('X-Masa-Cevrimdisi'), '1');
});

test('sayfa (gezinme) isteğine ham JSON değil, anlaşılır HTML sayfası döner; API isteği JSON kalır', async () => {
  const { role } = kur(false);
  const sayfa = await role.ilet(new Request('https://r.dev/', { headers: { Accept: 'text/html,application/xhtml+xml' } }));
  assert.equal(sayfa.status, 503);
  assert.equal(sayfa.headers.get('X-Masa-Cevrimdisi'), '1');
  assert.match(sayfa.headers.get('Content-Type'), /text\/html/);
  assert.match(await sayfa.text(), /Bilgisayar kapalı/);
  const api = await role.ilet(new Request('https://r.dev/api/klasorler', { headers: { Accept: 'application/json' } }));
  assert.match(api.headers.get('Content-Type'), /application\/json/);
});

// ---- canlılık: uyuyan bilgisayarın soketi uç düğümde açık görünür, ama bağlı sayılmamalı

function nabizliKur({ baglanma, nabiz }) {
  const soket = new SahteSoket();
  soket.ek = baglanma === null ? null : { ba: Date.now() - baglanma };
  soket.deserializeAttachment = () => soket.ek;
  soket.serializeAttachment = (ek) => { soket.ek = ek; };
  const ctx = {
    getWebSockets: () => [soket],
    getWebSocketAutoResponseTimestamp: () => (nabiz === null ? null : new Date(Date.now() - nabiz)),
  };
  return { role: new Role(ctx, { KOKENLER: 'https://ornek.github.io' }), soket };
}

test('sessiz kalan (uyuyan) bilgisayara istek gitmez: 30 sn beklemeden hemen 503', async () => {
  const { role, soket } = nabizliKur({ baglanma: 600_000, nabiz: 120_000 });
  const basla = Date.now();
  const y = await role.ilet(new Request('https://r.dev/api/klasorler', { headers: { Origin: 'https://ornek.github.io' } }));
  assert.equal(y.status, 503);
  assert.equal(y.headers.get('X-Masa-Cevrimdisi'), '1');
  assert.equal(soket.giden.length, 0);
  assert.ok(Date.now() - basla < 1000);
});

test('nabzı yeni olan ya da yeni bağlanan bilgisayar bağlı sayılır', () => {
  assert.ok(nabizliKur({ baglanma: 600_000, nabiz: 10_000 }).role.pc());
  assert.ok(nabizliKur({ baglanma: 5_000, nabiz: null }).role.pc());
});

test('ek verisi olmayan eski bağlantı ilk görüldüğü andan başlayarak ölçülür (kalıcı), sessizse düşer', () => {
  const { role, soket } = nabizliKur({ baglanma: null, nabiz: null });
  assert.ok(role.pc());
  assert.equal(typeof soket.ek.ba, 'number'); // kalıcı yazıldı: nesne uyanınca sıfırlanmaz
  soket.ek.ba -= 61_000;
  assert.equal(role.pc(), null);
});
