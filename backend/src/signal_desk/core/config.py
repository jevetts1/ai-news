from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[3] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    supabase_url: str = Field(default="", alias="SUPABASE_URL")
    supabase_pub_key: str = Field(default="", alias="SUPABASE_PUB_KEY")
    supabase_sec_key: str = Field(default="", alias="SUPABASE_SEC_KEY")

    app_host: str = Field(default="127.0.0.1", alias="APP_HOST")
    app_port: int = Field(default=8000, alias="APP_PORT")
    app_env: str = Field(default="local", alias="APP_ENV")
    cors_origins: str = Field(
        default=(
            "http://127.0.0.1:5173,http://localhost:5173,"
            "http://127.0.0.1:5174,http://localhost:5174"
        ),
        alias="CORS_ORIGINS",
    )
    crawler_user_agent: str = Field(
        default="SignalDeskBot/0.1 (+https://example.com/bot)",
        alias="CRAWLER_USER_AGENT",
    )
    article_crawl_concurrency: int = Field(
        default=3,
        ge=1,
        le=10,
        alias="ARTICLE_CRAWL_CONCURRENCY",
    )
    article_parse_concurrency: int = Field(
        default=2,
        ge=1,
        le=10,
        alias="ARTICLE_PARSE_CONCURRENCY",
    )
    feed_sync_concurrency: int = Field(default=2, ge=1, le=10, alias="FEED_SYNC_CONCURRENCY")
    sync_scheduler_interval_seconds: int = Field(
        default=60,
        ge=10,
        le=3600,
        alias="SYNC_SCHEDULER_INTERVAL_SECONDS",
    )
    llm_credential_encryption_key: str = Field(default="", alias="LLM_CREDENTIAL_ENCRYPTION_KEY")

    @property
    def parsed_cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
