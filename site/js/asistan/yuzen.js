// Ana ekran dışındaki görünümlerde (grup, klasör, takvim…) küçük, köşede duran asistan küresi: asistan bir yeri
// açınca ya da kullanıcı gezinince konuşma kesilmesin, küreye yine dokunulabilsin. Durum cekirdek.js'de ortak.

import { el } from '../ortak.js';
import { asistanArayuzu } from './arayuz.js';

let kok = null;
let arayuz = null;

/** goster: ana ekran dışında mı. Gereksiz yeniden kurmaz. */
export function yuzenAyarla(goster) {
  if (goster && !kok) {
    arayuz = asistanArayuzu({ kucuk: true });
    kok = el('div', { class: 'as-yuzen' }, arayuz.sahne, arayuz.panel);
    document.body.append(kok);
    arayuz.baslat();
  } else if (!goster && kok) {
    arayuz.yik();
    kok.remove();
    kok = null;
    arayuz = null;
  }
}
