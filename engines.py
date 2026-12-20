"""The models the web app can run, behind one interface: Paper 2 (fine-tuned Whisper, writes diacritics) and
Paper 3 (Ara-BEST-RQ 300M Conformer + CTC, plain letters).

    engine = get_engine("p2-small")
    out = engine.transcribe(wave, prompt=None, n_alternatives=3)
    # {"text": ..., "words": [(word, confidence), ...] or None, "alternatives": [{"text", "score"}], "chunks": 1}

Environment:
    ENABLED_MODELS   comma-separated keys of MODELS to offer (default: all)
    MAX_LOADED       models kept in memory at once (default 2); the least recently used one is unloaded
    P3_REPO, P3_FILE, P3_MODEL_PATH   where Paper 3's checkpoint comes from (private repo: needs HF_TOKEN)
    QUANTIZE=1       int8 for Paper 3 on CPU (smaller, faster)
"""
import os
import threading
from collections import OrderedDict

import numpy as np

from audio_utils import SR

MODELS = OrderedDict([
    ("p2-small", dict(
        paper=2, family="Whisper", name="Whisper small · fine-tuned", hub="m-shalll/whisper-small-quran",
        params="244 M", diacritics=True, prompt=True, task="check",
        summary="Whisper small fine-tuned on Quran recitation (EveryAyah). Writes full tashkeel, so it can check "
                "harakat. Fast on CPU.",
        summary_ar="نموذج Whisper small مضبوط على تلاوة القرآن (EveryAyah). يكتب التشكيل كاملًا، فيستطيع تدقيق الحركات. "
                   "سريع على المعالج.",
        wer_seen=0.112, wer_unseen=0.097)),
    ("p2-turbo", dict(
        paper=2, family="Whisper", name="Whisper large-v3-turbo · fine-tuned", hub="m-shalll/whisper-large-v3-turbo-quran",
        params="809 M", diacritics=True, prompt=True, task="check",
        summary="The most accurate model: Whisper large-v3-turbo fine-tuned on Quran recitation. About 3x slower "
                "than small on CPU.",
        summary_ar="الأدق: نموذج Whisper large-v3-turbo مضبوط على تلاوة القرآن. أبطأ من small بنحو ثلاث مرات على المعالج.",
        wer_seen=0.053, wer_unseen=0.039)),
    ("p3-arabestrq", dict(
        paper=3, family="Ara-BEST-RQ", name="Ara-BEST-RQ 300M + CTC", hub=os.environ.get("P3_REPO", "Mihos/arabic-asr-arabestrq"),
        params="300 M", diacritics=False, prompt=False, task="transcribe",
        summary="Paper 3: a self-supervised Arabic Conformer (Ara-BEST-RQ, 5.6k h of Arabic speech) with a CTC head, "
                "fine-tuned on MASC, a general (non-Quranic) Arabic corpus. Writes letters without vowels.",
        summary_ar="الورقة 3: نموذج Conformer عربي ذاتي التعلّم (Ara-BEST-RQ، 5600 ساعة من الكلام العربي) برأس CTC، "
                   "مضبوط على MASC، وهي مدونة عربية عامة (غير قرآنية). يكتب الحروف بلا حركات.",
        wer_masc=0.3405)),
])


def enabled():
    keys = [k.strip() for k in os.environ.get("ENABLED_MODELS", "").split(",") if k.strip()]
    return [k for k in (keys or MODELS) if k in MODELS]


class WhisperEngine:
    def __init__(self, key):
        from asr import Transcriber
        self.key, self.info = key, MODELS[key]
        self.asr = Transcriber(os.environ.get(f"{key.upper().replace('-', '_')}_PATH", self.info["hub"]))

    def transcribe(self, wave, prompt=None, n_alternatives=3):
        if len(wave) <= 30 * SR:
            hyps = self.asr.nbest(wave, n=max(n_alternatives, 1), prompt=prompt)
            return dict(text=hyps[0]["text"], words=hyps[0]["words"], chunks=1,
                        alternatives=[dict(text=h["text"], score=round(h["score"], 3)) for h in hyps])
        # longer than one Whisper window: chunked transcription, without confidence or alternatives
        text = self.asr([wave], prompts=[prompt] if prompt else None)[0]
        return dict(text=text, words=None, alternatives=[], chunks=int(np.ceil(len(wave) / (30 * SR))))

    def close(self):
        self.asr.close()


class ArabestrqEngine:
    def __init__(self, key):
        import torch
        from paper3.asr_common import load_model
        self.key, self.info = key, MODELS[key]
        path = os.environ.get("P3_MODEL_PATH")
        if not path:
            from huggingface_hub import hf_hub_download
            path = hf_hub_download(self.info["hub"], os.environ.get("P3_FILE", "best.pt"),
                                   token=os.environ.get("HF_TOKEN") or None)
        self.torch = torch
        self.model, self.sp, _ = load_model(path, "cpu", quantize=os.environ.get("QUANTIZE") == "1")

    def transcribe(self, wave, prompt=None, n_alternatives=3):
        from paper3.asr_common import transcribe_long_detailed
        with self.torch.inference_mode():
            r, chunks = transcribe_long_detailed(self.model, self.sp, self.torch.from_numpy(np.asarray(wave, np.float32)),
                                                 nbest=n_alternatives if n_alternatives > 1 else 0)
        return dict(text=r["text"], words=[(w["word"], w["confidence"]) for w in r["words"]], chunks=chunks,
                    alternatives=[dict(text=a["text"], score=a["probability"]) for a in r["alternatives"]])

    def close(self):
        del self.model


_loaded = OrderedDict()
_load_lock = threading.Lock()
run_lock = threading.Lock()  # one transcription at a time: a CPU host is saturated by one


def get_engine(key):
    if key not in enabled():
        raise KeyError(key)
    with _load_lock:
        if key in _loaded:
            _loaded.move_to_end(key)
            return _loaded[key]
        while len(_loaded) >= int(os.environ.get("MAX_LOADED", "2")):
            _, old = _loaded.popitem(last=False)
            old.close()
        cls = ArabestrqEngine if MODELS[key]["paper"] == 3 else WhisperEngine
        _loaded[key] = cls(key)
        return _loaded[key]


def loaded():
    return list(_loaded)
