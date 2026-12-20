"""Audio loading, normalization and augmentation. Feature extraction (log-Mel) is done by Whisper's feature extractor."""
import io

import librosa
import numpy as np
import soundfile as sf

SR = 16000


def load_audio(src):
    """Load a file path or raw bytes as mono float32 at 16 kHz."""
    if isinstance(src, (bytes, bytearray)):
        wave, sr = sf.read(io.BytesIO(src), dtype="float32", always_2d=True)
        wave = wave.mean(axis=1)
        return librosa.resample(wave, orig_sr=sr, target_sr=SR) if sr != SR else wave
    return librosa.load(src, sr=SR, mono=True)[0]


def normalize_loudness(wave, target_rms=0.1):
    rms = np.sqrt(np.mean(wave**2)) + 1e-8
    return np.clip(wave * (target_rms / rms), -1.0, 1.0).astype(np.float32)


def trim_silence(wave, top_db=35):
    return librosa.effects.trim(wave, top_db=top_db)[0]


def augment(wave, rng):
    """Random speed perturbation (0.9-1.1x), gain, and background noise at 10-30 dB SNR."""
    # Never slow a clip past Whisper's 30 s window: the feature extractor would cut the audio but keep the full label.
    speed = rng.uniform(max(0.9, len(wave) / (30 * SR)), 1.1)
    # Kaldi-style speed perturbation: resample, then treat as 16 kHz (changes tempo and pitch).
    wave = librosa.resample(wave, orig_sr=SR, target_sr=int(SR / speed))
    wave = wave * rng.uniform(0.6, 1.2)
    snr_db = rng.uniform(10, 30)
    noise_power = np.mean(wave**2) / (10 ** (snr_db / 10))
    wave = wave + rng.normal(0, np.sqrt(noise_power), size=wave.shape)
    return np.clip(wave, -1.0, 1.0).astype(np.float32)


def preprocess(wave):
    """The fixed pipeline applied to every clip at train and test time."""
    return normalize_loudness(trim_silence(wave))
