from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    app_name: str = "AgriShare API"
    jwt_secret: str = "change-this-to-a-random-secret-of-at-least-32-characters"
    access_token_minutes: int = 20
    refresh_token_days: int = 14
    data_backend: str = "json"
    data_file: str = "./data/agrishare.json"
    aws_region: str = "ap-southeast-1"
    dynamodb_endpoint_url: str | None = "http://localhost:8000"
    s3_bucket: str = ""
    sns_topic_arn: str = ""
    sns_user_endpoints: str = "{}"
    local_upload_dir: str = "./data/uploads"
    max_upload_mb: int = 5
    allowed_origins: str = "http://localhost:5173"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
