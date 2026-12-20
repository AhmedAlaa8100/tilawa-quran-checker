"""Write the numbers the website shows (web/public/data/results.json) from the evaluation outputs in results/.

    python export_site_data.py --results results

Collects every run's summary.csv, per-reciter WER, calibration bins, the most frequent confusions and any real-error
summaries, plus Paper 3's reported test numbers. Re-run it after new evaluations, then rebuild the site.
"""
import argparse
import csv
import json
import sys
from collections import Counter
from datetime import date
from pathlib import Path

from analyze_results import LETTER_NAMES, kind_of, letter_subs
from plot_results import run_label, short_model
from text_utils import align

PAPER_MODELS = {"JW53": "Wav2Vec2 XLSR-53 Arabic", "TA300": "Wav2Vec2 XLS-R 300M Arabic", "SVAR": "Sinai Voice Arabic",
                "WS": "Whisper small", "WM": "Whisper medium", "WL": "Whisper large", "WL3": "Whisper large-v3",
                "whisper-small-quran": "Whisper small (ours)", "whisper-turbo-quran": "Whisper large-v3-turbo (ours)"}
FLOATS = ["cosine", "tfidf_cosine", "euclidean", "wer", "cer", "cer_diacritics", "wer_diacritics", "vowelled_words",
          "detect_word", "false_alarm_word", "detect_letter", "false_alarm_letter", "detect_haraka", "false_alarm_haraka",
          "real_time_factor"]
# Paper 3 (Ara-BEST-RQ 300M + CTC), reported by its training notebook on the MASC test split.
PAPER3 = dict(model="Ara-BEST-RQ 300M + CTC", data="MASC test split (general Arabic speech)", utterances=2866, hours=3.0,
              wer=0.3405, cer=0.1135, clean=dict(wer=0.2737, cer=0.0786, n=1375), noisy=dict(wer=0.4070, cer=0.1487, n=1491),
              substitutions=5478, deletions=1337, insertions=392, words=21166, dev_wer=0.3527, epochs=15)


def read(path):
    with open(path, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def pretty(model):
    m = short_model(model)
    base, *extra = m.split("+")
    name = PAPER_MODELS.get(base, base.replace("_", "/", 1) if base.count("_") and "/" not in base else base)
    return name + "".join(f" + {e}" for e in extra)


def runs(results):
    out = []
    for s in sorted(Path(results).rglob("summary.csv")):
        tag = s.parent.relative_to(results).as_posix()
        if tag.startswith("real_errors"):
            continue
        for r in read(s):
            base, cond = kind_of(tag, r["model"])
            row = {k: float(r[k]) for k in FLOATS if r.get(k) not in (None, "")}
            row.update(id=f"{tag}/{r['model']}", label=run_label(tag, r["model"]), name=pretty(r["model"]),
                       base=base, condition=cond, ours=base in ("whisper-small-quran", "whisper-turbo-quran"), group=tag)
            out.append(row)
    return out


def reciters(results):
    out = {}
    for f in sorted(Path(results).rglob("per_reciter.csv")):
        tag = f.parent.relative_to(results).as_posix()
        for r in read(f):
            key = f"{tag}/{r['model']}"
            out.setdefault(key, []).append(dict(reciter=r["reciter"].replace("_", " ").title(), clips=int(r["clips"]),
                                                wer=float(r["wer"])))
    return out


def calibration(results):
    out = {}
    for f in sorted(Path(results).rglob("*_calibration.csv")):
        model = f.name[: -len("_calibration.csv")]
        out[short_model(model)] = [dict(bin=r["bin"], words=int(r["words"]), error_rate=float(r["error_rate"])) for r in read(f)]
    return out


def confusions(results, top=12):
    words_sub, letters, dropped, added = Counter(), Counter(), Counter(), Counter()
    for f in Path(results).rglob("*_predictions.csv"):
        if f.parent.name.startswith(("real_errors", "baseline")) or "prompt" in f.name or "beam" in f.parent.name:
            continue
        for r in read(f):
            for op, _, a, b in align(r["reference"].split(), r["hypothesis"].split()):
                if op == "sub":
                    words_sub[(a, b)] += 1
                    letters.update(letter_subs(a, b))
                elif op == "del":
                    dropped[a] += 1
                elif op == "ins":
                    added[b] += 1
    return dict(
        words=[dict(expected=a, heard=b, count=n) for (a, b), n in words_sub.most_common(top)],
        letters=[dict(expected=a, heard=b, expected_name=LETTER_NAMES.get(a, ""), heard_name=LETTER_NAMES.get(b, ""), count=n)
                 for (a, b), n in letters.most_common(top)],
        dropped=[dict(word=w, count=n) for w, n in dropped.most_common(top)],
        added=[dict(word=w, count=n) for w, n in added.most_common(top)])


def real_errors(results):
    out = []
    for f in sorted(Path(results).rglob("real_errors_summary.csv")):
        for r in read(f):
            out.append(dict(set=f.parent.name, model=pretty(r["model"]), group=r["group"], caught=int(r["caught"]),
                            mistakes=int(r["mistakes"]), false_alarms=int(r["false_alarms"]), checked=int(r["checked_words"])))
    return out


def main(a):
    sys.stdout.reconfigure(encoding="utf-8")
    data = dict(updated=date.today().isoformat(), runs=runs(a.results), reciters=reciters(a.results),
                calibration=calibration(a.results), confusions=confusions(a.results), real_errors=real_errors(a.results),
                paper3=PAPER3,
                test_sets=dict(seen=dict(clips=459, hours=1.81, reciters=9), unseen=dict(clips=1000, hours=3.48, reciters=3)))
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {out}: {len(data['runs'])} runs, {len(data['reciters'])} per-reciter tables, "
          f"{len(data['real_errors'])} real-error rows")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--results", default="results")
    p.add_argument("--out", default="web/public/data/results.json")
    main(p.parse_args())
