# Paper 3 (Ara-BEST-RQ 300M + CTC) inference code, from the team's Speech-ASR repo, branch Paper3,
# asr_service/asr_service/asr_common.py. Kept as is so its checkpoints load unchanged.
"""Shared code: Arabic text normalisation, Ara-BEST-RQ CTC model, data loading, decoding.

Model = Ara-BEST-RQ Conformer encoder (SpeechBrain) + 3-layer feed-forward net + CTC head,
following the ASR fine-tuning setup described in the Ara-BEST-RQ paper.
"""
import csv
import random
import re
from pathlib import Path

import sentencepiece as spm
import soundfile as sf
import torch
import torch.nn as nn
import torchaudio.functional as AF

from speechbrain.lobes.features import Fbank
from speechbrain.lobes.models.convolution import ConvolutionFrontEnd
from speechbrain.lobes.models.transformer.TransformerASR import (
    EncoderWrapper,
    TransformerASR,
)
from speechbrain.processing.features import InputNormalization

SAMPLE_RATE = 16000
PAD_TO_DIVISIBLE_BY = 4

# --------------------------------------------------------------------------- text
_TASHKEEL = re.compile(r"[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]")
_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
_PERSIAN = str.maketrans("کیگپچڤژ", "كيكبجفز")
_ALEF = re.compile("[إأآٱ]")
_KEEP = re.compile(r"[^\u0621-\u063A\u0641-\u064A0-9 ]")


def normalize_text(s: str) -> str:
    """Strip diacritics/tatweel, unify alef/ya/ta-marbuta, drop punctuation and Latin."""
    s = s.translate(_DIGITS).translate(_PERSIAN)
    s = _TASHKEEL.sub("", s).replace("\u0640", "")
    s = _ALEF.sub("ا", s)
    s = s.replace("ى", "ي").replace("ة", "ه")
    s = _KEEP.sub(" ", s)
    return re.sub(r"\s+", " ", s).strip()


# -------------------------------------------------------------------------- model
def build_encoder(tiny: bool = False):
    """Encoder exactly as in hybrid_300M.yaml (tiny=True: small random model for tests)."""
    d_model, n_layers, d_ffn, nhead = (128, 2, 256, 4) if tiny else (848, 24, 2048, 8)
    compute_features = Fbank(
        sample_rate=SAMPLE_RATE, n_fft=400, n_mels=80, hop_length=10, win_length=25
    )
    normalize = InputNormalization(norm_type="sentence")
    cnn = ConvolutionFrontEnd(
        input_shape=(8, 10, 80), num_blocks=2, num_layers_per_block=1,
        out_channels=(128, 64), kernel_sizes=(3, 3), strides=(2, 2),
        residuals=(False, False),
    )
    transformer = TransformerASR(
        input_size=1280, tgt_vocab=5000, d_model=d_model, nhead=nhead,
        num_encoder_layers=n_layers, num_decoder_layers=0, d_ffn=d_ffn, dropout=0.1,
        activation=nn.GELU, conformer_activation=nn.GELU, encoder_module="conformer",
        attention_type="RelPosMHAXL", normalize_before=True, causal=False,
        layerdrop_prob=0.0,
    )
    encoder = nn.ModuleList([cnn, EncoderWrapper(transformer)])
    return compute_features, normalize, encoder, d_model


class CTCASR(nn.Module):
    def __init__(self, vocab_size: int, tiny: bool = False, head_dim: int = 1024,
                 dropout: float = 0.15):
        super().__init__()
        self.vocab_size, self.tiny, self.head_dim = vocab_size, tiny, head_dim
        self.blank = vocab_size  # CTC blank = last index
        self.compute_features, self.normalize, self.encoder, d = build_encoder(tiny)
        layers, in_dim = [], d
        for _ in range(3):
            layers += [nn.Linear(in_dim, head_dim), nn.LayerNorm(head_dim),
                       nn.LeakyReLU(), nn.Dropout(dropout)]
            in_dim = head_dim
        self.head = nn.Sequential(*layers)
        self.out = nn.Linear(head_dim, vocab_size + 1)

    def config(self):
        return {"vocab_size": self.vocab_size, "tiny": self.tiny, "head_dim": self.head_dim}

    def load_pretrained_encoder(self, ckpt_dir):
        ckpt_dir = Path(ckpt_dir)
        state = torch.load(ckpt_dir / "model.ckpt", map_location="cpu")
        self.encoder.load_state_dict(state)  # strict: raises on any mismatch
        norm = ckpt_dir / "normalizer.ckpt"
        if norm.exists():
            try:
                self.normalize._load(str(norm))
            except Exception as e:  # sentence-norm stats are per utterance anyway
                print(f"normalizer.ckpt skipped: {e}")

    @staticmethod
    def _specaugment(feats, n_freq=2, max_f=15, n_time=None, max_t=40):
        B, T, F = feats.shape
        n_time = n_time if n_time is not None else max(1, T // 120)
        for b in range(B):
            for _ in range(n_freq):
                w = random.randint(0, max_f)
                f0 = random.randint(0, max(0, F - w))
                feats[b, :, f0:f0 + w] = 0
            for _ in range(n_time):
                w = random.randint(0, min(max_t, max(1, T // 5)))
                t0 = random.randint(0, max(0, T - w))
                feats[b, t0:t0 + w, :] = 0
        return feats

    def forward(self, wavs, wav_lens, specaug=False, freeze_encoder=False):
        """wavs: (B, samples) float; wav_lens: (B,) relative lengths in (0, 1].
        Returns logits (B, T', vocab+1) and absolute output lengths (B,)."""
        with torch.no_grad(), torch.autocast(device_type=wavs.device.type, enabled=False):
            feats = self.compute_features(wavs.float())
            feats = self.normalize(feats, wav_lens)
            if specaug:
                feats = self._specaugment(feats)
            pad = (-feats.shape[1]) % PAD_TO_DIVISIBLE_BY
            if pad:
                feats = nn.functional.pad(feats, (0, 0, 0, pad))
        with torch.set_grad_enabled(torch.is_grad_enabled() and not freeze_encoder):
            enc = self.encoder[1](self.encoder[0](feats), wav_lens)
        logits = self.out(self.head(enc))
        out_lens = torch.round(wav_lens * logits.shape[1]).long().clamp(1, logits.shape[1])
        return logits, out_lens


# ------------------------------------------------------------------------ decoding
def greedy_ctc(logits, out_lens, blank):
    """Argmax + collapse repeats + drop blanks. Returns list of id lists."""
    best = logits.argmax(-1).cpu()
    res = []
    for seq, n in zip(best, out_lens.cpu()):
        prev, ids = -1, []
        for t in seq[:n].tolist():
            if t != prev and t != blank:
                ids.append(t)
            prev = t
        res.append(ids)
    return res


def ids_to_text(sp, ids):
    return normalize_text(sp.decode_ids(ids).replace("⁇", " "))


# --------------------------------------------------------------------------- data
def read_manifest(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def load_audio(path):
    wav, sr = sf.read(path, dtype="float32", always_2d=True)
    wav = torch.from_numpy(wav).mean(dim=1)
    if sr != SAMPLE_RATE:
        wav = AF.resample(wav, sr, SAMPLE_RATE)
    return wav


class ManifestDataset(torch.utils.data.Dataset):
    def __init__(self, manifest, sp=None):
        self.rows = read_manifest(manifest) if not isinstance(manifest, list) else manifest
        self.sp = sp

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, i):
        r = self.rows[i]
        ids = self.sp.encode(r["text"]) if self.sp is not None else []
        return {"wav": load_audio(r["wav"]), "ids": ids, "row": r}

    def durations(self):
        return [float(r["duration"]) for r in self.rows]


def collate(batch):
    lens = torch.tensor([len(b["wav"]) for b in batch])
    wavs = torch.zeros(len(batch), int(lens.max()))
    for i, b in enumerate(batch):
        wavs[i, : len(b["wav"])] = b["wav"]
    return {"wavs": wavs, "wav_lens": lens.float() / lens.max(),
            "ids": [b["ids"] for b in batch], "rows": [b["row"] for b in batch]}


class DurationBatchSampler:
    """Batches of similar-length clips whose padded duration is <= max_sec."""

    def __init__(self, durations, max_sec, shuffle=True, seed=0, chunk=2000):
        self.d, self.max_sec, self.shuffle, self.seed, self.chunk = (
            durations, max_sec, shuffle, seed, chunk)
        self.epoch = 0
        self._len = len(self._make(False))

    def _make(self, shuffle):
        rng = random.Random(self.seed + self.epoch)
        idx = list(range(len(self.d)))
        if shuffle:
            rng.shuffle(idx)
        batches = []
        for s in range(0, len(idx), self.chunk):
            cur, cur_max = [], 0.0
            for i in sorted(idx[s:s + self.chunk], key=lambda k: self.d[k]):
                m = max(cur_max, self.d[i])
                if cur and (len(cur) + 1) * m > self.max_sec:
                    batches.append(cur)
                    cur, cur_max = [i], self.d[i]
                else:
                    cur.append(i)
                    cur_max = m
            if cur:
                batches.append(cur)
        if shuffle:
            rng.shuffle(batches)
        return batches

    def set_epoch(self, e):
        self.epoch = e

    def __iter__(self):
        return iter(self._make(self.shuffle))

    def __len__(self):
        return self._len


# --------------------------------------------------------------- checkpoint helpers
def save_model(path, model, sp_bytes, extra=None):
    torch.save({"model": model.state_dict(), "config": model.config(),
                "spm": sp_bytes, **(extra or {})}, path)


def load_model(path, device="cpu", quantize=False):
    """Load a checkpoint written by save_model. quantize=True applies int8 dynamic
    quantisation to the Linear layers (CPU only; smaller and usually faster)."""
    ck = torch.load(path, map_location="cpu")
    model = CTCASR(**ck["config"])
    model.load_state_dict(ck["model"])  # also accepts fp16 checkpoints (copied into fp32)
    model.eval()
    if quantize:
        model = torch.ao.quantization.quantize_dynamic(model, {nn.Linear}, dtype=torch.qint8)
    else:
        model.to(device)
    sp = spm.SentencePieceProcessor(model_proto=ck["spm"])
    return model, sp, ck


@torch.no_grad()
def transcribe_wav(model, sp, wav, device="cpu"):
    """wav: 1-D float tensor at 16 kHz, ideally <= ~15 s (the length seen in training).
    Returns (text, confidence); confidence is the mean top-1 probability over the
    frames where a token was emitted (0.0 if nothing was recognised)."""
    wavs = wav.unsqueeze(0).to(device)
    lens = torch.ones(1, device=device)
    logits, out_lens = model(wavs, lens)
    ids = greedy_ctc(logits, out_lens, model.blank)[0]
    probs = logits.float().softmax(-1)[0, : int(out_lens[0])]
    top, idx = probs.max(-1)
    emitted = idx != model.blank
    conf = float(top[emitted].mean()) if bool(emitted.any()) else 0.0
    return ids_to_text(sp, ids), conf


def split_audio(wav, max_sec=15.0, search_sec=3.0, min_tail_sec=0.3, sr=SAMPLE_RATE):
    """Cut long audio into chunks of at most ~max_sec, placing each cut at the quietest
    50 ms frame in the last search_sec of the window so words are rarely split."""
    max_n, search_n, frame = int(max_sec * sr), int(search_sec * sr), int(0.05 * sr)
    if len(wav) <= max_n:
        return [wav]
    chunks, start = [], 0
    while len(wav) - start > max_n:
        lo = start + max_n - search_n
        seg = wav[lo:start + max_n]
        n = len(seg) // frame
        energy = seg[: n * frame].reshape(n, frame).pow(2).mean(1)
        cut = lo + int(energy.argmin()) * frame + frame // 2
        chunks.append(wav[start:cut])
        start = cut
    tail = wav[start:]
    if len(tail) < int(min_tail_sec * sr) and chunks:
        chunks[-1] = torch.cat([chunks[-1], tail])
    else:
        chunks.append(tail)
    return chunks


def transcribe_long(model, sp, wav, device="cpu", max_sec=15.0):
    """Transcribe audio of any length. Returns (text, confidence, n_chunks)."""
    texts, confs = [], []
    chunks = split_audio(wav, max_sec=max_sec)
    for c in chunks:
        if len(c) < int(0.2 * SAMPLE_RATE):
            continue
        t, conf = transcribe_wav(model, sp, c, device)
        if t:
            texts.append(t)
            confs.append(conf)
    text = " ".join(texts)
    return text, (sum(confs) / len(confs) if confs else 0.0), len(chunks)


# ------------------------------------------------- confidence scores and alternatives
def ctc_prefix_beam_search(log_probs, blank, beam=8, nbest=3, prune_k=10):
    """CTC prefix beam search (no language model).

    log_probs: (T, V) tensor of log-softmax outputs. Each frame only expands the
    prune_k most likely tokens (plus blank), which keeps it fast on CPU.
    Returns up to `nbest` (token_id_list, probability) pairs; the probabilities are
    the hypotheses' scores renormalised over the beams kept, so they are relative
    values that sum to 1 over the returned list, not absolute probabilities."""
    import math
    lp = log_probs.float().cpu()
    NEG = -1e30

    def lse(a, b):
        if a < b:
            a, b = b, a
        return a if b <= NEG else a + math.log1p(math.exp(b - a))

    beams = {(): (0.0, NEG)}  # prefix -> (log p ending in blank, log p ending in non-blank)
    for t in range(lp.shape[0]):
        row = lp[t]
        top = set(row.topk(min(prune_k, row.numel())).indices.tolist())
        top.add(blank)
        nxt = {}

        def add(prefix, pb, pnb):
            ob, onb = nxt.get(prefix, (NEG, NEG))
            nxt[prefix] = (lse(ob, pb), lse(onb, pnb))

        for prefix, (pb, pnb) in beams.items():
            total = lse(pb, pnb)
            for c in top:
                p = float(row[c])
                if c == blank:
                    add(prefix, total + p, NEG)
                elif prefix and prefix[-1] == c:
                    add(prefix, NEG, pnb + p)                  # repeat without blank: same prefix
                    add(prefix + (c,), NEG, pb + p)            # repeat after blank: new token
                else:
                    add(prefix + (c,), NEG, total + p)
        beams = dict(sorted(nxt.items(), key=lambda kv: -lse(*kv[1]))[:beam])
    ranked = sorted(((lse(*v), k) for k, v in beams.items()), reverse=True)[:nbest]
    if not ranked:
        return []
    m = ranked[0][0]
    z = sum(math.exp(s - m) for s, _ in ranked)
    return [(list(k), math.exp(s - m) / z) for s, k in ranked]


def _words_with_confidence(sp, ids, probs):
    """Group greedy tokens into words. A word's confidence is the lowest token
    probability inside it (one doubtful token makes the whole word doubtful)."""
    words, cur, cur_p = [], "", []

    def flush():
        w = normalize_text(cur)
        if w:
            words.append({"word": w, "confidence": round(min(cur_p), 4)})

    for i, p in zip(ids, probs):
        piece = sp.id_to_piece(i)
        if piece.startswith("▁") and cur:
            flush()
            cur, cur_p = "", []
        cur += piece.replace("▁", "")
        cur_p.append(p)
    if cur_p:
        flush()
    return words


@torch.no_grad()
def transcribe_detailed(model, sp, wav, device="cpu", nbest=3, beam=8):
    """One clip (<= ~15 s). Returns dict(text, words=[{word, confidence}], confidence,
    alternatives=[{text, probability}]). Text and word scores come from greedy decoding;
    alternatives come from CTC prefix beam search (set nbest=0 to skip it)."""
    logits, out_lens = model(wav.unsqueeze(0).to(device), torch.ones(1, device=device))
    n = int(out_lens[0])
    log_probs = logits.float().log_softmax(-1)[0, :n]
    probs = log_probs.exp()
    top, idx = probs.max(-1)
    ids, tok_p, prev = [], [], -1
    for t, (k, p) in enumerate(zip(idx.tolist(), top.tolist())):
        if k != prev and k != model.blank:
            ids.append(k)
            tok_p.append(p)
        prev = k
    words = _words_with_confidence(sp, ids, tok_p)
    alts = []
    if nbest:
        for hyp, pr in ctc_prefix_beam_search(log_probs, model.blank, beam, nbest):
            alts.append({"text": ids_to_text(sp, hyp), "probability": round(pr, 4)})
    return {"text": " ".join(w["word"] for w in words), "words": words,
            "token_probs": tok_p, "alternatives": alts}


def transcribe_long_detailed(model, sp, wav, device="cpu", max_sec=15.0, nbest=3):
    """Any length. Alternatives are returned only for single-chunk audio, because
    combining n-best lists across chunks would multiply the combinations.
    Returns (dict(text, words, confidence, alternatives), n_chunks)."""
    chunks = split_audio(wav, max_sec=max_sec)
    words, probs, alts = [], [], []
    for c in chunks:
        if len(c) < int(0.2 * SAMPLE_RATE):
            continue
        r = transcribe_detailed(model, sp, c, device, nbest=nbest if len(chunks) == 1 else 0)
        words += r["words"]
        probs += r["token_probs"]
        alts = r["alternatives"]
    return {"text": " ".join(w["word"] for w in words), "words": words,
            "confidence": sum(probs) / len(probs) if probs else 0.0,
            "alternatives": alts}, len(chunks)
