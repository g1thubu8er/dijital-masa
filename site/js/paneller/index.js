// Panel kayıt defteri. Her panel modülü şu biçimi taşır:
//   ad, baslik, kat?            kimlik, görünen ad, depo kategorisi (varsa)
//   sayac(klasor) -> string     kartın sağ üst köşesi
//   onizleme(klasor) -> Node    tezgâhtaki kartın gövdesi
//   kur(govde, klasor, ctx)     pencerenin içi; { yik() } döndürür
//     ctx: { ustSag, pencere, yenile(), git(rota), yaziKipi(acik), buyutDugmesi() }

import konular from './konular.js';
import notlar from './notlar.js';
import pdf from './pdf.js';
import gorsel from './gorsel.js';
import ses from './ses.js';
import dosya from './dosya.js';
import hatirlatma from './hatirlatma.js';

export const PANELLER = { konular, notlar, hatirlatma, pdf, gorsel, ses, dosya };
export const PANEL_SIRASI = ['konular', 'notlar', 'hatirlatma', 'pdf', 'gorsel', 'ses', 'dosya'];
