# PatiDestek 3 haftalık road map

Son güncelleme: 29 Aralık 2026. Plan: 23 Aralık 2026 - 12 Ocak 2027.

Tikli maddelerin kodu projede var, tiksizler yapılacak. Biten 2-6. gün işleri web'de dört rolle test edildi, telefon testi 7. günde.

Tiksiz her maddenin başında sorumlusunun adı yazar.

## Görev dağılımı

Furkan tasarıma, Berk yazılıma bakar.

| Kişi | Alanı | 1. ve 2. hafta | 3. hafta |
| --- | --- | --- | --- |
| **Furkan** | Tasarım: uygulamanın görünümü, görseller, sahada kullanılacak malzemeler | Telefonda görünüm kontrolü, uygulama simgesi, açılış ekranı, mağaza görselleri | Afiş, kap etiketi, yuva tasarımı, son görünüm kontrolü |
| **Berk** | Yazılım: uygulama, backend, sunucu, testler | Telefon bağlantısı, anlık bildirim, hayvan tanıma, testler, deneme APK'sı | Sunucu, veritabanı, yedekleme, güvenlik, hız, izleme, yayın paketi |

## Bitenler

### Backend

- [x] FastAPI sunucusu ve SQLite veritabanı
- [x] Kayıt, giriş ve 6 haneli doğrulama kodu
- [x] Dört rol ve yedi moderatör izni
- [x] Besleme noktası oluşturma, listeleme, üstlenme ve fotoğrafla tamamlama
- [x] Görev atama, teslim etme ve inceleme API'leri
- [x] Puan, rozet, seviye ve liderlik tablosu API'leri
- [x] Acil durum bildirme, atama, durum güncelleme ve geçmiş API'leri
- [x] Uygulama içi bildirim kayıtları ve Firebase gönderim kodu
- [x] Hayvan tanıma ve destek sohbeti API'leri

### Uygulama

- [x] Giriş ve ana sayfa (web'de çalıştığı görüldü)
- [x] Web haritası: noktaları görme, üstlenme ve tamamlama
- [x] Telefon haritası: noktaları görme
- [x] Besleme noktası ekleme ekranı (konum ve fotoğrafla)
- [x] Görevlerim, puan geçmişi ve profil ekranları
- [x] Moderatör yetkileri ekranı
- [x] Kullanıcı listesi ekranı
- [x] Android proje klasörü
- [x] Kayıt ekranındaki yanlış sunucu adresinin düzeltilmesi

## 1. hafta: görevler, yönetim ve harita

### 1. gün, 23 Aralık: onarım ve Android

- [x] Projenin ve veritabanının yedeğini al
- [x] "?ifre" gibi bozuk Türkçe yazıları düzelt (uygulama ve backend)
- [ ] **Berk:** Android Studio'da Gradle senkronizasyonunu doğrula
- [ ] **Berk:** Uygulamayı gerçek telefonda aç ve backend'e bağla

### 2. gün, 24 Aralık: görev oluşturma

- [x] Görev tablosuna tür ve konum alanlarını ekle
- [x] Başlık, açıklama, tür, konum ve gönüllü seçimi olan görev formunu yap
- [x] "Görev Oluştur" ile "Besleme Noktası Ekle"yi ayır
- [x] Yetkisi olmayana formu gizle, uyarı mesajını göster

### 3. gün, 25 Aralık: görev takibi

- [x] Atanan görevleri gönüllünün Görevler ekranında göster
- [x] Gönüllünün notla görev teslim etmesini sağla
- [x] Moderatöre görev listesi ve onay/ret ekranı yap

### 4. gün, 26 Aralık: kullanıcı yönetimi

- [x] Kullanıcı detay ekranı
- [x] Rol değiştirme
- [x] Hesabı aktif/pasif yapma
- [x] Gönüllü seviyesi değiştirme
- [x] İzni olan moderatör ve adminlere yönetim ekranlarını aç

### 5. gün, 27 Aralık: yönetim paneli

- [x] Şikâyet inceleme ekranı
- [x] Besleme noktası yönetimi
- [x] Yönetim istatistikleri

### 6. gün, 28 Aralık: harita ve besleme

- [x] Telefon haritasına üstlenme ve fotoğrafla tamamlama ekle
- [x] Besleme noktası detay ekranını tamamla
- [x] Yakındaki noktalar ve harita filtreleri

### 7. gün, 29 Aralık: ara kontrol

- [ ] **Berk:** Görev, kullanıcı ve harita akışlarını telefonda dene
- [ ] **Berk:** Çıkan hataları düzelt
- [x] **Furkan:** Bütün ekranları telefonda gez, görünüm sorunlarını not et

### Ek istekler

- [x] Her ekranda geri tuşu (tarayıcı ve telefon geri tuşuyla uyumlu)
- [x] Beş kademeli başarımlar, yıldızlar, rütbeler ve profilde rozet vitrini
- [x] Yuva ihtiyacı bildirme ve noktalara yuva koyma
- [x] Herkese görev yayınlama: taslak, yayın, tüm kullanıcılara bildirim, katılma
- [x] Her bölüme özel, birbiriyle uyumlu sakin koyu temalar
- [x] Yeni moderatör kayıtlı kullanıcıları görebilsin, diğer izinleri süper yönetici açsın
- [x] Üstlenilen noktadan vazgeçme
- [x] Kendi eklenen nokta puan ve rozet kazandırmaz, kimse kendi görevini onaylayamaz
- [x] Hayvan profil resimleri; moderatör ve yöneticilere özel baykuş, anka, ejderha gibi resimler
- [x] Doğrulama kodu ulaşmayan hesabı yetkilinin elle onaylaması
- [x] Acil durumda "Ben gidiyorum", canlı durum takibi ve kesin konumun gizlenmesi

## 2. hafta: bildirim, acil durum, yapay zekâ ve yayın

### 8. gün, 30 Aralık: acil durum

- [x] Acil durum bildirme ekranı (konum ve fotoğrafla)
- [x] Moderatör için acil durum listesi ve durum güncelleme
- [x] Acil durumları haritada göster

### 9. gün, 31 Aralık: bildirimler

- [x] Bildirim geçmişi ekranı ve okundu işareti
- [x] Görev atanınca bildirim oluştur
- [x] Puanlar ve Rozetler ekranı, liderlik tablosu

### 10. gün, 1 Ocak: telefona anlık bildirim

- [ ] **Berk:** Firebase'i mobil uygulamaya kur
- [ ] **Berk:** Telefonun bildirim kimliğini backend'e kaydet
- [ ] **Berk:** Görev, onay, acil durum ve besleme noktası bildirimlerini telefonda dene
- [ ] **Berk:** Bildirim tercihleri

### 11. gün, 2 Ocak: yapay zekâ

- [ ] **Berk:** Fotoğrafla hayvan tanıma ekranı
- [x] Yardım ve Destek: soru sorma, ekibe yazma ve ekibin yanıtlaması
- [ ] **Berk:** Yapay zekâ yanıt vermediğinde anlaşılır hata mesajı

### 12. gün, 3 Ocak: görünüm ve sağlamlık

- [x] Geniş ekrandaki taşan çerçeveyi düzelt
- [x] İnternet kesilince anlaşılır mesaj göster
- [ ] **Furkan:** Uygulama simgesi ve açılış ekranı tasarımı
- [x] Profilde ad ve şifre değiştirme, hesabı silme
- [x] Kullanıcının kendi noktasını düzenlemesi ve kaldırması
- [x] Beslenen noktanın 12 saat sonra yeniden yardıma açılabilmesi
- [x] Doğrulama kodunu e-postayla gönderen kod
- [ ] **Berk:** Gönderici e-posta hesabını `.env` dosyasına ekle ve gerçek bir e-posta dene
- [x] "Şifremi unuttum" akışı
- [x] Sayfa yenilenince oturumun ve ekranın aynı kalması
- [ ] **Berk:** Yeni simgeyi ve açılış ekranını uygulamaya ekle

### 13. gün, 4 Ocak: test

- [ ] **Furkan ve Berk:** Dört rolle ayrı ayrı uçtan uca test
- [ ] **Berk:** Yetkisiz istekler, fotoğraf, konum ve performans testleri
- [ ] **Berk:** Çıkan hataları düzelt

### 14. gün, 5 Ocak: yayın hazırlığı

- [ ] **Berk:** Kalıcı uygulama kimliği ve imzalama anahtarı
- [ ] **Berk:** Gizlilik politikası
- [ ] **Berk:** Telefonda denenecek APK'yı oluştur
- [ ] **Furkan:** Google Play tanıtım yazısı ve görsellerini hazırla

## 3. hafta: altyapı güçlendirme

Hafta sonunda uygulama internetteki kendi sunucusunda, yedekli ve izlenir şekilde çalışır. Yayın paketi hazır olur.

### 15. gün, 6 Ocak: sunucu

- [ ] **Berk:** Backend'i internette çalışan bir sunucuya kur
- [ ] **Berk:** Alan adını ve HTTPS'i bağla
- [ ] **Furkan:** Uygulamayı tanıtan QR kodlu afişi tasarla

### 16. gün, 7 Ocak: veritabanı

- [ ] **Berk:** SQLite'tan PostgreSQL'e geç ve verileri eksiksiz taşı
- [ ] **Berk:** Veritabanı değişikliklerini sürüm sürüm uygulayan sistemi kur
- [ ] **Furkan:** Mama ve su kapları için etiket tasarla

### 17. gün, 8 Ocak: yedek ve fotoğraflar

- [ ] **Berk:** Her gece otomatik yedek al ve bir yedeği geri yüklemeyi dene
- [ ] **Berk:** Fotoğrafları kalıcı depolamaya taşı, listeler için küçük kopyalarını üret
- [ ] **Furkan:** Sokak yuvası tasarımını ölçü ve malzeme listesiyle hazırla

### 18. gün, 9 Ocak: güvenlik

- [ ] **Berk:** Sunucudaki gizli anahtarları yenile ve güvenli yerde sakla
- [ ] **Berk:** Giriş ve istek sınırlarını sunucu yeniden başlasa da koruyacak hâle getir
- [ ] **Furkan:** Afiş, etiket ve yuva tasarımlarını baskıya ve üretime hazır hâle getir

### 19. gün, 10 Ocak: hız

- [ ] **Berk:** Uzun listeleri ve haritadaki noktaları parça parça yükle
- [ ] **Berk:** Herkese giden bildirimleri arka planda gönder
- [ ] **Berk:** Aynı anda çok sayıda kullanıcıyla yük testi yap

### 20. gün, 11 Ocak: izleme

- [ ] **Berk:** GitHub'a her gönderimde testleri otomatik çalıştır
- [ ] **Berk:** Sunucu hata verdiğinde veya kapandığında uyarı gelsin
- [ ] **Furkan:** Uygulamanın son hâlini telefonda görünüm açısından kontrol et

### 21. gün, 12 Ocak: yayın paketi

- [ ] **Berk:** Uygulamayı yeni sunucuya bağla, APK ve AAB'yi oluştur
- [ ] **Furkan:** Mağaza görsellerini son ekranlarla güncelle
- [ ] **Furkan ve Berk:** Yayın paketini telefonda baştan sona dene

## Takvimin tutması için gerekenler

Bunlar gecikirse ilgili gün kayar. Hepsinin takibi Berk'te.

| Gereken | En geç | Neden |
| --- | --- | --- |
| Android telefon ve USB kablosu | 1. gün | Gerçek cihaz testi |
| Firebase projesine erişim | 10. gün | Anlık bildirim |
| OpenAI API anahtarı (yalnızca backend'in `.env` dosyasında) | 11. gün | Hayvan tanıma |
| Gönderici e-posta hesabı | 12. gün | Doğrulama ve şifre sıfırlama kodları |
| İnternette çalışan bir sunucu | 15. gün | Backend şu an yalnızca bu bilgisayarda çalışıyor |
| Alan adı | 15. gün | HTTPS ve uygulamanın sabit sunucu adresi |
| Google Play geliştirici hesabı | 21. gün | Mağazaya yükleme |
