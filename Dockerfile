FROM node:22-alpine AS frontend
RUN apk add --no-cache python3
WORKDIR /build
COPY frontend/package*.json frontend/
RUN npm ci --prefix frontend --no-audit --no-fund
COPY frontend/ frontend/
COPY scripts/ scripts/
COPY backend/conditions.py backend/conditions.py
COPY backend/scoring.py backend/scoring.py
RUN touch backend/__init__.py && npm run build --prefix frontend
FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend/ backend/
COPY frontend/src/locales.json frontend/src/locales.json
COPY --from=frontend /build/frontend/out frontend/out
RUN useradd -m -u 10001 appuser && mkdir -p /app/data && chown -R appuser:appuser /app/data /app/frontend/out
USER appuser
ENV DATA_DIR=/app/data
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD python -c "import os, urllib.request; urllib.request.urlopen('http://127.0.0.1:' + os.getenv('PORT','8000') + '/api/config')"
CMD ["sh", "-c", "uvicorn backend.app:app --host 0.0.0.0 --port ${PORT:-8000}"]
