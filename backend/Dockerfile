FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        build-essential \
        curl \
    && rm -rf /var/lib/apt/lists/*

COPY pyproject.toml ./
COPY src ./src
COPY start-worker.sh ./start-worker.sh

RUN python -m pip install --upgrade pip \
    && python -m pip install . \
    && crawl4ai-setup \
    && chmod +x /app/start-worker.sh

EXPOSE 8000

CMD ["uvicorn", "signal_desk.main:app", "--host", "0.0.0.0", "--port", "8000"]
