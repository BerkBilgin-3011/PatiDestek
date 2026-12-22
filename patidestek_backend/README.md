# PatiDestek Backend

Güvenlik odaklı PatiDestek REST API başlangıç altyapısı.

## Teknoloji
- Python 3.11+
- FastAPI + Pydantic v2
- SQLAlchemy 2
- SQLite (yerel geliştirme), PostgreSQL (ortam değişkeniyle)
- JWT access/refresh token, parola hashleme
- Rol tabanlı yetki (RBAC) + bağımsız güven seviyesi
- Fotoğraf yükleme, koordinat maskeleme, ilan/şikâyet/moderasyon
- Onaylı bilgi tabanına dayalı destek asistanı (harici model adaptörü eklenebilir)

## Başlatma

```powershell
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload
```

API belgeleri: http://127.0.0.1:8000/docs
Sağlık kontrolü: http://127.0.0.1:8000/health

İlk admin hesabı otomatik oluşturulmaz. Güvenli ilk kurulum için `scripts/create_admin.py` kullanın:

```powershell
python scripts/create_admin.py
```

## Docker ile çalıştırma

`.env` ve `POSTGRES_PASSWORD` değerlerini ayarladıktan sonra:

```powershell
docker compose up --build
```

## Önemli yapılandırma
`.env` içindeki `SECRET_KEY` değerini üretim ortamında güçlü ve rastgele bir değerle değiştirin. OpenAI destek modelini etkinleştirmek için `OPENAI_API_KEY` alanını doldurun; anahtarı frontend'e koymayın. Üretimde `DATABASE_URL` PostgreSQL'e ayarlanmalı, HTTPS reverse proxy arkasında çalıştırılmalı, dosyalar özel object storage üzerinde tutulmalı ve düzenli yedek alınmalıdır.

## Temel güvenlik davranışları
- Ziyaretçiler yalnızca yaklaşık bölge bilgisini alır; kesin koordinatlar API yanıtına eklenmez.
- Kesin konum, e-posta doğrulaması ve L2+ güven seviyesi olan gönüllülere; ayrıca moderator/admin rollerine açılır.
- Kullanıcıların arka planda konumu izlenmez. Konum yalnızca kullanıcı bir ilan oluştururken gönderdiğinde işlenir.
- Fotoğraflar MIME türü, gerçek görsel içeriği ve boyutla doğrulanır; 3 MB sınırı vardır ve yeniden kodlama EXIF/GPS metadatasını temizler. Besleme kanıtları herkese açık medya dizininin dışında saklanır.
- Yeni/az güvenli hesaplara günlük ilan sınırı uygulanır.
- Şifreler hashlenir; erişim tokenları kısa ömürlüdür.
- Önemli yönetim işlemleri denetim kaydına yazılır.
- Destek AI yalnızca yayınlanmış/onaylı FAQ kayıtlarını bağlam olarak kullanır; `OPENAI_API_KEY` tanımlıysa OpenAI Responses API üzerinden yanıtı doğal dille oluşturur. Model yanıtı bilgi tabanının dışına çıkmaması için sınırlandırılmıştır; sağlayıcı erişilemezse onaylı FAQ yanıtına geri döner, eşleşme yoksa insan desteğine yönlendirir.

## Güven seviyeleri
- L0: Ziyaretçi (hesap yok)
- L1: E-posta doğrulanmamış/yeni üye
- L2: E-posta doğrulanmış gönüllü
- L3: Güvenilir gönüllü (başarılı besleme geçmişi ve düşük ihlal oranı)
- L4: Kıdemli gönüllü (manuel değerlendirme/onay)

Roller seviyeden bağımsızdır: `volunteer`, `moderator`, `admin`, `super_admin`.

## API grupları
- `/api/v1/auth`: kayıt, giriş, yenileme, e-posta doğrulama (geliştirmede doğrulama tokenı döner; üretimde e-posta sağlayıcısına bağlanmalı)
- `/api/v1/users`: profil, kendi profili
- `/api/v1/feeding-points`: ilan oluşturma/listeleme/detay/üstlenme/tamamlama
- `/api/v1/reports`: şikâyet oluşturma
- `/api/v1/moderation`: moderasyon kuyruğu ve işlemleri
- `/api/v1/support`: destek AI sohbeti
- `/api/v1/admin`: kullanıcı/rol/güven seviyesi/FAQ yönetimi

## Notlar
Bu depo çalıştırılabilir bir başlangıç backend'idir; canlıya çıkış öncesinde e-posta sağlayıcısı, gerçek AI sağlayıcısı, object storage, CAPTCHA/abuse koruması, KVKK aydınlatma/açık rıza metinleri ve güvenlik testi ortamı yapılandırılmalıdır. Canlı kamera yayını veya sürekli cihaz konumu takibi içermez; rapordaki fotoğraflı ilan ve besleme kanıtı akışını uygular.
