from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file='.env', extra='ignore')
    app_name: str = 'PatiDestek API'
    api_v1_prefix: str = '/api/v1'
    environment: str = 'development'
    secret_key: str = 'CHANGE-ME'
    access_token_expire_minutes: int = 20
    refresh_token_expire_days: int = 14
    database_url: str = 'sqlite:///./patidestek.db'
    upload_dir: str = './uploads'
    max_upload_bytes: int = 3 * 1024 * 1024
    daily_new_user_listing_limit: int = 3
    daily_verified_listing_limit: int = 8
    public_location_jitter_degrees: float = 0.008
    cors_origins: str = 'http://localhost:3000,http://localhost:8081,http://127.0.0.1:8081'
    openai_api_key: str | None = None
    openai_model: str = 'gpt-6.2-sol'
    firebase_credentials_path: str | None = None
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_from: str | None = None

    @property
    def cors_origin_list(self):
        return [x.strip() for x in self.cors_origins.split(',') if x.strip()]

settings = Settings()

