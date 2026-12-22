# PatiDestek

Sokak hayvanları için dijital dayanışma platformu.

- `patidestek_backend/`: Python, FastAPI ve SQLite ile yazılan API
- `PatiDestek_Mobile/`: React Native ve Expo ile yazılan mobil ve web uygulaması
- `ROADMAP.md`: biten işler ve 2 haftalık plan

## Kurulum (Windows PowerShell)

Komutları bu klasörde çalıştır.

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r patidestek_backend\requirements.txt
copy patidestek_backend\.env.example patidestek_backend\.env
cd PatiDestek_Mobile
npm.cmd install
```

`.env` içindeki değerleri kendine göre doldur. Bu dosyayı GitHub'a yükleme.

## Çalıştırma

Backend, `patidestek_backend` klasöründe:

```powershell
& ..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Web arayüzü, `PatiDestek_Mobile` klasöründe:

```powershell
npx.cmd expo start --web --port 8081
```

- Uygulama: http://localhost:8081
- API belgeleri: http://127.0.0.1:8000/docs

Telefonda denemek için `PatiDestek_Mobile/src/services/api.ts` içindeki IP adresini bilgisayarının adresiyle değiştir.

Veritabanı, kullanıcı fotoğrafları, gizli anahtarlar ve `android` klasörü depoda yer almaz. Android klasörünü yeniden oluşturmak için `PatiDestek_Mobile` içinde `npx.cmd expo prebuild --platform android` çalıştır.
