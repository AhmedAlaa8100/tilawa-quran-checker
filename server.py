"""The web app's backend: a Flask JSON API around the recitation checker, which also serves the built React site.

    python server.py                      # http://localhost:7860 (after: cd web && npm run build)
    gunicorn -b 0.0.0.0:7860 -w 1 --threads 4 --timeout 300 server:app      # how the Docker image runs it

API (all JSON):
    GET  /api/health                      status and which models are loaded
    GET  /api/models                      the models the user can choose (Paper 2 and Paper 3)
    GET  /api/surahs                      114 surahs with their verse counts
    GET  /api/verse?surah=1&ayah=2        the verse text (Tanzil, with diacritics)
    GET  /api/examples                    sample recitations bundled with the app; audio under /api/examples/<file>
    POST /api/check                       multipart: audio (file), model, expected | surah+ayah, harakat, prompt,
                                          alternatives, explain  ->  transcript, word-by-word verdicts, metrics
    POST /api/transcribe                  multipart: audio, model, alternatives  ->  transcript with per-word confidence
                                          (no expected text; the only mode for a general-Arabic model like Paper 3's)

Environment: see engines.py for model selection; OPENAI_API_KEY or GEMINI_API_KEY enable the explanation;
MAX_SECONDS (default 60) and MAX_UPLOAD_MB (default 20) limit uploads.
"""
import csv
import io
import logging
import os
import subprocess
import tempfile
import time
from pathlib import Path

import numpy as np
import soundfile as sf
from flask import Flask, abort, jsonify, request, send_from_directory

import engines
import quran
from asr import word_confidences
from audio_utils import SR, load_audio
from llm_feedback import model_name as llm_name
from llm_feedback import explain
from text_utils import cer, compare, normalize, similarity_scores, wer
from text_utils import words as text_words

ROOT = Path(__file__).parent
SITE = ROOT / "web" / "dist"
EXAMPLES = ROOT / "examples"
MAX_SECONDS = float(os.environ.get("MAX_SECONDS", "60"))
MAX_UPLOAD_MB = float(os.environ.get("MAX_UPLOAD_MB", "20"))
LOW_CONFIDENCE = 0.5
VOWELS = "\u064E\u064F\u0650"

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("server")
app = Flask(__name__, static_folder=None)
app.config["MAX_CONTENT_LENGTH"] = int(MAX_UPLOAD_MB * 1024 * 1024)


def _preload():
    """Load the models named in PRELOAD (comma-separated keys) in the background, so the first check is fast."""
    import threading

    def work():
        for key in filter(None, os.environ.get("PRELOAD", "").split(",")):
            try:
                with engines.run_lock:  # never evict a model that a request is using
                    engines.get_engine(key.strip())
                log.info("preloaded %s", key)
            except Exception:  # noqa: BLE001 - a model that fails here is reported again on use
                log.exception("preloading %s failed", key)

    threading.Thread(target=work, daemon=True).start()


_preload()


class ApiError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


@app.errorhandler(ApiError)
def api_error(e):
    return jsonify(error=str(e)), e.status


@app.errorhandler(413)
def too_large(_):
    return jsonify(error=f"The file is larger than {MAX_UPLOAD_MB:.0f} MB."), 413


# ---------------------------------------------------------------- audio

def decode(data: bytes) -> np.ndarray:
    """Any upload (wav, flac, mp3, m4a, the browser's webm/ogg recording) as 16 kHz mono float32."""
    try:
        sf.info(io.BytesIO(data))
        return load_audio(data)
    except Exception:
        pass
    with tempfile.NamedTemporaryFile(suffix=".audio", delete=False) as f:
        f.write(data)
        name = f.name
    try:
        out = subprocess.run(["ffmpeg", "-v", "error", "-i", name, "-f", "f32le", "-ac", "1", "-ar", str(SR), "pipe:1"],
                             capture_output=True, timeout=60, check=True).stdout
    except FileNotFoundError:
        raise ApiError("This audio format needs ffmpeg on the server; upload a WAV or FLAC file.", 415)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
        raise ApiError("Could not read the file as audio.", 415)
    finally:
        os.unlink(name)
    return np.frombuffer(out, dtype=np.float32).copy()


def read_audio():
    f = request.files.get("audio")
    if f is None:
        raise ApiError("Record or upload a recitation first.")
    wave = decode(f.read())
    seconds = len(wave) / SR
    if seconds < 0.3:
        raise ApiError("The recording is too short.")
    if seconds > MAX_SECONDS:
        raise ApiError(f"The recording is {seconds:.0f} s long; the limit is {MAX_SECONDS:.0f} s. Check one verse at a time.")
    if float(np.abs(wave).max()) < 1e-3:
        raise ApiError("The recording is silent. Check the microphone.")
    return wave, seconds


def flag(name, default=False):
    v = request.form.get(name)
    return default if v is None else v.lower() in ("1", "true", "yes", "on")


def pick_model():
    """The requested model's key (validated); the model itself is loaded inside run()."""
    key = request.form.get("model") or engines.enabled()[0]
    if key not in engines.enabled():
        raise ApiError(f"Unknown model: {key}")
    return key


def load(key):
    try:
        return engines.get_engine(key)
    except Exception as e:  # e.g. a private checkpoint without access
        log.exception("loading %s failed", key)
        raise ApiError(f"Could not load the model {key}: {e}", 503)


def run(key, wave, prompt, n_alt):
    """Load (if needed) and run one model. Both happen under run_lock, so a request for another model can never
    unload this one while it is transcribing."""
    with engines.run_lock:
        engine = load(key)
        t0 = time.perf_counter()
        out = engine.transcribe(wave, prompt=prompt, n_alternatives=n_alt)
    return engine, out, time.perf_counter() - t0


# ---------------------------------------------------------------- API

@app.get("/api/health")
def health():
    return jsonify(status="ok", models=engines.enabled(), loaded=engines.loaded(), llm=llm_name())


@app.get("/api/models")
def models():
    return jsonify([dict(key=k, **{f: v for f, v in engines.MODELS[k].items()}, loaded=k in engines.loaded())
                    for k in engines.enabled()])


@app.get("/api/surahs")
def surahs():
    return jsonify([dict(number=i + 1, name=name, name_ar=quran.SURAH_NAMES_AR[i], ayahs=quran.ayah_count(i + 1))
                    for i, name in enumerate(quran.SURAH_NAMES)])


@app.get("/api/verse")
def verse():
    try:
        s, a = int(request.args["surah"]), int(request.args["ayah"])
    except (KeyError, ValueError):
        raise ApiError("Give surah and ayah as numbers.")
    if not 1 <= s <= 114 or not 1 <= a <= quran.ayah_count(s):
        raise ApiError("No such verse.", 404)
    return jsonify(surah=s, ayah=a, name=quran.SURAH_NAMES[s - 1], text=quran.verse(s, a))


@app.get("/api/examples")
def examples():
    ex = EXAMPLES / "examples.csv"
    if not ex.exists():
        return jsonify([])
    with open(ex, encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    def ref(src):  # "https://everyayah.com (1:2)" -> "1:2"
        return src[src.rfind("(") + 1:-1] if src.endswith(")") else ""
    return jsonify([dict(file=r["path"], text=r["text"], reciter=r.get("reciter", ""), ref=ref(r.get("source", "")),
                         url=f"/api/examples/{r['path']}") for r in rows])


@app.get("/api/examples/<path:name>")
def example_audio(name):
    return send_from_directory(EXAMPLES, name)


@app.post("/api/transcribe")
def transcribe():
    wave, seconds = read_audio()
    n_alt = 3 if flag("alternatives", False) else 1
    engine, out, took = run(pick_model(), wave, None, n_alt)
    heard = out["text"]
    confs = word_confidences(heard, out["words"])
    heard_words = [dict(word=w, confidence=round(c, 3)) for w, c in zip(text_words(heard), confs)] if confs else []
    return jsonify(model=engine.key, model_name=engine.info["name"], paper=engine.info["paper"], heard=heard,
                   heard_words=heard_words, confidence=round(sum(confs) / len(confs), 3) if confs else None,
                   alternatives=out["alternatives"] if n_alt > 1 else [], seconds=round(seconds, 2),
                   latency=round(took, 2), rtf=round(took / seconds, 3))


def merge_boundaries(words, harakat, span=4):
    """Accept runs of words that only differ in where the spaces fall.

    Connected recitation (wasl) makes a recognizer write "قُلْهُ وَاللَّهُ" for "قُلْ هُوَ اللَّهُ": every letter right,
    the boundaries shifted. Such a run of 2-4 non-matching words is marked correct when its letters (and, with
    harakat checking, its vowels) are identical once the spaces are ignored.
    """
    def joined(ws, side, keep):
        return normalize("".join(w[side] or "" for w in ws), keep_diacritics=keep).replace(" ", "")

    out, i = [], 0
    while i < len(words):
        merged = False
        if words[i]["op"] != "ok":
            for k in range(min(len(words), i + span), i + 1, -1):
                run_ = words[i:k]
                if any(w["op"] == "ok" for w in run_) or not any(w["expected"] for w in run_):
                    continue
                if joined(run_, "expected", harakat) and joined(run_, "expected", harakat) == joined(run_, "heard", harakat):
                    heard = " ".join(w["heard"] for w in run_ if w["heard"])
                    confs = [w["confidence"] for w in run_ if w["confidence"] is not None]
                    conf = min(confs) if confs else None
                    out += [dict(op="ok", expected=w["expected"], heard=heard, confidence=conf, unsure=False)
                            for w in run_ if w["expected"]]
                    i, merged = k, True
                    break
        if not merged:
            out.append(words[i])
            i += 1
    return out


@app.post("/api/check")
def check():
    wave, seconds = read_audio()
    expected = (request.form.get("expected") or "").strip()
    if not expected and request.form.get("surah") and request.form.get("ayah"):
        expected = quran.verse(int(request.form["surah"]), int(request.form["ayah"]))
    if not expected:
        raise ApiError("Pick a verse or type the expected text.")
    key = pick_model()
    info = engines.MODELS[key]
    if info.get("task") == "transcribe":
        raise ApiError(f"{info['name']} is a general Arabic recognizer: use /api/transcribe with it.")
    harakat = flag("harakat", True) and info["diacritics"]
    use_prompt = flag("prompt") and info["prompt"]
    n_alt = 3 if flag("alternatives", True) else 1
    engine, out, took = run(key, wave, expected if use_prompt else None, n_alt)
    heard = out["text"]

    ops = compare(expected, heard, diacritics=harakat)
    confs = word_confidences(heard, out["words"])
    words, j = [], 0
    for op, _, ref_word, hyp_word in ops:
        conf = None
        if op != "del":
            conf = confs[j] if confs and j < len(confs) else None
            j += 1
        words.append(dict(op=op, expected=ref_word, heard=hyp_word, confidence=None if conf is None else round(conf, 3),
                          unsure=bool(conf is not None and op != "ok" and conf < LOW_CONFIDENCE)))
    words = merge_boundaries(words, harakat)
    heard_words = [dict(word=w, confidence=round(c, 3)) for w, c in zip(text_words(heard), confs)] if confs else []
    ref, hyp = normalize(expected), normalize(heard)
    sims = similarity_scores([ref], [hyp])[0]
    ar = request.form.get("lang") == "ar"
    t = (lambda en, a: a) if ar else (lambda en, a: en)
    notes = []
    if flag("harakat", True) and not info["diacritics"]:
        notes.append(t(f"{info['name']} writes letters without vowels, so harakat were not checked.",
                       f"النموذج {info['name']} يكتب الحروف بلا حركات، لذلك لم تُدقَّق الحركات."))
    elif harakat and not any(c in heard for c in VOWELS):
        notes.append(t("The transcript has no vowel marks, so harakat could not be checked.",
                       "النص المسموع بلا حركات، لذلك تعذّر تدقيق الحركات."))
    if flag("prompt") and not info["prompt"]:
        notes.append(t(f"{info['name']} has no verse prompt; it transcribed the audio on its own.",
                       f"النموذج {info['name']} لا يدعم تلقين الآية، فكتب الصوت وحده."))
    if use_prompt:
        notes.append(t("The verse prompt makes the model expect this verse, so it can hide a real mistake.",
                       "تلقين الآية يجعل النموذج يتوقعها، فقد يُخفي خطأً حقيقيًا."))
    if out["chunks"] > 1:
        notes.append(t(f"The audio was transcribed in {out['chunks']} parts.", f"كُتب الصوت على {out['chunks']} أجزاء."))
    explanation = None
    if flag("explain"):
        explanation = explain(expected, heard, diacritics=harakat, lang="ar" if ar else "en") or None
        if explanation is None:
            notes.append(t("No explanation service is configured on this server.", "لا توجد خدمة شرح مهيّأة على هذا الخادم."))
    return jsonify(
        model=engine.key, model_name=info["name"], expected=expected, heard=heard, harakat=harakat, prompted=use_prompt,
        words=words, heard_words=heard_words, alternatives=out["alternatives"] if n_alt > 1 else [], notes=notes, explanation=explanation,
        metrics=dict(words_wrong=sum(w["op"] in ("sub", "del", "ins") for w in words),
                     vowel_mistakes=sum(w["op"] == "vowel" for w in words) if harakat else None,
                     total_words=sum(w["op"] != "ins" for w in words), wer=wer(ref, hyp), cer=cer(ref, hyp),
                     confidence=round(sum(confs) / len(confs), 3) if confs else None,
                     cosine=sims["cosine"], tfidf_cosine=sims["tfidf_cosine"], euclidean=sims["euclidean"]),
        timing=dict(seconds=round(seconds, 2), latency=round(took, 2), rtf=round(took / seconds, 3)))


# ---------------------------------------------------------------- site

@app.get("/", defaults={"path": ""})
@app.get("/<path:path>")
def site(path):
    if path.startswith("api/"):
        abort(404)
    if not SITE.exists():
        return "The site is not built yet: cd web && npm install && npm run build", 503
    target = SITE / path
    if path and target.is_file():
        return send_from_directory(SITE, path)
    return send_from_directory(SITE, "index.html")  # client-side routes


if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--port", type=int, default=int(os.environ.get("PORT", 7860)))
    p.add_argument("--host", default="127.0.0.1")
    a = p.parse_args()
    app.run(host=a.host, port=a.port, threaded=True)
