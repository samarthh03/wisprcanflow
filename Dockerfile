FROM node:22-alpine AS frontend
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npx next build --webpack
FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend/ backend/
COPY scripts/build_landing.py scripts/build_landing.py
COPY frontend/src/locales.json frontend/src/locales.json
COPY frontend/public/ frontend/public/
COPY --from=frontend /build/frontend/out frontend/out
RUN python scripts/build_landing.py
RUN useradd -m -u 10001 appuser && mkdir -p /app/data && chown -R appuser:appuser /app/data /app/frontend/out
USER appuser
ENV DATA_DIR=/app/data
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD python -c "import os, urllib.request; urllib.request.urlopen('http://127.0.0.1:' + os.getenv('PORT','8000') + '/api/config')"
CMD ["sh", "-c", "uvicorn backend.app:app --host 0.0.0.0 --port ${PORT:-8000}"]
