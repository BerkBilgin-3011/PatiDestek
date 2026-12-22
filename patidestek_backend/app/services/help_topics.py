"""Uygulamayla birlikte gelen yardım konuları. Yöneticinin eklediği yayınlanmış sorular bunlara eklenir."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Topic:
    question: str
    answer: str
    keywords: str


TOPICS = [
    Topic('Besleme noktası nasıl eklerim?',
          'Ana Sayfa\'da "Besleme Noktası Ekle"ye dokun. Hayvanı, ihtiyacı ve konumu seç, istersen açıklama ve fotoğraf ekle. Bunun için e-postanın doğrulanmış olması gerekir.',
          'nokta ekle oluştur bildir harita yeni besleme mama su'),
    Topic('Bir noktayı nasıl üstlenir ve tamamlarım?',
          'Haritada noktaya dokunup "Yardımı Üstlen"i seç. İşin bitince aynı noktayı aç, fotoğraf ekle ve "Beslemeyi Tamamla"ya dokun. Gidemezsen "Vazgeç, Başkası Üstlensin" ile bırakabilirsin.',
          'üstlen tamamla bitir fotoğraf vazgeç bırak yardım'),
    Topic('Puan ve rozet nasıl kazanırım?',
          'Başkalarının eklediği noktaları tamamladığında 10 puan kazanırsın. Ekibin verdiği görevler onaylandığında, yuva koyduğunda ve acil çağrılara yardım ettiğinde rozet kazanırsın. Kendi eklediğin noktayı tamamlayabilirsin ama o puan ve rozet kazandırmaz.',
          'puan rozet başarım seviye yıldız kazan sıralama ödül'),
    Topic('Görevlere nasıl katılırım?',
          'Görevler ekranında herkese açık görevleri görür, katılırsın. Sana özel atanan görevler de oradadır. Bitince not yazıp teslim et, bir yetkili inceleyip onaylar.',
          'görev katıl teslim onay atanan kampanya'),
    Topic('Yaralı bir hayvan gördüm, ne yapmalıyım?',
          'Acil Durum bölümünden "Yardım Çağrısı Aç"a dokun, konumu ve durumu yaz. Doğrulanmış gönüllülere bildirim gider. Bu uygulama resmî ihbarın yerine geçmez; tehlike veya eziyet varsa 112\'yi ara.',
          'yaralı acil hasta kaza veteriner çağrı eziyet kurtar'),
    Topic('Yuva nasıl koyarım?',
          'Haritada bir noktayı aç, "Buraya Yuva Koy"a dokun ve koyduğun yuvanın fotoğrafını ekle. Yuva gereken bir yer varsa nokta eklerken ihtiyaç olarak "Yuva"yı seçebilirsin.',
          'yuva kulübe barınak ev kış soğuk'),
    Topic('E-posta doğrulama kodu gelmedi',
          'Spam klasörüne bak, bir dakika bekleyip yeni kod iste. Kod 15 dakika geçerlidir ve yalnızca en son gönderilen kod çalışır. Yine gelmezse buradan ekibe yaz, hesabını elle onaylayabiliriz.',
          'eposta mail doğrulama kod gelmedi onay spam'),
    Topic('Şifremi unuttum veya değiştirmek istiyorum',
          'Giriş ekranında "Şifremi unuttum"a dokunup e-postana gelen kodla yeni şifre belirleyebilirsin. Şifreni biliyorsan Profil > Hesap Ayarları\'ndan değiştirebilirsin.',
          'şifre parola unuttum değiştir sıfırla giriş'),
    Topic('Profil resmimi nasıl değiştiririm?',
          'Profil ekranında resmine dokun, beğendiğin hayvanı seçip kaydet. Bazı özel resimler yalnızca moderatör ve yöneticilere açıktır.',
          'profil resim fotoğraf avatar anka ejderha değiştir'),
    Topic('Konumum başkalarına görünür mü?',
          'Senin konumun kimseye gösterilmez. Noktaların konumu haritada yaklaşık görünür, kesin konumu yalnızca e-postasını doğrulayan gönüllüler ve yetkililer görür. Acil çağrının kesin yerini bildiren kişi, yardıma giden gönüllü ve yetkililer görür.',
          'konum gizlilik görünür adres yer güvenlik'),
    Topic('Uygunsuz bir nokta gördüm',
          'Noktayı açıp "Sorun Bildir"e dokun, nedenini seç. Bildirimin yetkililere gider ve incelenir.',
          'şikâyet bildir uygunsuz sorun yanlış sahte spam'),
    Topic('Hesabımı nasıl silerim?',
          'Profil > Hesap Ayarları > "Hesabımı Sil". Adın, e-postan, rozetlerin ve bildirimlerin silinir. Eklediğin noktalar isimsiz olarak haritada kalır. Bu işlem geri alınamaz.',
          'hesap sil kapat üyelik veri kvkk'),
]
