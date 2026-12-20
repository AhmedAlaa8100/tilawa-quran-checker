"""LLM explanation of recitation mistakes (the paper's GPT-4o stage), with Gemini as an optional alternative.

Backend choice: GPT-4o when OPENAI_API_KEY is set (the paper's model, the default); otherwise Gemini when
GEMINI_API_KEY is set (a Google AI Studio key; model from GEMINI_MODEL); otherwise no explanation.
LLM_BACKEND=openai|gemini forces one when both keys are set.
"""
import os

from text_utils import compare

PROMPT = """You are a Quran recitation teacher. A student recited a verse and a speech recognizer transcribed it.
Expected verse: {ref}
What was heard: {hyp}
Word differences found by alignment (type, expected, heard):
{diff}

Types: sub = different word or letter, del = word missing, ins = extra word, vowel = same letters but different harakat.
For each difference, say in one or two short sentences which letters or vowels differ and whether the change alters
the meaning. Note that a difference may be a recognizer mistake rather than the student's. Answer in English, quoting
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


def build_prompt(ref, hyp, diacritics=False):
    diffs = [f"{op}: {r or '-'} -> {h or '-'}" for op, _, r, h in compare(ref, hyp, diacritics) if op != "ok"]
    return PROMPT.format(ref=ref, hyp=hyp, diff="\n".join(diffs)) if diffs else None


def explain(ref, hyp, diacritics=False):
    """An explanation of the differences, or None when no LLM key is configured."""
    which = backend()
    if which is None:
        return None
    prompt = build_prompt(ref, hyp, diacritics)
    if prompt is None:
        return "No differences: the recitation matches the expected verse."
    if which == "openai":
        from openai import OpenAI

        resp = OpenAI().chat.completions.create(model=os.environ.get("OPENAI_MODEL", "gpt-4o"), temperature=0,
                                                messages=[{"role": "user", "content": prompt}])
        return resp.choices[0].message.content
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    resp = client.models.generate_content(model=os.environ.get("GEMINI_MODEL", GEMINI_DEFAULT), contents=prompt,
                                          config=types.GenerateContentConfig(temperature=0))
    return resp.text
