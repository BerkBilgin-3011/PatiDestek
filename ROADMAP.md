# PatiDestek 2 haftalık road map

Son güncelleme: 22 Aralık 2026. Plan: 23 Aralık 2026 - 5 Ocak 2027.

Tikli maddelerin kodu projede var, tiksizler yapılacak. Uçtan uca test 13. günde.

## Bitenler

### Backend

- [x] FastAPI sunucusu ve SQLite veritabanı
- [x] Kayıt, giriş ve e-posta doğrulama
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

- [ ] Projenin ve veritabanının yedeğini al
- [ ] "?ifre" gibi bozuk Türkçe yazıları düzelt (uygulama ve backend)
- [ ] Android Studio'da Gradle senkronizasyonunu doğrula
- [ ] Uygulamayı gerçek telefonda aç ve backend'e bağla

### 2. gün, 24 Aralık: görev oluşturma

- [ ] Görev tablosuna tür ve konum alanlarını ekle
- [ ] Başlık, açıklama, tür, konum ve gönüllü seçimi olan görev formunu yap
- [ ] "Görev Oluştur" ile "Besleme Noktası Ekle"yi ayır
- [ ] Yetkisi olmayana formu gizle, uyarı mesajını göster

### 3. gün, 25 Aralık: görev takibi

- [ ] Atanan görevleri gönüllünün Görevler ekranında göster
- [ ] Gönüllünün notla görev teslim etmesini sağla
- [ ] Moderatöre görev listesi ve onay/ret ekranı yap

### 4. gün, 26 Aralık: kullanıcı yönetimi

- [ ] Kullanıcı detay ekranı
- [ ] Rol değiştirme
- [ ] Hesabı aktif/pasif yapma
- [ ] Gönüllü seviyesi değiştirme
- [ ] İzni olan moderatör ve adminlere yönetim ekranlarını aç

### 5. gün, 27 Aralık: yönetim paneli

- [ ] Şikâyet inceleme ekranı
- [ ] Besleme noktası yönetimi
- [ ] Yönetim istatistikleri

### 6. gün, 28 Aralık: harita ve besleme

- [ ] Telefon haritasına üstlenme ve fotoğrafla tamamlama ekle
- [ ] Besleme noktası detay ekranını tamamla
- [ ] Yakındaki noktalar ve harita filtreleri

### 7. gün, 29 Aralık: ara kontrol

- [ ] Görev, kullanıcı ve harita akışlarını telefonda dene
- [ ] Çıkan hataları düzelt

## 2. hafta: bildirim, acil durum, yapay zekâ ve yayın

### 8. gün, 30 Aralık: acil durum

- [ ] Acil durum bildirme ekranı (konum ve fotoğrafla)
- [ ] Moderatör için acil durum listesi ve durum güncelleme
- [ ] Acil durumları haritada göster

### 9. gün, 31 Aralık: bildirimler

- [ ] Bildirim geçmişi ekranı ve okundu işareti
- [ ] Görev atanınca bildirim oluştur
- [ ] Puanlar ve Rozetler ekranı, liderlik tablosu

### 10. gün, 1 Ocak: telefona anlık bildirim

- [ ] Firebase'i mobil uygulamaya kur
- [ ] Telefonun bildirim kimliğini backend'e kaydet
- [ ] Görev, onay, acil durum ve besleme noktası bildirimlerini telefonda dene
- [ ] Bildirim tercihleri

### 11. gün, 2 Ocak: yapay zekâ

- [ ] Fotoğrafla hayvan tanıma ekranı
- [ ] Yardım ve Destek sohbet ekranı
- [ ] Yapay zekâ yanıt vermediğinde anlaşılır hata mesajı

### 12. gün, 3 Ocak: görünüm ve sağlamlık

- [ ] Geniş ekrandaki taşan çerçeveyi düzelt
- [ ] İnternet kesilince anlaşılır mesaj göster
- [ ] Uygulama simgesi ve açılış ekranı

### 13. gün, 4 Ocak: test

- [ ] Dört rolle ayrı ayrı uçtan uca test
- [ ] Yetkisiz istekler, fotoğraf, konum ve performans testleri
- [ ] Çıkan hataları düzelt

### 14. gün, 5 Ocak: yayın hazırlığı

- [ ] Kalıcı uygulama kimliği ve imzalama anahtarı
- [ ] Gizlilik politikası
- [ ] APK ve AAB oluştur
- [ ] Google Play için gereken bilgi ve görselleri hazırla
