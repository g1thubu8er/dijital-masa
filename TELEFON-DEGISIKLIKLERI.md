# Telefon değişiklikleri (28 Aralık 2026)

Bu değişiklikler doğrudan bu depoda yapıldı. Depo normalde bilgisayardaki asıl projeden `dagit/yayin-deposu.sh`
ile üretilir. **Bu betiği yeniden çalıştırmadan önce** buradaki değişiklikleri asıl projeye alın; yoksa silinirler.

## Bilgisayara alma

```sh
git clone https://github.com/g1thubu8er/dijital-masa   # ya da: git pull
git diff 414e38a -- site > telefon.patch                # 414e38a: değişikliklerden önceki son yayın
```

Yamayı asıl projede arayüzün bulunduğu klasöre `git apply --3way` (klasör farklıysa `-p` / `--directory`) ile uygulayın.
Asistanın Atlas adı ve bilgisayarda yapılan öteki işler bu depoda henüz yoktur; çakışmada ikisini de koruyun.

## Neler değişti

| Konu | Dosyalar |
| --- | --- |
| Telefon yerleşimi (en çok 640 px) | `site/css/telefon-arayuz.css`, `site/index.html`, `js/izgara.js`, `js/gorunumler/{ana,panel}.js` |
| Konu satırı menüsü, taşıma | `js/paneller/konular.js` |
| Başlıkta görünen "false" yazısı | `js/paneller/{dosya,gorsel}.js` |
| Bilgisayar kapalıyken kart ve takvim | `js/takvim-yerel.js`, `js/api.js`, `js/yerel.js`, `js/esitle.js`, `js/uygulama.js`, `sw.js` |
| Yeni sürümün telefona tek açılışta gelmesi (arayüz değişince `ONBELLEK` numarası artırılmalı) | `sw.js`, `js/uygulama.js` |
| Çevrimdışı ajandada not/görev kaybı | `js/kuyruk.js` |
| Asistanın telefon araçları | `js/asistan/{telefon-ek,telefon-araclari,telefon-envanteri}.js` (yeni), `cekirdek.js` ve `gorunumler/ana.js` içinde kanca |

Testler: `node --test test/*.test.mjs worker/test/*.test.mjs`

## Bilgisayardaki asistan (Atlas) güncellemesi

Asistan dosyalarında **bilgisayardaki sürüm esastır**; bu depodaki eski halleri onun üstüne yazmayın. Telefon eki
ayrı dosyalarda durur (`js/asistan/telefon-*.js`), birleştirirken yalnız şunlar gerekir:

1. `cekirdek.js`: `telefonKomutu` içe aktarımı ve `yerelDene` başındaki iki satır. Çakışırsa bilgisayardaki dosyayı alıp
   bu satırları yeniden ekleyin; `yerelDene` yeniden adlandırıldıysa metnin modele gitmeden önce geçtiği yere koyun.
2. `gorunumler/ana.js` ve `asistan/yuzen.js`: `telefonEkle(...)` çağrıları.
3. `arayuz.js` hiç değiştirilmedi: bilgisayardaki olduğu gibi kalır.

Kontrol: bilgisayar kapalıyken telefonda sohbete "Ahmet'i ara" yazınca arama penceresi açılmalı.

## Android uygulamasında (APK) kalan iş

Web katmanı aramayı, SMS'i ve WhatsApp'ı numara ve metin hazır halde açar; son dokunuş kullanıcıdadır. Aşağıdakiler yalnız
APK'nın kaynağında (bilgisayarda) yapılabilir ve aynı imza anahtarıyla derlenmelidir:

- `READ_CONTACTS`: rehberdeki adı numaraya çevirme (Android WebView'da tarayıcının rehber seçicisi yoktur)
- `CALL_PHONE`: onaydan sonra aramayı doğrudan başlatma
- `NotificationListenerService` + `RemoteInput`: gelen WhatsApp/SMS bildirimini okuma ve bildirimden yanıtlama
- `AndroidKomut`: arka planda dinlerken "Ahmet'i ara" gibi komutları tanıma (`ALAN_RE` / `EYLEM_RE` bunları içermiyor)
