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
    no: 6, kat: 'ilerleme', ad: 'Konuya bağlantı', onerilen: false, emek: 2, dikkat: 1,
    ozet: 'Bir konuya PDF sayfası, not, görsel ya da ses kaydı bağlanır.',
    neden: 'Konuyu tekrar ederken kaynağı aramak dikkati dağıtır; bağlantı tek tıkla doğru sayfayı açar.',
    nasil: 'Konu satırında küçük ataş; tıklayınca bağlı öğeler açılır.',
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
    no: 9, kat: 'odak', ad: '“Şimdi” kipi', onerilen: false, emek: 1, dikkat: 1,
    ozet: 'Ana ekran yerine tek bir cümle: en yakın sınavın sıradaki konusu.',
    neden: 'Ne çalışacağına karar vermek de dikkat harcar. Karar uygulamada verilmiş olarak gelir.',
    nasil: 'Boşluk tuşu: “Diferansiyel Denklemler · Laplace dönüşümü · 18 gün”. Enter ile konu açılır.',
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
    no: 13, kat: 'hatirlatma', ad: 'Günün özeti', onerilen: false, emek: 1, dikkat: 2,
    ozet: 'Günün ilk açılışında tek kart: bugünün hatırlatmaları, tekrarları, yaklaşan sınavlar.',
    neden: 'Sabah her klasörü tek tek açmadan günün işini görürsün; kart kapanınca bir daha çıkmaz.',
    nasil: 'Ana ekranın üstünde ince beyaz şerit; tıklayınca yakınlaşarak açılır.',
  },
  {
    no: 14, kat: 'hatirlatma', ad: 'Takvime aktarma', onerilen: false, emek: 1, dikkat: 1,
    ozet: 'Sınav tarihleri ve hatırlatmalar .ics olarak Google Takvim’e.',
    neden: 'Telefon zaten takvimi gösteriyor; Dijital Masa’yı telefona taşımadan hatırlatmalar cebe gelir.',
    nasil: 'Sunucu sabit bir .ics adresi yayınlar; takvim abone olur.',
  },

  // ------------------------------------------------------------------ içerik
  {
    no: 15, kat: 'icerik', ad: 'Genel arama', onerilen: false, emek: 2, dikkat: 1,
    ozet: 'Ctrl+K: klasör, konu, not, dosya adı ve PDF içindeki metin.',
    neden: 'Klasör sayısı arttıkça “o formül hangi nottaydı” sorusu zaman yer. Arama, düzen kurma yükünü kaldırır.',
    nasil: 'Siyah ekranın ortasında tek satır; sonuçlar yazdıkça düşer. PDF metni pdftotext ile çıkarılır.',
  },
  {
    no: 16, kat: 'icerik', ad: 'Formüllü notlar', onerilen: false, emek: 2, dikkat: 1,
    ozet: 'Notlarda Markdown ve $L\\{f\\}$ gibi LaTeX formüller düzgün görünür.',
    neden: 'Mühendislik notlarının yarısı formül; düz metinde okunmaz.',
    nasil: 'Yazarken düz metin, odak not dışına çıkınca biçimli görünüm (KaTeX, yerel).',
  },
  {
    no: 17, kat: 'icerik', ad: 'PDF’te kaldığın yer', onerilen: false, emek: 3, dikkat: 1,
    ozet: 'Her PDF son okunan sayfadan açılır; sayfaya yer imi konabilir.',
    neden: 'Uzun ders kitabında sayfa aramak her oturumun ilk beş dakikasını yer.',
    nasil: 'Yerleşik okuyucu yerine pdf.js; listede “s. 34 / 120”.',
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
    no: 20, kat: 'icerik', ad: 'Görsele not', onerilen: false, emek: 1, dikkat: 1,
    ozet: 'Panodaki görsele kısa açıklama ve etiket.',
    neden: 'Tahta fotoğrafı üç hafta sonra bağlamsız kalır; tek satır not onu yeniden anlamlı kılar.',
    nasil: 'Işık kutusunun altında tek satır yazı alanı.',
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
    no: 23, kat: 'duzen', ad: 'Çöpten geri alma', onerilen: false, emek: 1, dikkat: 1,
    ozet: '.cop dizinindekileri uygulamadan görüp geri yükleme.',
    neden: 'Silinenler zaten kalıcı silinmiyor; geri almak dosya yöneticisine gitmeden olmalı.',
    nasil: 'Depo menüsünde “Silinenler”. 30 günden eskiler sorulup temizlenir.',
  },
  {
    no: 24, kat: 'duzen', ad: 'Telefondan okuma', onerilen: false, emek: 3, dikkat: 2,
    ozet: 'Ev ağı ya da Tailscale üzerinden salt okunur mobil görünüm.',
    neden: 'Yolda konu listesine ve notlara bakmak; ama yazma bilgisayarda kalır, eşitleme derdi olmaz.',
    nasil: 'Sunucu isteğe bağlı olarak ağa açılır; parola ve salt okunur kip zorunlu.',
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
];
