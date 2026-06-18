from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from signal_desk.api.routes import router
from signal_desk.core.config import get_settings


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Signal Desk API", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.parsed_cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(router)

    @app.get("/health", tags=["system"])
    async def health() -> dict[str, str]:
        return {
            "status": "ok",
            "environment": settings.app_env,
            "supabase": "configured" if settings.supabase_url else "missing",
        }

    return app


app = create_app()
