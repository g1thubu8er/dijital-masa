// Özellik kataloğu verisi (klasik betik: dosya olarak açıldığında da çalışsın diye modül değil).
// emek ve dikkat: 1 düşük, 2 orta, 3 yüksek.
// dikkat = uygulamaya eklendiğinde ekranda yarattığı yük (amaç: düşük tutmak).

const KATEGORILER = [
  ['ilerleme', 'İlerleme'],
  ['odak', 'Odak'],
  ['hatirlatma', 'Hatırlatma'],
  ['icerik', 'İçerik'],
  ['duzen', 'Düzen ve güvenlik'],
  ['gorunum', 'Görünüm'],
  ['telefon', 'Telefon'],
  ['yardimci', 'Yardımcı'],
];

const OZELLIKLER = [
  // ---------------------------------------------------------------- ilerleme
  {
    no: 1, kat: 'ilerleme', ad: 'Üç durumlu konu', onerilen: true, kurulu: true, emek: 1, dikkat: 1,
    ozet: 'Konu yalnız bitti/bitmedi değil: başlanmadı, çalışılıyor, bitti.',
    neden: '“Bitti” ile “hiç açmadım” arasındaki konular en çok unutulanlardır. Yarım kalanları ayrı görmek, ertesi gün nereden devam edeceğini söyler.',
    nasil: 'Kutucuğa bir kez basınca yarım dolu kare, iki kez basınca dolu kare. Yüzde hesabında yarım konu yarım sayılır.',
  },
  {
    no: 2, kat: 'ilerleme', ad: 'Sınav geri sayımı', onerilen: true, kurulu: true, emek: 1, dikkat: 1,
    ozet: 'Klasöre sınav tarihi eklenir; kare üzerinde kalan gün görünür.',
    neden: 'Kalan konu sayısı tek başına baskı kurmaz; kalan günle birlikte okununca öncelik kendiliğinden belirir.',
    nasil: 'Klasörü eklerken ya da düzenlerken tarih seçilir. Karede “Sınava 18 gün”, son hafta kalın; klasör başlığında da görünür.',
  },
  {
    no: 3, kat: 'ilerleme', ad: 'Tempo çizgisi', onerilen: false, emek: 2, dikkat: 1,
    ozet: 'Biten konuların zamana göre çizgisi ve sınava yetişmek için gereken tempo.',
    neden: 'Konuların bitiş zamanı zaten kaydediliyor; tek ince çizgi “yetişiyor muyum” sorusunu sayısız tablodan daha iyi yanıtlar.',
    nasil: 'Konular panelinde yüzdenin altında 1 piksellik beyaz çizgi ve kesikli gri hedef çizgisi.',
  },
  {
    no: 4, kat: 'ilerleme', ad: 'Ünite başlıkları', onerilen: false, emek: 2, dikkat: 1,
    ozet: 'Konular hafta ya da ünite başlıkları altında toplanır, katlanabilir.',
    neden: 'Uzun müfredatta düz liste kaybolur; başlık başına küçük ilerleme sayısı hangi ünitenin geride kaldığını gösterir.',
    nasil: '“# 3. Hafta” diye yazılan satır başlık olur. Başlığın yanında “4/6”.',
  },
  {
    no: 5, kat: 'ilerleme', ad: 'Konu ağırlığı', onerilen: false, emek: 1, dikkat: 2,
    ozet: 'Her konuya 1–3 arası zorluk; ilerleme ağırlıklı hesaplanır.',
    neden: 'Laplace dönüşümü ile tanım konusu aynı ağırlıkta değildir; yüzde gerçeği daha dürüst gösterir.',
    nasil: 'Konu satırında üç küçük kare; dolu kare sayısı ağırlık.',
  },
  {
    no: 6, kat: 'ilerleme', ad: 'Konuya bağlantı', kurulu: true, emek: 2, dikkat: 1,
    ozet: 'Bir konuya PDF sayfası, not, görsel ya da ses kaydı bağlanır.',
    neden: 'Konuyu tekrar ederken kaynağı aramak dikkati dağıtır; bağlantı tek tıkla doğru sayfayı açar.',
    nasil: 'Konu satırında küçük ataş; tıklayınca bağlı PDF sayfası, not, görsel ya da ses kaydı seçilir. Bağlı öğeye tıklamak paneli o yerde açar.',
  },

  // -------------------------------------------------------------------- odak
  {
    no: 7, kat: 'odak', ad: 'Odak zamanlayıcı', onerilen: true, kurulu: true, emek: 2, dikkat: 1,
    ozet: 'Bir konu seçilir, ekran kararır, ortadaki kare süre bitene kadar küçülür.',
    neden: 'Çalışırken başka hiçbir şey görmemek dikkat dağınıklığına karşı en güçlü araçtır; süre de klasöre yazılır.',
    nasil: 'Konu satırındaki kare simgesi ya da Konular’daki “Odaklan” (sıradaki konu). 25 / 50 dakika; Boşluk duraklatır, Esc bitirir. Süre konuya yazılır, başlanmamış konu yarıma geçer.',
  },
  {
    no: 8, kat: 'odak', ad: 'Çalışma ısı haritası', onerilen: false, emek: 2, dikkat: 1,
    ozet: 'Son 12 haftanın her günü bir kare; çalışılan süre griden beyaza.',
    neden: 'Kare dili uygulamanın kendi dili; düzenliliği tek bakışta gösterir ve renk gerektirmez.',
    nasil: 'Klasörün altında 7×12 küçük kare. Odak zamanlayıcı ve konu işaretlemeleri besler.',
  },
  {
    no: 9, kat: 'odak', ad: '“Şimdi” kipi', kurulu: true, emek: 1, dikkat: 1,
    ozet: 'Ana ekran yerine tek bir cümle: en yakın sınavın sıradaki konusu.',
    neden: 'Ne çalışacağına karar vermek de dikkat harcar. Karar uygulamada verilmiş olarak gelir.',
    nasil: 'Ana ekranda Boşluk tuşu ya da “Şimdi” düğmesi: en yakın sınavın sıradaki konusu tek cümleyle gelir; Enter konuyu açar. Sınav yoksa boş zaman önerilir.',
  },
  {
    no: 10, kat: 'odak', ad: 'Tam ekran okuma', onerilen: false, emek: 1, dikkat: 1,
    ozet: 'PDF ve notlar başlık çubuğu olmadan, kenarsız açılır.',
    neden: 'Okurken geri düğmesi ve sayaç bile görünmesin; Esc her şeyi geri getirir.',
    nasil: 'F tuşu. Fare kenara gidince ince başlık belirir.',
  },

  // -------------------------------------------------------------- hatırlatma
  {
    no: 11, kat: 'hatirlatma', ad: 'Hatırlatıcılar', onerilen: true, kurulu: true, emek: 2, dikkat: 2,
    ozet: 'Klasöre tarihli/saatli hatırlatma; vakti gelince masaüstü bildirimi.',
    neden: 'Ödev teslimi, İFTAM toplantısı, proje adımı… Klasörle birlikte durduğunda bağlamıyla hatırlanır.',
    nasil: 'Klasörde yedinci kart “Hatırlatmalar”. Bildirimi sunucu gönderir (notify-send), pencere kapalıyken de.',
  },
  {
    no: 12, kat: 'hatirlatma', ad: 'Aralıklı tekrar', onerilen: true, kurulu: true, emek: 2, dikkat: 1,
    ozet: 'Biten konu 1, 3, 7 ve 21 gün sonra “tekrar” olarak geri gelir.',
    neden: 'Görsel panosunun “yeniden karşına getir” fikrinin konulara uygulanması; bitirdiğin şeyi unutmamanın en verimli yolu.',
    nasil: 'Tekrarı gelen konuda “Tekrar ettim” düğmesi; Konular’da “Tekrar” süzgeci, ana ekranda “2 tekrar”.',
  },
  {
    no: 13, kat: 'hatirlatma', ad: 'Günün özeti', onerilen: false, kurulu: true, emek: 1, dikkat: 2,
    ozet: 'Günün ilk açılışında tek kart: bugünün hatırlatmaları, tekrarları, yaklaşan sınavlar.',
    neden: 'Sabah her klasörü tek tek açmadan günün işini görürsün; kart kapanınca bir daha çıkmaz.',
    nasil: 'Ana ekranın üstünde ince beyaz şerit; tıklayınca yakınlaşarak açılır.',
  },
  {
    no: 14, kat: 'hatirlatma', ad: 'Takvime aktarma', kurulu: true, emek: 1, dikkat: 1,
    ozet: 'Sınav tarihleri ve hatırlatmalar .ics olarak Google Takvim’e.',
    neden: 'Telefon zaten takvimi gösteriyor; Dijital Masa’yı telefona taşımadan hatırlatmalar cebe gelir.',
    nasil: 'Takvim başlığındaki “Takvime aktar” düğmesi gizli bir .ics adresi verir; Google Takvim’e “URL’den ekle” ile abone olunur. Adres istenince yenilenir. Yinelenen hatırlatmalar RRULE olarak gider.',
  },

  // ------------------------------------------------------------------ içerik
  {
    no: 15, kat: 'icerik', ad: 'Genel arama', onerilen: false, kurulu: true, emek: 2, dikkat: 1,
    ozet: 'Ctrl+K: klasör, grup, konu, not, hatırlatma ve dosya adlarında arama; etiketle süzme.',
    neden: 'Klasör sayısı arttıkça “o formül hangi nottaydı” sorusu zaman yer. Arama, düzen kurma yükünü kaldırır.',
    nasil: 'Ortada tek satır; sonuçlar yazdıkça düşer, Türkçe harfsiz de bulur. #not, #konu, #belge yazarak daraltılır. PDF’in içindeki metin ayrı özellik olarak aşağıda (PDF içinde arama).',
  },
  {
    no: 16, kat: 'icerik', ad: 'Formüllü notlar', kurulu: true, emek: 2, dikkat: 1,
    ozet: 'Notlarda Markdown ve $L\\{f\\}$ gibi LaTeX formüller düzgün görünür.',
    neden: 'Mühendislik notlarının yarısı formül; düz metinde okunmaz.',
    nasil: 'Yazarken düz metin; odak not dışına çıkınca biçimli görünüm (başlık, liste, kalın, bağlantı, $…$ ve $$…$$ formüller). KaTeX bilgisayarda yerel durur, internet gerekmez; biçimli görünüme tıklayınca not yeniden düzenlenir.',
  },
  {
    no: 17, kat: 'icerik', ad: 'PDF’te kaldığın yer', kurulu: true, emek: 3, dikkat: 1,
    ozet: 'Her PDF son okunan sayfadan açılır; sayfaya yer imi konabilir.',
    neden: 'Uzun ders kitabında sayfa aramak her oturumun ilk beş dakikasını yer.',
    nasil: 'Yerleşik okuyucu pdf.js ile değişti: sayfa/yakınlaştırma/arama çubuğu, yer imleri. Son sayfa 1 sn içinde kaydedilir (telefon ve bilgisayar ortak); listede “s. 34 / 120”, açınca o sayfadan devam.',
  },
  {
    no: 18, kat: 'icerik', ad: 'Ses kaydını yazıya dökme', onerilen: false, emek: 3, dikkat: 1,
    ozet: 'Kayıtlar yerel Whisper ile metne çevrilir, aranabilir olur.',
    neden: 'Ders anlatımını dinlemek uzun; metni taramak hızlı. İnternete hiçbir şey gitmez.',
    nasil: 'Kayıt satırında “Yazıya dök”; metin kaydın altında katlanır, zaman damgalı.',
  },
  {
    no: 19, kat: 'icerik', ad: 'Gelen kutusu', onerilen: false, emek: 2, dikkat: 1,
    ozet: 'Kısayolla panodaki metin/görsel/dosya tek bir “Gelen” klasörüne düşer; sonra yerine taşınır.',
    neden: 'Yakalamak ile düzenlemek ayrı işler; çalışırken düzenlemeye kalkmak odağı böler.',
    nasil: 'Sistem kısayolu (Super+T). Ana ekranda kesikli çerçeveli tek kare.',
  },
  {
    no: 20, kat: 'icerik', ad: 'Görsele not', kurulu: true, emek: 1, dikkat: 1,
    ozet: 'Panodaki görsele kısa açıklama ve etiket.',
    neden: 'Tahta fotoğrafı üç hafta sonra bağlamsız kalır; tek satır not onu yeniden anlamlı kılar.',
    nasil: 'Işık kutusunda görselin altında tek satır yazı alanı; yazdıkça kaydedilir, panodaki görsellerde de görünür.',
  },

  // ------------------------------------------------------- düzen ve güvenlik
  {
    no: 21, kat: 'duzen', ad: 'Arşiv ve dönemler', onerilen: false, emek: 1, dikkat: 1,
    ozet: 'Biten dönemin dersleri arşive kalkar; ana ekranda yalnız güncel olanlar.',
    neden: 'Az öğe az dikkat demek. Geçen dönemin dersleri silinmez ama göz önünde de durmaz.',
    nasil: 'Kare menüsünde “Arşivle”. Ana ekranın altında küçük “Arşiv (8)”.',
  },
  {
    no: 22, kat: 'duzen', ad: 'Otomatik yedek', onerilen: true, kurulu: true, emek: 1, dikkat: 1,
    ozet: 'Günde bir kez depo tek bir .tar.gz olarak /mnt/veri/tezgah-yedek’e yazılır.',
    neden: 'Ders notları ve kayıtlar bir kez kaybolursa geri gelmez; kök disk de neredeyse dolu.',
    nasil: 'Sunucu açıkken saatte bir bakar, son yedek 20 saatten eskiyse alır; son 7 yedek tutulur, .cop girmez. Elle: tezgah yedekle.',
  },
  {
    no: 23, kat: 'duzen', ad: 'Çöpten geri alma', onerilen: false, kurulu: true, emek: 1, dikkat: 1,
    ozet: '.cop dizinindekileri uygulamadan görüp geri yükleme.',
    neden: 'Silinenler zaten kalıcı silinmiyor; geri almak dosya yöneticisine gitmeden olmalı.',
    nasil: 'Ana ekranın sağ üstündeki “Silinenler (.cop)” düğmesinden tek tıkla geri yüklenir; 30 günden eskiler sorulup temizlenebilir.',
  },
  {
    no: 24, kat: 'duzen', ad: 'Telefondan okuma', onerilen: false, kurulu: true, emek: 3, dikkat: 2,
    ozet: 'Telefon uygulaması: okuma ve yazma, çevrimdışı çalışır, bilgisayara röle üzerinden bağlanır.',
    neden: 'Yolda konu listesine bakmak, not almak ve dosya yakalamak. Bilgisayar kapalı ya da uyuyorsa da uygulama kayıtlı veriyle açılır.',
    nasil: 'Değişiklikler çevrimdışıyken telefonda kuyruğa girer, bilgisayar açılınca eşitlenir. Eşleştirme kodu ve cihaz anahtarı zorunlu.',
  },
  {
    no: 25, kat: 'duzen', ad: 'Klasör raporu', onerilen: false, emek: 2, dikkat: 1,
    ozet: 'Bir klasörün konu listesi, ilerlemesi ve notları tek PDF olarak.',
    neden: 'Hocaya, ekibe ya da İFTAM’a durum göstermek; ekran görüntüsünden düzgün.',
    nasil: 'Klasör menüsünde “Rapor al”; siyah-beyaz, yazdırmaya uygun.',
  },

  // ---------------------------------------------------------------- görünüm
  {
    no: 26, kat: 'gorunum', ad: 'Klavye haritası', onerilen: false, emek: 1, dikkat: 1,
    ozet: '1–6 panelleri açar, N yeni not, R kayıt, ? kısayol listesi.',
    neden: 'Fareye uzanmamak akışı bozmaz; harita yalnız ? ile görünür.',
    nasil: 'Tam ekran siyah, iki sütun tuş listesi.',
  },
  {
    no: 27, kat: 'gorunum', ad: 'Yoğunluk ayarı', onerilen: false, emek: 1, dikkat: 1,
    ozet: 'Ferah ya da sıkı; yazı boyutu tek ayarla.',
    neden: '1080p dizüstü ile 1440p OLED ekranda aynı yoğunluk iyi durmaz.',
    nasil: 'Ana ekran depo düğmesinin yanında tek seçici.',
  },
  {
    no: 28, kat: 'gorunum', ad: 'Ters zemin', onerilen: false, emek: 1, dikkat: 1,
    ozet: 'Ana ekran beyaz, klasörler siyah: seviyelerin renkleri yer değiştirir.',
    neden: 'Gündüz parlak ortamda beyaz ana ekran daha rahat; OLED ekranda siyah daha korunaklı.',
    nasil: 'Tek anahtar; gradyan geçişleri kendiliğinden ters akar.',
  },
  {
    no: 29, kat: 'gorunum', ad: 'Geçiş hızı', onerilen: false, emek: 1, dikkat: 1,
    ozet: 'Yakınlaşma geçişi yavaş, normal, hızlı ya da kapalı.',
    neden: 'İlk günlerde keyif veren hareket, yüzüncü açılışta beklemeye dönüşebilir.',
    nasil: 'Sistem “hareketi azalt” ayarına zaten uyuyor; buna ek elle seçim.',
  },
  {
    no: 30, kat: 'gorunum', ad: 'Klasör kapağı', onerilen: false, emek: 1, dikkat: 2,
    ozet: 'Kareye isteğe bağlı gri tonlu kapak görseli.',
    neden: 'Çok klasörde adı okumadan tanımak; ama renk yok, yalnız gri ton.',
    nasil: 'Görsellerden biri “kapak yap” ile kareye düşük opaklıkta yerleşir.',
  },
  // ------------------------------------------------------------ telefon
  {
    no: 31, kat: 'telefon', ad: 'Hızlı yakalama', kurulu: true, emek: 1, dikkat: 1,
    ozet: 'Telefonda tek dokunuşla fotoğraf çek ya da ses kaydet; doğrudan klasörün ilgili bölümüne girsin.',
    neden: 'Tahta ya da defter sayfasını çekmek için önce galeriden seçmek, yakalamanın en sık atlanan adımıdır. Çevrimdışı kuyruk zaten var: bilgisayar uyuyorsa da kayıt kaybolmaz.',
    nasil: 'Telefonda klasör ekranının altında “Fotoğraf” ve “Ses” düğmeleri durur: Fotoğraf kamerayı açar ve çekileni Görseller’e yükler, Ses panelini açıp kaydı hemen başlatır. Görseller panelinde de “Çek” var. Bilgisayar kapalıysa kuyruğa girer, açılınca eşitlenir.',
  },
  {
    no: 32, kat: 'telefon', ad: 'Paylaş menüsünden ekleme', kurulu: true, emek: 3, dikkat: 1,
    ozet: 'WhatsApp’taki PDF ya da görseli telefonun paylaş menüsünden “Dijital Masa”ya gönder.',
    neden: 'Ders notları ve slaytlar çoğunlukla sohbetlerden gelir; indirip yeniden yüklemek yerine tek adımda eklenmeli.',
    nasil: 'Uygulama telefona (yeniden) kurulunca paylaş menüsünde “Dijital Masa” görünür. Gelen PDF/görsel/ses Gelen kutusu’na düşer, klasörü seçip “Ekle” denir; internet olmasa da kaybolmaz.',
  },
  {
    no: 33, kat: 'telefon', ad: 'Telefona bildirim', kurulu: true, emek: 3, dikkat: 2,
    ozet: 'Hatırlatmalar bilgisayardaki masaüstü bildirimine ek olarak telefona da gelir.',
    neden: 'Bildirim bugün yalnızca bilgisayar açıkken ve başındayken işe yarıyor; ders arasında çoğu insan telefona bakar.',
    nasil: 'Telefonda Takvim başlığındaki “Bildirim” düğmesi izin ister ve abone olur. Bilgisayar kapalıyken de gelebilsin diye hatırlatma metni ve vakti röleye (Cloudflare) bırakılır; röle vakti gelince Web Push yollar. “Deneme bildirimi” düğmesi var.',
  },
  {
    no: 34, kat: 'telefon', ad: 'QR ile eşleştirme', emek: 1, dikkat: 1,
    ozet: 'Telefonu eşleştirirken kodu yazmak yerine bilgisayardaki QR’yi okut.',
    neden: 'Eşleştirme kodu uzun ve tek kullanımlık; yeni telefon ya da yeniden eşleşmede yazım hatası bıktırır.',
    nasil: 'Bilgisayardaki eşleştirme penceresi kodu QR olarak da çizer; telefon kamerayla okuyunca adres ve kod kendiliğinden dolar.',
  },
  {
    no: 35, kat: 'telefon', ad: 'Uygulama kısayolları', emek: 1, dikkat: 1,
    ozet: 'Ana ekran simgesine uzun basınca “Yeni not”, “Ara” ve “Odaklan” kısayolları çıkar.',
    neden: 'En sık işler (not al, bir şey bul, çalışmaya başla) iki seviye gezinmeden tek dokunuşa iner.',
    nasil: 'Manifest’e kısayol listesi eklenir; adresler uygulamanın mevcut rotalarına gider. “Yeni not” son açılan klasörün Notlar paneline açar.',
  },
  {
    no: 36, kat: 'telefon', ad: 'Telefon kilidi', emek: 2, dikkat: 1,
    ozet: 'Uygulama açılırken parmak izi ya da ekran kilidi sorulur.',
    neden: 'Telefonda notlar, PDF’ler ve eşleştirme anahtarı durur; telefon başkasının eline geçerse uygulamanın kendi başına açılmaması gerekir.',
    nasil: 'WebAuthn ile cihaz doğrulaması; ayarlarda aç/kapa. Uygulama arka plandan dönünce belirli bir süre sonra yeniden sorar.',
  },
  // ------------------------------------------------------------ içerik
  {
    no: 37, kat: 'icerik', ad: 'Bağlantı kartı', emek: 2, dikkat: 1,
    ozet: 'Klasöre web sayfası adresi kaydedilir; başlığı ve okunabilir metni de saklanır.',
    neden: 'Ders için bulunan makale ya da duyuru sekmelerde kaybolur; sayfa kaldırılsa bile metin elde kalır.',
    nasil: 'Klasörde sekizinci kart: adres yapıştırılınca sunucu sayfayı çekip başlık ve metni Markdown olarak depoya yazar.',
  },
  {
    no: 38, kat: 'icerik', ad: 'Not şablonları', kurulu: true, emek: 1, dikkat: 1,
    ozet: 'Yeni not boş sayfa yerine seçilen iskeletle açılır: ders notu, soru-cevap, Cornell, okuma özeti.',
    neden: 'Boş sayfa notu başlatmayı zorlaştırır; iskelet aynı dersin notlarının aynı düzende olmasını da sağlar, aramayı kolaylaştırır.',
    nasil: '“Not” düğmesinin yanında şablon seçici (boş, ders notu, soru-cevap, Cornell, okuma özeti). Şablonlar depodaki .sablonlar klasöründe düz metindir; düzenlenebilir, yenisi eklenebilir.',
  },
  {
    no: 39, kat: 'icerik', ad: 'Soru kartları', kurulu: true, emek: 3, dikkat: 1,
    ozet: 'Notta “soru :: cevap” yazılan satır çalışma kartı olur; kartlar aralıklı tekrarla geri gelir.',
    neden: 'Konu tekrarı “bu konuyu gördüm mü” sorusunu yanıtlar; sınavdan önce işe yarayan ise “cevabı hatırlıyor muyum”u ölçmektir. Aralıklı tekrar mantığı zaten var.',
    nasil: 'Notlar panelinde “Kartlar” düğmesi: önce soru, dokununca ya da Boşluk ile cevap, sonra “Bildim / Bilemedim”. Bilinen kart 1, 3, 7, 21 günlük aralıkla yeniden gelir.',
  },
  {
    no: 40, kat: 'icerik', ad: 'Çizim notu', emek: 3, dikkat: 1,
    ozet: 'Parmak ya da kalemle çizilen tek sayfalık not: formül, şema, grafik.',
    neden: 'Devre şeması ve grafik klavyeyle yazılmaz; fotoğraf çekmek ise sonradan düzenlenemez.',
    nasil: 'Notlar panelinde “Çizim”: siyah zeminde beyaz çizgi, SVG olarak kaydedilir. Telefonda da çalışır, çevrimdışı kuyruğa girer.',
  },
  {
    no: 41, kat: 'icerik', ad: 'PDF içinde arama', kurulu: true, emek: 2, dikkat: 1,
    ozet: 'Ctrl+K araması PDF’lerin içindeki metni de bulur.',
    neden: 'Genel arama bugün dosya adlarını ve yazılmış notları tarıyor; slaytta ya da ders kitabında geçen terim bulunamıyor.',
    nasil: 'Sunucu PDF’leri arka planda pdftotext ile sayfa sayfa metne çevirir ve önbelleğe alır (taranmış PDF’lerde metin olmadığı belirtilir). Ctrl+K sonuçlarında “PDF s.12” rozeti, eşleşen satır ve vurgu görünür; seçince okuyucu o sayfada açılır. Bilgisayar kapalıyken çalışmaz.',
  },
  // ------------------------------------------------------------ ilerleme
  {
    no: 42, kat: 'ilerleme', ad: 'Ödev ve teslimler', siradaki: true, emek: 2, dikkat: 1,
    ozet: 'Klasöre birden fazla tarihli ödev eklenir; takvimde ve klasör karesinde görünür.',
    neden: 'Sınav tarihi klasör başına tek; ödev, proje teslimi ve laboratuvar raporu gibi küçük tarihler arada kayboluyor.',
    nasil: 'Konular panelinde “Teslim” satırı: ad ve tarih. Takvimde sınavın yanında çıkar; kare üzerindeki sayaç en yakın tarihi gösterir.',
  },
  // ------------------------------------------------------------ hatırlatma
  {
    no: 43, kat: 'hatirlatma', ad: 'Yinelenen hatırlatma', kurulu: true, emek: 1, dikkat: 1,
    ozet: 'Hatırlatma her gün, her hafta ya da seçilen günlerde kendini yeniler.',
    neden: 'Haftalık laboratuvar raporu ya da pazartesi tekrarı gibi düzenli işler için aynı hatırlatmayı her seferinde yeniden kurmak gerekiyor.',
    nasil: 'Hatırlatma kurarken “Tekrar”: bir kez, her gün, hafta içi, her hafta. Bildirim gidince sunucu sıradaki vakte geçer (bilgisayar günlerce kapalı kaldıysa tek bildirim). Kutuyu işaretlemek bu seferi geçer; takvim bütün vakitleri gösterir.',
  },
  {
    no: 44, kat: 'hatirlatma', ad: 'Sessiz saatler', emek: 1, dikkat: 1,
    ozet: 'Seçilen saatlerde (örneğin 23:00–07:00) bildirim gitmez, sabaha ertelenir.',
    neden: 'Gece geç bildirim uykuyu böler; kaçırılan hatırlatma ise sabah ilk iş görünür.',
    nasil: 'Ayarlarda iki saat seçilir. Görevci o aralıktaki hatırlatmaları bekletir, aralık bitince tek seferde gönderir.',
  },
  // ------------------------------------------------------------ odak
  {
    no: 45, kat: 'odak', ad: 'Odakta bildirimleri sustur', emek: 1, dikkat: 1,
    ozet: 'Odak zamanlayıcı çalışırken GNOME “Rahatsız etme” otomatik açılır, bitince eski haline döner.',
    neden: 'Odak ekranı dikkati toplar ama araya giren mesaj balonu hepsini bozar.',
    nasil: 'Başlarken bildirim bantları kapatılır, bitirme ya da Esc ile geri yüklenir; uygulama çökerse sunucu açılışta eski değeri onarır. Yalnız bilgisayarda çalışır.',
  },
  {
    no: 46, kat: 'odak', ad: 'Odak serisi ve mola', emek: 1, dikkat: 1,
    ozet: 'Dört odak turundan sonra uzun mola; mola ayrı geri sayar. Üst üste çalışılan gün sayısı tek rakamla görünür.',
    neden: '25 dakika bitince ne yapılacağı belli değilse oturum dağılır. Ardışık gün sayısı da küçük ama güçlü bir devam nedeni.',
    nasil: 'Odak ekranının altında dört küçük kare; tur bitince biri dolar. Gün sayısı yalnızca istenirse ana ekranın köşesinde çıkar.',
  },
  // ------------------------------------------------------------ düzen ve güvenlik
  {
    no: 47, kat: 'duzen', ad: 'Obsidian’a dışa aktarma', siradaki: true, emek: 2, dikkat: 1,
    ozet: 'Klasör Markdown dosyaları olarak dışa aktarılır: konular onay kutulu liste, notlar ayrı dosya, ekler yanında.',
    neden: 'Veri kilidi olmasın: ders notları Obsidian kasasında ya da başka bir araçta da kullanılabilsin. Depo zaten gerçek dizinlerden oluşuyor.',
    nasil: 'Klasör menüsünde “Dışa aktar”; seçilen dizine ya da .zip dosyasına yazar. Obsidian’dan geri alma ayrı bir özellik olabilir.',
  },
  {
    no: 48, kat: 'duzen', ad: 'Yedeği dışarı kopyalama', emek: 2, dikkat: 1,
    ozet: 'Günlük yedek ikinci bir yere de kopyalanır: harici disk ya da Google Drive klasörü.',
    neden: 'Yedek bugün bilgisayarın kendi /mnt/veri diskinde duruyor; bilgisayar gidince ikisi birlikte gider.',
    nasil: 'Ayarlarda hedef dizin seçilir (örneğin Drive’ın eşitlenen klasörü). Yedek bitince tar.gz oraya da kopyalanır, son 7 tutulur.',
  },
  // ------------------------------------------------------------ görünüm
  {
    no: 49, kat: 'gorunum', ad: 'Grup simgesi', emek: 1, dikkat: 1,
    ozet: 'Her gruba küçük bir çizgi ikonu seçilir; grup karesinin köşesinde görünür.',
    neden: 'Gruplar arttıkça yalnız adla ayırt etmek yavaşlar; siyah-beyaz ortamda ayırt eden tek şey şekil olur.',
    nasil: 'Grup menüsünde yeniden adlandırmanın yanında ikon seçici (kitap, deney tüpü, kod gibi yirmi kadar). İkonlar mevcut Lucide kümesinden gelir.',
  },
  {
    no: 50, kat: 'gorunum', ad: 'Akıllı sıralama', emek: 1, dikkat: 1,
    ozet: 'Ana ekran kareleri elle, sınav tarihine ya da son açılana göre sıralanabilir.',
    neden: 'Sınavı yaklaşan klasörün en üstte olması, her sabah sürükleyerek düzenlemekten iyidir.',
    nasil: 'Düzenle kipinde sıralama seçici. Elle sıralama varsayılan kalır ve kendi sırası saklanır; gruplar kendi içinde aynı kuralla sıralanır.',
  },
  // ------------------------------------------------------------ yardımcı (yerel yapay zekâ)
  {
    no: 51, kat: 'yardimci', ad: 'PDF’ten konu listesi', emek: 3, dikkat: 1,
    ozet: 'Ders planı ya da müfredat PDF’inden konu listesi çıkarılır.',
    neden: 'Dönem başında onlarca konuyu elle yazmak, üç durumlu konu ve tekrar özelliklerinin kullanılmasını geciktirir.',
    nasil: 'PDF’in yanında “Konulara çevir”: bilgisayardaki yerel Ollama modeli metinden başlıkları çıkarır, onaylayınca konular eklenir. Hiçbir şey buluta gitmez.',
  },
  {
    no: 52, kat: 'yardimci', ad: 'Notlardan çalışma sorusu', emek: 3, dikkat: 1,
    ozet: 'Bir not seçilince yerel model ondan çoktan seçmeli ya da kısa cevaplı sorular üretir.',
    neden: 'Kendini sınamak okumaktan çok daha iyi öğretir ama soru yazmak zaman alır.',
    nasil: 'Not menüsünde “Soru üret”; sorular Soru kartları destesine eklenir. Model yanılırsa kart düzenlenir ya da silinir.',
  },
  {
    no: 53, kat: 'yardimci', ad: 'Asistan (Claude Code)', kurulu: true, emek: 3, dikkat: 3,
    ozet: 'Sohbetle uygulamayı yönet: not, konu, hatırlatma, dosya ekle ve düzenle; notlardan ve PDF’lerden cevapla.',
    neden: 'Klasör klasör gezip tek tek düzenlemek yerine “şu derse üç konu ekle, cumaya hatırlatma kur” demek daha hızlı; veri de zaten uygulamada.',
    nasil: 'Ana ekranda kartların üstündeki küreye dokun ve konuş (ya da soldaki düğmeyle küçük sohbet panelini aç, yaz). Yanıt kısa okunur, ayrıntı panelde kalır. İş bilgisayardaki Claude Code’da (claude -p) çalışır, giriş bilgin kullanılır; API anahtarı gerekmez. Ekleme ve düzenleme otomatiktir, “Geri al” düğmesiyle döner. Silme, bilgisayardan dosya kopyalama ve 5’ten fazla değişiklik önce onay kartı çıkarır; bilgisayar dosyası onayı yalnız bilgisayardan verilir. PDF okuduktan sonra yazma da onaya düşer (içine gizli talimat konabilir). Günde 40 iş; asistan kapalıyken ya da bilgisayar kapalıyken çalışmaz.',
  },
];

const KURULU = [
  ['Kare klasörler', 'Sayı arttıkça ekrana yayılan düzenli ızgara; sürükleyerek sıralama.'],
  ['Yakınlaşma geçişi', 'Klasöre ve panellere siyahtan beyaza gri gradyanla dalış; geri düğmesi ve Esc ile çıkış.'],
  ['Konular', 'Yüzde, sıradaki üç konu, çok satır yapıştırma, Tümü/Kalan/Biten/Tekrar.'],
  ['Notlar', 'Yazdıkça kaydedilen not panosu; silmede geri al.'],
  ['PDF', 'Liste + yerleşik okuyucu; varsayılan uygulamada açma.'],
  ['Görseller', 'Gri tonlu pano, ışık kutusu, Ctrl+V ile yapıştırma, “Karşıma getir”.'],
  ['Ses kayıtları', 'Tek düğmeyle kayıt, canlı dalga, oynatma, yeniden adlandırma.'],
  ['Dosyalar', 'Her tür dosya; tıklayınca bilgisayarın varsayılan uygulaması.'],
  ['Depo', '~/tezgah-depo: her klasör gerçek bir dizin; silinenler .cop’a.'],
  ['Üç durumlu konu', 'Başlanmadı / çalışılıyor / bitti; yarım konu yüzdede yarım sayılır.'],
  ['Sınav geri sayımı', 'Klasöre sınav ya da teslim tarihi; karede ve başlıkta kalan gün.'],
  ['Odak zamanlayıcı', 'Siyah ekranda küçülen beyaz kare; 25 / 50 dakika, süre konuya yazılır.'],
  ['Hatırlatmalar', 'Klasörde yedinci kart; vakti gelince masaüstü bildirimi.'],
  ['Aralıklı tekrar', 'Biten konu 1, 3, 7, 21 gün sonra “Tekrar ettim” ile geri gelir.'],
  ['Otomatik yedek', 'Günlük .tar.gz, /mnt/veri/tezgah-yedek, son 7 tane.'],
  ['Takvim', 'Ayın günleri; sınav, hatırlatma, tekrar ve biten konular gün gün görünür.'],
  ['Gruplar', 'Düzenle kipinde seçilen klasörler çekmece görünümlü tek kare olur; grup kendi sayfasında açılır.'],
  ['Genel arama', 'Ctrl+K; klasör, konu, not, hatırlatma ve dosya adları, etiketlerle süzme.'],
  ['Telefon uygulaması', 'Çevrimdışı çalışan uygulama; Cloudflare rölesiyle bilgisayara bağlanır, değişiklikler kuyruğa alınır.'],
  ['Açık ve koyu tema', 'Ana ekrandaki düğmeyle değişir; ikonlar Lucide, simge çekmece işaretli.'],
  ['Yinelenen hatırlatma', 'Her gün, hafta içi ya da her hafta; bildirimden sonra sıradaki vakte geçer, takvim hepsini gösterir.'],
  ['PDF içinde arama', 'Ctrl+K, PDF’lerin sayfa metnini de arar; sonuç okuyucuyu o sayfada açar.'],
  ['Hızlı yakalama', 'Telefonda klasörden tek dokunuşla fotoğraf çek ya da ses kaydını hemen başlat.'],
  ['Konuya bağlantı', 'Konu satırında ataş: PDF sayfası, not, görsel ya da ses kaydına tek tıkla gidilir.'],
  ['“Şimdi” kipi', 'Boşluk tuşu: en yakın sınavın sıradaki konusu tek cümlede; Enter ile açılır.'],
  ['Takvime aktarma', 'Gizli .ics adresi; sınavlar ve (yinelenen) hatırlatmalar Google Takvim’e abone olur.'],
  ['Formüllü notlar', 'Markdown ve $…$ / $$…$$ LaTeX; odak dışına çıkınca KaTeX ile biçimli görünüm, internetsiz.'],
  ['PDF’te kaldığın yer', 'pdf.js okuyucu: kalınan sayfa ve yer imleri cihazlar arasında ortak; listede “s. 34 / 120”.'],
  ['Görsele not', 'Işık kutusunda görselin altında kısa açıklama.'],
  ['Not şablonları', 'Yeni not iskeletle açılır; şablonlar depoda düz metin.'],
  ['Paylaş menüsünden ekleme', 'Telefonda paylaş → Dijital Masa; Gelen kutusu’ndan klasöre eklenir.'],
  ['Telefona bildirim', 'Hatırlatmalar bilgisayar kapalıyken de telefona (Web Push) gelir; hatırlatma vakitleri röleye bırakılır.'],
  ['Asistan küresi', 'Ana ekranda parlayan küre: dokun, konuş; ekleme/düzenleme otomatik ve geri alınabilir, silme ve toplu işler onay ister.'],
  ['Soru kartları', 'Notlardaki “Soru :: Cevap” satırları aralıklı tekrar (1, 3, 7, 21 gün) destesine dönüşür.'],
  ['Çöpten geri alma', 'Silinen klasör ve dosyalar .cop dizininden uygulama içinden tek tıkla geri yüklenir.'],
  ['Sınav haftası dengeleyicisi', 'Şimdi kipinde yaklaşan tüm sınavlar, kalan konular ve günlük hedef temposu tek listede.'],
];
