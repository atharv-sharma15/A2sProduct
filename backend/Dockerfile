# Packs the CreatorAI backend into a container image.
# Build:  docker build -t creatorai-api:1.0 ./backend
# Run:    docker run --rm -p 8000:8000 -e AUTH_DEV_MODE=true creatorai-api:1.0

# 1. Start from a small official Python image (same major version as Render uses).
FROM python:3.13-slim

# 2. Don't write .pyc files; print logs straight away (so `kubectl logs` shows them).
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    # Local files (SQLite fallback, push key) go in a folder our user can write to.
    DB_PATH=/app/data/data.db

WORKDIR /app

# 3. Install libraries first. Docker caches this layer, so later code changes rebuild in seconds.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 4. Copy the code (.dockerignore keeps .env, keys and the local database out of the image).
COPY app ./app

# 5. Never run as root inside a container: create a normal user and switch to it.
RUN useradd --create-home appuser && mkdir -p /app/data && chown -R appuser /app/data
USER appuser

# 6. Document the port and say how to start the server.
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
