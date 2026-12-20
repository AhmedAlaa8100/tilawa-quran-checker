---
title: Tilawa · Quran recitation checker
emoji: 📖
colorFrom: green
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
short_description: Word-by-word and vowel-level Quran recitation checking
---

# Tilawa

Record a Quran verse and see, word by word and vowel by vowel, where the recitation differs from the text.

- Paper 2: Whisper small and Whisper large-v3-turbo fine-tuned on Quran recitation
  ([m-shalll/whisper-small-quran](https://huggingface.co/m-shalll/whisper-small-quran),
  [m-shalll/whisper-large-v3-turbo-quran](https://huggingface.co/m-shalll/whisper-large-v3-turbo-quran)).
- Paper 3: Ara-BEST-RQ 300M Conformer with a CTC head, fine-tuned on MASC.

Source code: https://github.com/AhmedAlaa8100/tilawa-quran-checker
