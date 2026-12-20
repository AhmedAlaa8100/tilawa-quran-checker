"""LLM explanation of recitation mistakes (the paper's GPT-4o stage), with Gemini as an optional alternative.

Backend choice: GPT-4o when OPENAI_API_KEY is set (the paper's model, the default); otherwise Gemini when
GEMINI_API_KEY is set (a Google AI Studio key; model from GEMINI_MODEL); otherwise no explanation.
LLM_BACKEND=openai|gemini forces one when both keys are set.

Any OpenAI-compatible server works through the openai backend: set OPENAI_BASE_URL to its endpoint and
OPENAI_MODEL to its model name (for example a hosted Qwen model). LLM_NAME sets the name the site shows.
"""
import os
import re

from text_utils import compare

PROMPT = """You are a Quran recitation teacher. A student recited a verse and a speech recognizer transcribed it.
Expected verse: {ref}
What was heard: {hyp}
Word differences found by alignment (type, expected, heard):
{diff}

Types: sub = different word or letter, del = word missing, ins = extra word, vowel = same letters but different harakat.
For each difference, say in one or two short sentences which letters or vowels differ and whether the change alters
the meaning. Note that a difference may be a recognizer mistake rather than the student's. Answer in {language}, quoting
Arabic words in Arabic script."""

GEMINI_DEFAULT = "gemini-flash-latest"


def backend():
    forced = os.environ.get("LLM_BACKEND", "").lower()
    if forced in ("openai", "gemini"):
        return forced if os.environ.get("OPENAI_API_KEY" if forced == "openai" else "GEMINI_API_KEY") else None
    if os.environ.get("OPENAI_API_KEY"):
        return "openai"
    if os.environ.get("GEMINI_API_KEY"):
        return "gemini"
    return None


def model_name():
    """The model the site names next to the explanation switch, or None when none is configured."""
    which = backend()
    if which is None:
        return None
    if os.environ.get("LLM_NAME"):
        return os.environ["LLM_NAME"]
    if which == "openai":
        return os.environ.get("OPENAI_MODEL", "gpt-4o")
    return os.environ.get("GEMINI_MODEL", GEMINI_DEFAULT)


def _clean(text):
    """Drop a reasoning block that some models (Qwen3, DeepSeek-R1) write before the answer."""
    return re.sub(r"<think>.*?</think>", "", text or "", flags=re.S).strip()


def build_prompt(ref, hyp, diacritics=False, lang="en"):
    diffs = [f"{op}: {r or '-'} -> {h or '-'}" for op, _, r, h in compare(ref, hyp, diacritics) if op != "ok"]
    return PROMPT.format(ref=ref, hyp=hyp, diff="\n".join(diffs),
                         language="Arabic (Modern Standard Arabic)" if lang == "ar" else "English") if diffs else None


def explain(ref, hyp, diacritics=False, lang="en"):
    """An explanation of the differences, or None when no LLM key is configured."""
    which = backend()
    if which is None:
        return None
    prompt = build_prompt(ref, hyp, diacritics, lang)
    if prompt is None:
        return ("لا توجد فروق: التلاوة مطابقة للآية." if lang == "ar"
                else "No differences: the recitation matches the expected verse.")
    if which == "openai":
        from openai import OpenAI

        resp = OpenAI().chat.completions.create(model=os.environ.get("OPENAI_MODEL", "gpt-4o"), temperature=0,
                                                messages=[{"role": "user", "content": prompt}])
        return _clean(resp.choices[0].message.content)
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    resp = client.models.generate_content(model=os.environ.get("GEMINI_MODEL", GEMINI_DEFAULT), contents=prompt,
                                          config=types.GenerateContentConfig(temperature=0))
    return _clean(resp.text)
