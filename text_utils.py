"""Arabic text normalization, edit-distance alignment, WER/CER and the paper's similarity metrics."""
import re

# Harakat, Quranic annotation marks, superscript alef and tatweel.
_DIACRITICS = re.compile(r"[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]")
_PUNCT = re.compile(r"[^\u0600-\u06FF\s]|[\u060C\u061B\u061F\u066A-\u066D\u06D4]")
# Never spoken, so removed in both modes: pause (waqf) marks, end-of-ayah sign, rub el hizb, sajdah sign,
# Arabic-Indic and extended digits (verse numbers), and tatweel (a stretching glyph).
_SILENT = re.compile(r"[\u06D6-\u06DE\u06E9\u0660-\u0669\u06F0-\u06F9\u0640]")
# Short vowels, tanwin, shadda, sukun, maddah, hamza marks and superscript alef: what B2's harakat mode compares.
HARAKAT = re.compile(r"[\u064B-\u0655\u0670]")


def normalize(text, keep_diacritics=False):
    """Light normalization for scoring. Diacritics are stripped unless keep_diacritics."""
    text = _SILENT.sub("", _PUNCT.sub(" ", text))
    if not keep_diacritics:
        text = _DIACRITICS.sub("", text)
        text = re.sub("[إأآٱ]", "ا", text).replace("ى", "ي").replace("ة", "ه")
    return " ".join(text.split())


def align(ref, hyp):
    """Levenshtein alignment of two token lists.

    Returns a list of (op, ref_index, ref_token, hyp_token) with op in ok/sub/del/ins.
    ref_index is None for insertions.
    """
    n, m = len(ref), len(hyp)
    d = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        d[i][0] = i
    for j in range(m + 1):
        d[0][j] = j
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (ref[i - 1] != hyp[j - 1]))
    ops, i, j = [], n, m
    while i or j:
        if i and j and d[i][j] == d[i - 1][j - 1] + (ref[i - 1] != hyp[j - 1]):
            ops.append(("ok" if ref[i - 1] == hyp[j - 1] else "sub", i - 1, ref[i - 1], hyp[j - 1]))
            i, j = i - 1, j - 1
        elif i and d[i][j] == d[i - 1][j] + 1:
            ops.append(("del", i - 1, ref[i - 1], None))
            i -= 1
        else:
            ops.append(("ins", None, None, hyp[j - 1]))
            j -= 1
    return ops[::-1]


def error_counts(ref, hyp):
    """(errors, reference length) for token lists."""
    return sum(op != "ok" for op, *_ in align(ref, hyp)), len(ref)


def wer(ref, hyp):
    e, n = error_counts(ref.split(), hyp.split())
    return e / max(n, 1)


def cer(ref, hyp):
    e, n = error_counts(list(ref), list(hyp))
    return e / max(n, 1)


def flagged_positions(ref, hyp):
    """Indices of reference words the aligner marks as wrong (substituted or missing)."""
    return {i for op, i, *_ in align(ref.split(), hyp.split()) if op in ("sub", "del")}


# ---- Harakat-aware comparison (checks vowels as well as letters) ----

_SUKUN = "\u0652"


def letters(word):
    """A word's letters only: the key used to align words, so a vowel difference never breaks the alignment."""
    return normalize(word)


def vowel_key(word):
    """Letters plus short vowels, tanwin, shadda, maddah and hamza marks; other Quranic marks dropped.

    Sukun is ignored, because most transcripts (and many printed texts) leave it implicit.
    Alef forms are unified like in `letters`, so only the marks decide.
    """
    word = "".join(c for c in normalize(word, keep_diacritics=True) if c != _SUKUN and (HARAKAT.match(c) or not _DIACRITICS.match(c)))
    return re.sub("[إأآٱ]", "ا", word).replace("ى", "ي").replace("ة", "ه")


def _segments(word):
    """[letter, marks] pairs of a word's vowel_key."""
    segs = []
    for c in vowel_key(word):
        if HARAKAT.match(c) and segs:
            segs[-1][1] += c
        else:
            segs.append([c, ""])
    return segs


def vowels_match(ref_word, hyp_word):
    """True when two words (already matching in letters) carry the same harakat, letter by letter.

    Only the marks the transcript actually writes are judged: a letter left bare in the transcript is skipped, and a
    letter passes when every mark written on it is also on the reference letter (a shadda written without its
    fatha is not a mistake). This also covers pausing on a word (waqf), where the reciter drops the final vowel.
    A wrong vowel (fatha written where the reference has kasra) or an extra shadda is still flagged.
    """
    rs, hs = _segments(ref_word), _segments(hyp_word)
    if [c for c, _ in rs] != [c for c, _ in hs]:  # should not happen for letter-matched words
        return vowel_key(ref_word) == vowel_key(hyp_word)
    return all(set(hm) <= set(rm) for (_, rm), (_, hm) in zip(rs, hs) if hm)


def has_harakat(word):
    return bool(HARAKAT.search(word.replace(_SUKUN, "")))


def words(text):
    """Diacritized words of a text, skipping tokens that are only marks."""
    return [w for w in normalize(text, keep_diacritics=True).split() if letters(w)]


def compare(ref, hyp, diacritics=False):
    """Word-level comparison of an expected verse and a transcript.

    Returns a list of (op, ref_index, ref_word, hyp_word), with op in ok/sub/del/ins/vowel, and words keeping
    their diacritics. Words are aligned on their letters. With diacritics=True a letter match whose harakat differ
    becomes "vowel". A transcript word with no harakat at all cannot be judged, so it stays "ok"; the base Whisper
    models rarely write vowels, so harakat mode is only meaningful with a fine-tuned model.
    ref_index counts words of `words(ref)`.
    """
    rw, hw = words(ref), words(hyp)
    out, j = [], 0
    for op, i, _, _ in align([letters(w) for w in rw], [letters(w) for w in hw]):
        r = rw[i] if i is not None else None
        h = hw[j] if op != "del" else None
        if op != "del":
            j += 1
        if op == "ok" and diacritics and has_harakat(h) and not vowels_match(r, h):
            op = "vowel"
        out.append((op, i, r, h))
    return out


def flagged(ref, hyp, diacritics=False):
    """Indices (into words(ref)) of expected words the checker marks as wrong: substituted, missing or wrong vowel."""
    return {i for op, i, *_ in compare(ref, hyp, diacritics) if op in ("sub", "del", "vowel")}


def word_error_rate(pairs, diacritics=False):
    """Corpus WER over (ref, hyp) pairs using compare(); with diacritics=True a vowel mistake counts as an error."""
    errs = n = 0
    for ref, hyp in pairs:
        errs += sum(op != "ok" for op, *_ in compare(ref, hyp, diacritics))
        n += len(words(ref))
    return errs / max(n, 1)


def similarity_scores(refs, hyps):
    """Per-pair cosine (word counts), TF-IDF cosine and Euclidean distance (TF-IDF), as in the paper.

    The paper does not say which vectors its plain cosine uses; word counts is our reading.
    IDF is fitted on all references and hypotheses of the evaluation set.
    """
    import numpy as np
    from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
    from sklearn.metrics.pairwise import paired_euclidean_distances
    from sklearn.preprocessing import normalize as l2

    corpus = list(refs) + list(hyps)
    if not any(t.strip() for t in corpus):  # sklearn refuses an empty vocabulary
        return [dict(cosine=1.0, tfidf_cosine=1.0, euclidean=0.0) for _ in refs]
    kw = dict(token_pattern=r"\S+", lowercase=False)
    counts = CountVectorizer(**kw).fit(corpus)
    tfidf = TfidfVectorizer(**kw).fit(corpus)
    cr, ch = counts.transform(refs), counts.transform(hyps)
    tr, th = tfidf.transform(refs), tfidf.transform(hyps)

    def paired_cos(a, b):
        # Row-wise dot product of L2-normalized rows; an empty text (zero vector) gets 0, not
        # the 0.5 that sklearn's paired_cosine_distances returns for zero vectors.
        return np.asarray(l2(a).multiply(l2(b)).sum(axis=1)).ravel()

    cos = paired_cos(cr, ch)
    tf_cos = paired_cos(tr, th)
    euc = paired_euclidean_distances(tr, th)
    return [dict(cosine=float(a), tfidf_cosine=float(b), euclidean=float(c)) for a, b, c in zip(cos, tf_cos, euc)]
