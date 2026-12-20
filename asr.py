"""The paper's seven ASR models plus our fine-tuned ones, behind one transcription interface.

- `Transcriber(name)(waves)`: batch transcription (greedy or beam search), any length (chunked at 30 s).
- `lm=` (CTC models only): beam search with a KenLM n-gram of the Quran text through pyctcdecode.
- `prompts=` (Whisper only): the expected verse is given to the decoder as a text prompt, a form of LM biasing.
- `nbest(wave)` (Whisper only): the top hypotheses with per-word confidence.
"""
import math
import os

os.environ.setdefault("USE_TF", "0")  # PyTorch only: never load an installed TensorFlow/Keras

import torch  # noqa: E402
from transformers import GenerationConfig, GenerationMixin, pipeline  # noqa: E402

from audio_utils import SR, preprocess  # noqa: E402
from text_utils import normalize, words  # noqa: E402

# Names follow Table 1 of the paper.
PAPER_MODELS = {
    "JW53": "jonatasgrosman/wav2vec2-large-xlsr-53-arabic",
    "TA300": "Team-ASR-2023/wav2vec2-large-xls-r-300m-Arabic",
    "SVAR": "bakrianoo/sinai-voice-ar-stt",
    "WS": "openai/whisper-small",
    "WM": "openai/whisper-medium",
    "WL": "openai/whisper-large",
    "WL3": "openai/whisper-large-v3",
}

MAX_POSITIONS = 448  # Whisper decoder positions: prefix + prompt + output must fit
MAX_PROMPT_TOKENS = 200


def ctc_decoder(tokenizer, lm_path, alpha=0.5, beta=1.0):
    """A pyctcdecode beam-search decoder over a CTC tokenizer's vocabulary with a KenLM model (.arpa or .bin)."""
    from pyctcdecode import build_ctcdecoder

    vocab = sorted(tokenizer.get_vocab().items(), key=lambda kv: kv[1])
    labels = []
    for tok, _ in vocab:
        if tok == tokenizer.pad_token:
            labels.append("")  # the CTC blank
        elif tok == getattr(tokenizer, "word_delimiter_token", "|"):
            labels.append(" ")
        else:  # letters, and special tokens like <s> or <unk> (kept as-is: unique, and never a Quran word)
            labels.append(tok)
    unigrams = None
    uni_path = str(lm_path).rsplit(".", 1)[0] + ".unigrams.txt"
    try:
        with open(uni_path, encoding="utf-8") as f:
            unigrams = [w for w in f.read().split() if w]
    except OSError:
        pass
    try:
        import kenlm  # noqa: F401
    except ImportError as e:
        raise ImportError("--lm needs the kenlm package. It has no Windows wheel; on Linux (Kaggle/Colab) run: "
                          "pip install https://github.com/kpu/kenlm/archive/master.zip") from e
    return build_ctcdecoder(labels, kenlm_model_path=str(lm_path), unigrams=unigrams, alpha=alpha, beta=beta)


def word_confidences(text, conf_words):
    """Confidence for each word of words(text), from nbest()'s (word, confidence) list; None if they do not line up."""
    if not conf_words:
        return None
    confs = [c for w, c in conf_words for _ in words(w)]
    return confs if len(confs) == len(words(text)) else None


class Transcriber:
    """Wraps a Hugging Face ASR pipeline. Accepts a short name from PAPER_MODELS, a Hub id or a local checkpoint."""

    def __init__(self, model, device=None, num_beams=1, lm=None):
        self.name = model
        model_id = PAPER_MODELS.get(model, model)
        device = device or ("cuda" if torch.cuda.is_available() else "cpu")
        self.dtype = torch.float16 if device.startswith("cuda") else torch.float32
        kw = dict(device=device, dtype=self.dtype, chunk_length_s=30)  # chunking handles recordings longer than 30 s
        self.pipe = pipeline("automatic-speech-recognition", model=model_id, framework="pt", **kw)
        self.is_whisper = self.pipe.model.config.model_type == "whisper"
        if self.is_whisper and not hasattr(self.pipe.model.generation_config, "lang_to_id"):
            # Older fine-tunes (e.g. tarteel-ai/whisper-base-ar-quran) ship a generation config without language ids,
            # which generate(language=...) rejects; borrow the one of the OpenAI model of the same size.
            cfg = self.pipe.model.config
            size = {384: "tiny", 512: "base", 768: "small", 1024: "medium",
                    1280: "large-v3" if cfg.num_mel_bins == 128 else "large-v2"}[cfg.d_model]
            self.pipe.model.generation_config = GenerationConfig.from_pretrained(f"openai/whisper-{size}")
            if hasattr(self.pipe, "generation_config"):  # the pipeline keeps its own copy and passes it to generate()
                self.pipe.generation_config = self.pipe.model.generation_config
        if lm and not self.is_whisper:
            # Rebuild the pipeline with the decoder so it runs beam search with the LM (type "ctc_with_lm").
            decoder = ctc_decoder(self.pipe.tokenizer, lm)
            self.pipe = pipeline("automatic-speech-recognition", model=self.pipe.model, tokenizer=self.pipe.tokenizer,
                                 feature_extractor=self.pipe.feature_extractor, decoder=decoder, **kw)
        self.lm = lm if not self.is_whisper else None
        self.num_beams = num_beams
        self.gen = dict(language="arabic", task="transcribe", num_beams=num_beams, max_new_tokens=440) if self.is_whisper else None

    @property
    def model(self):
        return self.pipe.model

    def __call__(self, waves, batch_size=8, prompts=None):
        """Transcribe a list of 16 kHz float arrays (already loaded with audio_utils.load_audio).

        prompts: optional list of expected verses, one per wave (Whisper only; ignored for CTC models).
        """
        if prompts is not None and self.is_whisper:
            return [self.nbest(w, n=1, prompt=p)[0]["text"] for w, p in zip(waves, prompts)]
        inputs = [{"raw": preprocess(w), "sampling_rate": SR} for w in waves]
        kw = dict(batch_size=batch_size)
        if self.gen:
            kw["generate_kwargs"] = self.gen
        return [o["text"].strip() for o in self.pipe(inputs, **kw)]

    # ---- Whisper only: prompting, n-best and confidence ----

    def _features(self, wave):
        wave = preprocess(wave)[: 30 * SR]  # one window; the demo's verse clips are shorter than 30 s
        feats = self.pipe.feature_extractor(wave, sampling_rate=SR, return_tensors="pt").input_features
        return feats.to(self.model.device, self.dtype)

    def _prompt_ids(self, prompt):
        ids = self.pipe.tokenizer.get_prompt_ids(normalize(prompt, keep_diacritics=True), return_tensors="pt")
        if len(ids) > MAX_PROMPT_TOKENS + 1:  # keep <|startofprev|> and the end of the verse
            ids = torch.cat([ids[:1], ids[-MAX_PROMPT_TOKENS:]])
        return ids.to(self.model.device)

    @torch.no_grad()
    def nbest(self, wave, n=3, prompt=None, num_beams=None):
        """Top-n transcripts of one clip, best first.

        Each item: dict(text, score, words), where score is the mean token log-probability and words is a list of
        (word, confidence) with confidence = the lowest token probability inside the word.
        """
        if not self.is_whisper:
            raise ValueError("nbest is implemented for Whisper models only")
        beams = max(num_beams or self.num_beams, n)
        feats = self._features(wave)
        prompt_ids = self._prompt_ids(prompt) if prompt else None
        # Plain HF beam search behind an explicit decoder prefix: WhisperForConditionalGeneration.generate runs a
        # separate beam search per returned sequence (identical alternatives) and its beam_indices do not line up
        # with its scores, so token probabilities come from a teacher-forced pass instead.
        tok = self.pipe.tokenizer
        start = tok.convert_tokens_to_ids(["<|startoftranscript|>", "<|ar|>", "<|transcribe|>", "<|notimestamps|>"])
        prefix = torch.tensor(start, device=feats.device)
        if prompt_ids is not None:
            prefix = torch.cat([prompt_ids, prefix])
        # The encoder runs once; beam search and the scoring passes below reuse its output (on CPU the encoder is
        # most of the cost, and running it again per alternative made a check several times slower).
        with torch.no_grad():
            enc = self.model.get_encoder()(feats)
        seqs = GenerationMixin.generate(self.model, encoder_outputs=enc, decoder_input_ids=prefix[None],
                                        num_beams=beams, num_return_sequences=n, do_sample=False,
                                        max_new_tokens=MAX_POSITIONS - len(prefix) - 1)
        rows = []
        for seq in seqs:
            seq = seq.tolist()
            if start[-1] in seq:  # drop a returned prefix (and prompt)
                seq = seq[len(seq) - seq[::-1].index(start[-1]):]
            if tok.eos_token_id in seq:  # drop the padding after a shorter alternative
                seq = seq[: seq.index(tok.eos_token_id) + 1]
            gen = torch.tensor(seq, device=seqs.device, dtype=torch.long)
            full = torch.cat([prefix, gen])[None]
            with torch.no_grad():
                logits = self.model(encoder_outputs=enc, decoder_input_ids=full[:, :-1]).logits
            logp = torch.log_softmax(logits.float(), dim=-1).gather(-1, full[:, 1:, None])[0, :, 0]
            rows.append((gen, logp[-len(gen):] if len(gen) else logp[:0]))
        special = set(tok.all_special_ids)
        results = []
        for seq, logp in rows:
            gen = seq.tolist()
            pairs = [(t, lp) for t, lp in zip(gen, logp.tolist()) if t not in special and lp > -math.inf]
            words, cur, cur_p = [], "", 1.0
            for t, lp in pairs:
                piece = tok.decode([t])
                if piece.startswith(" ") and cur.strip():
                    words.append((cur.strip(), cur_p))
                    cur, cur_p = "", 1.0
                cur += piece
                cur_p = min(cur_p, math.exp(lp))
            if cur.strip():
                words.append((cur.strip(), cur_p))
            text = tok.decode([t for t in gen if t not in special], skip_special_tokens=True).strip()
            lps = [lp for _, lp in pairs]
            results.append(dict(text=text, score=sum(lps) / max(len(lps), 1), words=words))
        return results

    def close(self):
        del self.pipe
        torch.cuda.empty_cache()
