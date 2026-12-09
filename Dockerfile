FROM python:3.10-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=5000

WORKDIR /app

# Minimal system libraries required for headless OpenCV and ONNX Runtime CPU
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# Install lightweight CPU-only runtime dependencies
COPY requirements.deploy.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.deploy.txt

# Copy backend source files (filtered by .dockerignore)
COPY . .

# Install local Smart_cooling_edge_AI package without pulling GPU/training dependencies from setup.py
RUN pip install --no-cache-dir --no-deps -e .

EXPOSE 5000

# Single worker keeps PredictionPipeline & video state in-memory; multiple threads serve MJPEG + API concurrently
CMD ["sh", "-c", "gunicorn --bind 0.0.0.0:${PORT:-5000} --workers 1 --threads 8 --timeout 0 app:app"]
