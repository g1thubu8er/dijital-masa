# Telefon ve bilgisayar arasında çalışma

Bu depo iki yönlüdür: telefondan burada değişiklik yapılabilir, bilgisayar da kendi sürümünü buraya yollar.

- **Telefondan (Claude uygulaması):** önce `git pull`, sonra değişiklik `site/` içinde, gönderim `main`'e. Arayüz değiştiyse
  `site/sw.js` içindeki `ONBELLEK` numarası artırılmalı. Gönderim uygulamayı kendiliğinden yayınlar.
- **Bilgisayarda alma:** `dagit/telefondan-al.sh` (üç yollu birleştirir, iki tarafı da korur).
- **Bilgisayardan gönderme:** `dagit/yayin-deposu.sh --gonder "mesaj"` (alınmamış telefon değişikliği varsa durur).

28 Aralık 2026: aşağıdaki telefon değişiklikleri bilgisayardaki sürümle (Atlas, pencere biçiminde paneller, kalemle not)
birleştirildi; bu depo artık ikisini birden içerir. Paneller `.panel-pencere` içinde açılır, eski `.panel` sınıfı yoktur.

## Telefonda yapılanlar (28 Aralık 2026)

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

## Android uygulamasında (APK) kalan iş

Web katmanı aramayı, SMS'i ve WhatsApp'ı numara ve metin hazır halde açar; son dokunuş kullanıcıdadır. Aşağıdakiler yalnız
APK'nın kaynağında (bilgisayarda) yapılabilir ve aynı imza anahtarıyla derlenmelidir:

- `READ_CONTACTS`: rehberdeki adı numaraya çevirme (Android WebView'da tarayıcının rehber seçicisi yoktur)
- `CALL_PHONE`: onaydan sonra aramayı doğrudan başlatma
- `NotificationListenerService` + `RemoteInput`: gelen WhatsApp/SMS bildirimini okuma ve bildirimden yanıtlama
- `AndroidKomut`: arka planda dinlerken "Ahmet'i ara" gibi komutları tanıma (`ALAN_RE` / `EYLEM_RE` bunları içermiyor)
