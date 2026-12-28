// Sesli onayın (evet/hayır) çözülmesi: saf işlev, tarayıcı gerektirmez (tests/onay.test.mjs).

import { sade } from './komutlar.js';

// Onay sözleri: tezgah/asistan/niyet.py evet_hayir ile aynı kurallar (ikisi birlikte değişmeli).
const EVET = /\b(evet|onay|onayla\w*|onayliyor\w*|tamam|olur|elbette|eminim|yolla|yap|sil|devam|kabul|tabi|tabii|aynen|uygula|ac|kapat|baslat|peki|dogru|he|gonder|calistir|\w{2,}[ae]bilirsin(?:iz)?)\b/;
const KESIN_EVET = /\b(evet|onayli?y?or\w*|onayla|kabul)\b/;
const HAYIR = /\b(hayir|reddet\w*|iptal|vazgec\w*|yapma|olmaz|istemiyor\w*|istemem|dur|durdur|yok|olmasin|sakin|degil)\b/;
const OLUMSUZ_CEKIM = /\b\w{2,}m(?:[iu]yor\w*|[ae](?:z\w*|m|yiz|yin(?:iz)?|yalim|yelim|sin(?:lar|ler)?|d[iu]\w*|m[iu]s\w*|y[ae]ca[kg]\w*|yece[kg]\w*))\b/;
const OLUMSUZ_EMIR = /\b(\w{2,}m[ae])\b(?!\s+(?:islem|komut|istek|istegi|onay|eylem|yap|baslat|et\b))/g;
const EMIR_DEGIL = new Set(['kelime', 'resme', 'deneme', 'mahkeme', 'tamame', 'uygulama']);
const ONAY_SORU = /\b(ne|neyi|neden|nicin|niye|nasil|hangi\w*|kim\w*|bekle\w*)\b|\bm[iu](?:y[iu]m|s[iu]n|y[iu]z)?$/;

/**
 * "evet/onayla/tamam" → true; "hayır/reddet/iptal/vazgeç" → false; anlaşılmadıysa null. Olumsuzluk her zaman kazanır:
 * "onay vermiyorum", "kabul etmiyorum", "devam etme" onay sayılmaz.
 */
export function evetHayir(metin) {
  const n = sade(String(metin || '')).replace(/\btamam\w*/g, 'tamam');
  if (!n) return null;
  const olumlu = n.replaceAll('tamam', ''); // "tamam" olumsuz çekim (-mam) sanılmasın
  if (HAYIR.test(n) || OLUMSUZ_CEKIM.test(olumlu)) return false;
  if ([...olumlu.matchAll(OLUMSUZ_EMIR)].some((e) => !EMIR_DEGIL.has(e[1]))) return false;
  if (ONAY_SORU.test(n)) return null;
  if (n.split(' ').length > 8 && !KESIN_EVET.test(n)) return null; // uzun cümledeki "yap/tamam" onay değil, konuşmadır
  return EVET.test(n) ? true : null;
}
