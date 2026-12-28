import test from 'node:test';
import assert from 'node:assert/strict';
import { aralikAl, gunleriSakla, indirilecekAylar, klasorleriIsle } from '../site/js/takvim-yerel.js';

const BUGUN = new Date(2026, 11, 28, 12);
const klasor = {
  id: '0000000a', ad: 'EMT', sinav: '2027-01-06',
  hatirlatmalar: [{ id: 'h1', metin: 'Ödev', zaman: '2026-12-29T17:00', bitti: false }],
  konular: [
    { id: 'k1', ad: 'Gauss', durum: 'bitti', bitis: new Date(2026, 11, 28, 9).toISOString(), tekrar: 0 },
    { id: 'k2', ad: 'Coulomb', durum: 'bitti', bitis: new Date(2026, 11, 20, 9).toISOString(), tekrar: 0 },
    { id: 'k3', ad: 'Ampère', durum: 'yok' },
  ],
};

test('aralık kaysa da saklanan günler okunur; boşalan gün silinir', () => {
  const h = gunleriSakla({}, { bas: '2026-12-01', bit: '2026-12-31', gunler: { '2026-12-28': { not: 'a' }, '2026-12-10': { not: 'b' } } });
  assert.equal(aralikAl(h, '2026-12-02', '2027-01-02').gunler['2026-12-28'].not, 'a');
  gunleriSakla(h, { bas: '2026-12-10', bit: '2026-12-10', gunler: {} });
  assert.equal(h['2026-12-10'], undefined);
});

test('hiç indirilmemiş ay klasörlerden kurulur', () => {
  const v = klasorleriIsle(aralikAl({}, '2026-12-28', '2027-02-07'), [klasor], BUGUN);
  assert.equal(v.gunler['2027-01-06'].sinav[0].klasor, 'EMT');
  assert.equal(v.gunler['2026-12-29'].hatirlatma[0].metin, 'Ödev');
  assert.equal(v.gunler['2026-12-28'].biten[0].konu, 'Gauss');
  assert.deepEqual(v.gunler['2026-12-28'].tekrar.map((x) => [x.konu, x.gecikti]), [['Coulomb', true]]);
  assert.deepEqual(v.gunler['2026-12-29'].tekrar.map((x) => [x.konu, x.gecikti]), [['Gauss', false]]);
});

test('içeriği bilinen klasörün eski ögesi iki kez görünmez, başkasınınki kalır', () => {
  const h = { '2026-12-29': { hatirlatma: [{ kid: '0000000a', id: 'h1', zaman: '2026-12-29T17:00' }, { kid: '0000000b', id: 'z', zaman: '2026-12-29T08:00' }], not: 'n' } };
  const g = klasorleriIsle(aralikAl(h, '2026-12-28', '2026-12-31'), [klasor], BUGUN).gunler['2026-12-29'];
  assert.deepEqual(g.hatirlatma.map((x) => x.id), ['z', 'h1']);
  assert.equal(g.not, 'n');
});

test('indirilecek aylar pazartesi başlar, 42 gündür', () => {
  const a = indirilecekAylar(BUGUN);
  assert.equal(a.length, 8);
  assert.deepEqual(a[1], ['2026-11-30', '2027-01-10']);
});
