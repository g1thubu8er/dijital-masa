// Rölenin push programı ve alarmı (sahte depolama ve sahte gönderici; Cloudflare çalışma zamanı gerekmez):
//   node --test dagit/worker/test/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PUSH_GECIKME_MS, Role } from '../src/role.js';

class SahteDepo {
  constructor() { this.veri = new Map(); this.alarmZamani = null; }
  async get(anahtar) {
    if (Array.isArray(anahtar)) return new Map(anahtar.filter((k) => this.veri.has(k)).map((k) => [k, structuredClone(this.veri.get(k))]));
    return this.veri.has(anahtar) ? structuredClone(this.veri.get(anahtar)) : undefined;
  }
  async put(a, d) {
    if (typeof a === 'string') this.veri.set(a, structuredClone(d));
    else for (const [k, v] of Object.entries(a)) this.veri.set(k, structuredClone(v));
  }
  async setAlarm(z) { this.alarmZamani = z; }
  async deleteAlarm() { this.alarmZamani = null; }
}

class SahteSoket { constructor() { this.giden = []; } send(v) { this.giden.push(v); } }

function kur() {
  const depo = new SahteDepo();
  const pc = new SahteSoket();
  const role = new Role({ storage: depo, getWebSockets: () => [pc] }, { KOKENLER: 'https://ornek.github.io' });
  const gonderilen = [];
  const yanitlar = new Map(); // endpoint -> durum kodu
  role.pushGonder = async (abone, yuk) => {
    gonderilen.push({ u: abone.endpoint, yuk });
    return yanitlar.get(abone.endpoint) ?? 201;
  };
  return { role, depo, pc, gonderilen, yanitlar };
}

const abone = (n) => ({ u: `https://fcm.googleapis.com/fcm/send/${n}`, p: 'P', a: 'A', c: `c${n}` });

test('VAPID anahtarı bir kez üretilir ve kalıcıdır', async () => {
  const { role } = kur();
  const a = await role.pushAnahtari();
  const b = await role.pushAnahtari();
  assert.equal(a.acik, b.acik);
  assert.equal(a.gizli.kty, 'EC');
});

test('program saklanır, alarm ilk olayın vaktine kurulur; geçersiz abonelik ve olaylar ayıklanır', async () => {
  const { role, depo } = kur();
  const gelecek = Date.now() + 3_600_000;
  await role.pushProgrami({
    t: 'pp',
    a: [abone(1), { u: 'http://acik.example/x', p: 'P', a: 'A' }, { u: 'https://x.example/y' }, null],
    o: [{ id: 'b', z: gelecek + 5000, b: 'B', g: 'ikinci' }, { id: 'a', z: gelecek, b: 'A', g: 'ilk' }, { id: 'x', z: 'yok' }, { z: 1 }],
  });
  assert.equal((await depo.get('abonelikler')).length, 1); // yalnız https ve eksiksiz olan
  assert.deepEqual((await depo.get('olaylar')).map((o) => o.id), ['a', 'b']); // vakte göre sıralı
  assert.equal(depo.alarmZamani, gelecek);
  await role.pushProgrami({ t: 'pp', a: [], o: [] }); // boş program alarmı kaldırır
  assert.equal(depo.alarmZamani, null);
});

test('alarm: vakti gelen olay her aboneliğe bir kez gider, sonraki için alarm yeniden kurulur', async () => {
  const { role, depo, gonderilen } = kur();
  await role.pushAnahtari();
  const simdi = Date.now();
  await role.pushProgrami({
    t: 'pp', a: [abone(1), abone(2)],
    o: [{ id: 'h1:1', z: simdi - 1000, b: 'Fizik', g: 'Lab raporu' }, { id: 'h2:2', z: simdi + 600_000, b: 'Ders', g: 'sonra' }],
  });
  await role.alarm();
  assert.deepEqual(gonderilen.map((g) => [g.u, g.yuk.id, g.yuk.b, g.yuk.g]), [
    ['https://fcm.googleapis.com/fcm/send/1', 'h1:1', 'Fizik', 'Lab raporu'], ['https://fcm.googleapis.com/fcm/send/2', 'h1:1', 'Fizik', 'Lab raporu'],
  ]);
  assert.deepEqual((await depo.get('olaylar')).map((o) => o.id), ['h2:2']);
  assert.ok(depo.alarmZamani > simdi + 500_000);
  // bilgisayar aynı programı yeniden yollarsa (o olay hâlâ listesinde): ikinci kez gitmez
  await role.pushProgrami({ t: 'pp', a: [abone(1), abone(2)], o: [{ id: 'h1:1', z: simdi - 1000, b: 'Fizik', g: 'Lab raporu' }] });
  await role.alarm();
  assert.equal(gonderilen.length, 2);
});

test('çok geç kalmış olay atlanır; 410 yanıtı aboneliği düşürür ve bilgisayara haber verir', async () => {
  const { role, depo, gonderilen, yanitlar, pc } = kur();
  await role.pushAnahtari();
  yanitlar.set('https://fcm.googleapis.com/fcm/send/2', 410);
  const simdi = Date.now();
  await role.pushProgrami({
    t: 'pp', a: [abone(1), abone(2)],
    o: [{ id: 'eski', z: simdi - PUSH_GECIKME_MS - 60_000, b: 'E', g: 'çok eski' }, { id: 'yeni', z: simdi - 5000, b: 'Y', g: 'yeni' }],
  });
  await role.alarm();
  assert.deepEqual(gonderilen.map((g) => g.yuk.id), ['yeni', 'yeni']); // eski hiç gönderilmedi
  assert.deepEqual((await depo.get('abonelikler')).map((a) => a.u), ['https://fcm.googleapis.com/fcm/send/1']);
  assert.deepEqual(pc.giden.map((g) => JSON.parse(g)), [{ t: 'pd', e: 'https://fcm.googleapis.com/fcm/send/2' }]);
});

test('geçici hata (503) bir kez yeniden denenir; ağ hatası da', async () => {
  const { role, gonderilen, yanitlar } = kur();
  await role.pushAnahtari();
  yanitlar.set('https://fcm.googleapis.com/fcm/send/1', 503);
  await role.pushProgrami({ t: 'pp', a: [abone(1)], o: [{ id: 'h:1', z: Date.now() - 100, b: 'B', g: 'G' }] });
  await role.alarm();
  assert.equal(gonderilen.length, 2);
});

test('röle push programını WebSocket çerçevesinden de alır (mesaj → pushProgrami)', async () => {
  const { role, depo } = kur();
  await role.mesaj(null, JSON.stringify({ t: 'pp', a: [abone(1)], o: [{ id: 'k', z: Date.now() + 10_000, b: 'B', g: 'G' }] }));
  assert.equal((await depo.get('abonelikler')).length, 1);
  assert.ok(depo.alarmZamani);
});

test('push adresi: yalnız bilinen servisler, ana makine adı URL ayrıştırıcısından', async () => {
  const { pushAdresiGecerli } = await import('../src/role.js');
  for (const iyi of ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/x',
    'https://web.push.apple.com/Q', 'https://wns2-par02p.notify.windows.com/w/?token=abc']) {
    assert.equal(pushAdresiGecerli(iyi), true, iyi);
  }
  for (const kotu of ['http://fcm.googleapis.com/x', 'https://evil.example.com#.googleapis.com/x',
    'https://evil.example.com?.push.apple.com/x', 'https://evil.example.com\\.push.apple.com/x',
    'https://fcm.googleapis.com@evil.example.com/x', 'https://user@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x',
    'https://storage.googleapis.com/bucket/x', 'https://fcm.googleapis.com.evil.example/x', 'https://127.0.0.1/x', 'ftp://fcm.googleapis.com/x', 'x']) {
    assert.equal(pushAdresiGecerli(kotu), false, kotu);
  }
});

test('röle, bilgisayardan gelen programdaki sahte push adreslerini saklamaz', async () => {
  const { role, depo } = kur();
  await role.pushProgrami({ a: [abone(1), { u: 'https://evil.example.com#.googleapis.com/x', p: 'P', a: 'A', c: 'z' }], o: [] });
  assert.deepEqual((await depo.get('abonelikler')).map((a) => a.c), ['c1']);
});
