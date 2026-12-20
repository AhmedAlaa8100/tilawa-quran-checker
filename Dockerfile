# One image for the whole site: the React app is built in the first stage and served by the Flask API (gunicorn).
# Runs on a Hugging Face Docker Space (free CPU, 16 GB RAM) or any Docker host: docker run -p 7860:7860 tilawa

FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg libsndfile1 \
    && rm -rf /var/lib/apt/lists/*
# Hugging Face Spaces run the container as uid 1000.
RUN useradd -m -u 1000 user
WORKDIR /home/user/app

RUN pip install --no-cache-dir torch torchaudio --index-url https://download.pytorch.org/whl/cpu
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=user *.py ./
COPY --chown=user paper3 ./paper3
COPY --chown=user assets ./assets
COPY --chown=user examples ./examples
COPY --from=web --chown=user /web/dist ./web/dist

# Model cache: a volume is mounted here on the server so models survive restarts and redeploys.
RUN mkdir -p /home/user/.cache/huggingface && chown -R user:user /home/user/.cache
USER user
ENV PORT=7860 \
    HF_HOME=/home/user/.cache/huggingface \
    PYTHONUNBUFFERED=1 \
    PRELOAD=p2-small \
    MAX_LOADED=2
EXPOSE 7860
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s \
  CMD python -c "import urllib.request,os;urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','7860')+'/api/health')" || exit 1

# Models are downloaded from the Hugging Face Hub on first use (Paper 3's repo needs HF_TOKEN), not baked in.
CMD ["sh", "-c", "gunicorn -b 0.0.0.0:${PORT} -w 1 --threads 4 --timeout 300 server:app"]
