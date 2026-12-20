# Tilawa · Quran recitation checker

Record a Quran verse and see, word by word and vowel by vowel, where the recitation differs from the text.

Tilawa is the deployed web app of our Speech Processing course project (Faculty of Engineering, Alexandria
University). It serves two published methods for Arabic speech recognition side by side, and the user picks the model:

| Model | Paper | What it checks | Accuracy |
|---|---|---|---|
| Whisper small, fine-tuned on Quran recitation | Paper 2 | words, letters and harakat | 11.2% WER (seen reciters), 9.7% (unseen) |
| Whisper large-v3-turbo, fine-tuned | Paper 2 | words, letters and harakat | 5.3% WER (seen), 3.9% (unseen) |
| Ara-BEST-RQ 300M Conformer + CTC | Paper 3 | words and letters (no vowels) | 34.1% WER on MASC (general Arabic) |

- Paper 2: M. Çalık, Z. H. Kilimci, A. Küçükmanisa, "Detection of pronunciation errors in Arabic sentences using LLM
  with voice-based transformer models", Kocaeli Journal of Science and Engineering, 2026
  ([doi:10.34088/kojose.1867692](https://doi.org/10.34088/kojose.1867692)). Training and evaluation code:
  [m-shalll/Quran-Recitation-ASR](https://github.com/m-shalll/Quran-Recitation-ASR).
- Paper 3: Ara-BEST-RQ with a CTC head fine-tuned on MASC. Training code:
  [MahmoudWaleed1/Speech-ASR, Paper3 branch](https://github.com/MahmoudWaleed1/Speech-ASR/tree/Paper3).

Team: Ahmed Alaa (8578), Hossam Eldin Elshazly (8971), Mahmoud Waleed (8958), Mohamed Ahmed Shal (8909).

## What the site does

- **Check a recitation**: pick a surah and ayah (or type the text), record in the browser or upload a file, choose a
  model. Every word comes back marked correct, wrong, missing, extra or mis-vowelled, with the recognizer's
  confidence; low-confidence words are outlined so a recognition error is not mistaken for the reciter's. Options:
  harakat checking, a verse prompt, alternative transcripts, and an AI explanation when an LLM key is configured.
- **Results**: the evaluation dashboard for both papers (WER/CER, the paper's similarity scores, seen vs unseen
  reciters, decoding options, the planted-mistake test, per-reciter WER, confidence calibration, confusions).
- **How it works** and **About**.

## Architecture

```
browser ──► Flask API (server.py, gunicorn) ──► engines.py ──► Whisper (transformers)      Paper 2
   ▲              │                                       └──► Ara-BEST-RQ (SpeechBrain) Paper 3
   └── React site (web/, built to web/dist and served by the same Flask app)
```

- `web/`: React 19 + TypeScript + Vite, built with the [Astryx](https://github.com/meta/astryx) design system
  (matcha theme) and recharts. Pages: `src/pages`, the checker's pieces: `src/components`.
- `server.py`: JSON API (`/api/health`, `/api/models`, `/api/surahs`, `/api/verse`, `/api/examples`,
  `/api/transcribe`, `/api/check`) and the built site. Browser recordings (WebM/Opus) are decoded with ffmpeg.
- `engines.py`: the model registry. Models load on first use from the Hugging Face Hub and at most `MAX_LOADED` stay
  in memory.
- `paper3/asr_common.py`: Paper 3's model definition and decoder, copied unchanged from its repository so its
  checkpoint loads as is.
- `asr.py`, `audio_utils.py`, `text_utils.py`, `quran.py`, `llm_feedback.py`: shared with the research repository.
- `export_site_data.py`: rebuilds `web/public/data/results.json` from the research repository's `results/` folder.

## Run it locally

```powershell
pip install torch torchaudio --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
cd web; npm ci; npm run build; cd ..
python server.py          # http://localhost:7860
```

For frontend work, run `python server.py` and, in another terminal, `cd web; npm run dev` (Vite proxies `/api`).

## Deploy

The `Dockerfile` builds the site in a Node stage and runs everything in one Python image with gunicorn on port 7860.

**Production: Azure VM with your own domain** (see [DEPLOY.md](DEPLOY.md); live at https://tilawa-quran.live). `deploy/` holds a Docker Compose stack
with Caddy for automatic HTTPS. The GitHub Actions workflow (`.github/workflows/deploy.yml`) checks the code, builds
the image, pushes it to GitHub Container Registry and updates the server over SSH on every push to `main`.

**Alternative: Hugging Face Docker Space** (needs Hugging Face PRO):

```powershell
$env:HF_TOKEN = "<write token>"     # in your own terminal; never commit it
python deploy_space.py --space <owner>/tilawa
```

Then add the secrets in the Space settings:

| Secret | Needed for |
|---|---|
| `HF_TOKEN` | the Paper 3 model, whose checkpoint repository is private (read access is enough) |
| `OPENAI_API_KEY` or `GEMINI_API_KEY` | optional AI explanation |

Without `HF_TOKEN` the Paper 3 model reports itself unavailable and the Paper 2 models still work. The same image runs
on any Docker host: `docker build -t tilawa .` then `docker run -p 7860:7860 -e HF_TOKEN tilawa`.

### Settings (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `ENABLED_MODELS` | all three | comma-separated model keys: `p2-small`, `p2-turbo`, `p3-arabestrq` |
| `PRELOAD` | `p2-small` (in Docker) | models loaded at startup |
| `MAX_LOADED` | 2 | models kept in memory at once |
| `MAX_SECONDS` / `MAX_UPLOAD_MB` | 60 / 20 | limits on uploaded audio |
| `P3_REPO`, `P3_FILE`, `P3_MODEL_PATH`, `QUANTIZE` | | where the Paper 3 checkpoint comes from, and int8 quantisation |

## Data and credits

Recitation audio: EveryAyah (Tarteel AI). Quran text: Tanzil Project (CC BY 3.0). Paper 3 data: MASC. Base models:
OpenAI Whisper, Ara-BEST-RQ (Elyadata). Recordings are processed in memory and never stored.
