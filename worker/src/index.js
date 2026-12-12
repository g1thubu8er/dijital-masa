// Dijital Masa geçidi (Cloudflare Worker + Durable Object, Workers Free planında ücretsiz).
// /_masa/baglan: bilgisayarın WebSocket'i (MASA_SIRRI ile); geri kalan her istek röleden
// bilgisayardaki uzak kapıya gider. Ayrıntı: role.js. Kurulum: README → Telefon.

import { DurableObject } from 'cloudflare:workers';
import { Role } from './role.js';

const BAGLAN = '/_masa/baglan';
const PUSH_ANAHTAR = '/_masa/push/anahtar'; // herkese açık: yalnız VAPID açık anahtarı

async function esitMi(a, b) {
  const kodla = (s) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const [x, y] = await Promise.all([kodla(a), kodla(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}

export class Masa extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.role = new Role(ctx, env);
  }

  async fetch(istek) {
    const yol = new URL(istek.url).pathname;
    if (yol === PUSH_ANAHTAR) {
      const { acik } = await this.role.pushAnahtari();
      return Response.json({ anahtar: acik }, { headers: { 'Cache-Control': 'no-store' } });
    }
    return yol === BAGLAN ? this.role.baglan() : this.role.ilet(istek);
  }

  webSocketMessage(ws, mesaj) {
    return this.role.mesaj(ws, mesaj);
  }

  alarm() {
    return this.role.alarm();
  }

  webSocketClose(ws, kod, neden) {
    this.role.koptu();
    try { ws.close(kod, neden); } catch { /* kapanmış */ }
  }

  webSocketError() {
    this.role.koptu();
  }
}

export default {
  async fetch(istek, env) {
    if (new URL(istek.url).pathname === BAGLAN) {
      if ((istek.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') {
        return new Response('WebSocket bekleniyor', { status: 426 });
      }
      const sir = env.MASA_SIRRI || '';
      if (sir.length < 32 || !(await esitMi(istek.headers.get('Authorization') || '', `Bearer ${sir}`))) {
        return new Response('Yetkisiz', { status: 401 });
      }
    }
    return env.MASA.get(env.MASA.idFromName('masa')).fetch(istek);
  },
};
