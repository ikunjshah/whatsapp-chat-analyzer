"""Build a small hand-labelled gold test set from your own chat export, locally.

Synthetic test data flatters a model, so the honest number is accuracy on real
messages labelled by a person. This script samples messages from an export into a
TSV you correct by hand, then converts it to data/gold/gold.jsonl. Both files stay
in data/, which is git-ignored: real chats never leave your machine or enter the repo.

    python scripts/label_gold.py sample path/to/_chat.txt --n 300
    (edit data/gold/to_label.tsv: set the label column to en, hi, gu or leave it empty)
    python scripts/label_gold.py import
"""

from __future__ import annotations

import argparse
import json
import random
import sys
from pathlib import Path

import regex

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from vaato_lid.text import is_latin, tokenize  # noqa: E402

GOLD = ROOT / "data" / "gold"
HEADER = regex.compile(r"^\u200e?\[?\d{1,4}[./-]\d{1,2}[./-]\d{1,4},?\s+\d{1,2}[:.]\d{2}.*?(?:\]\s*|\s[-–]\s)(?:-\s*)?([^:]{1,80}):\s(.*)$")
SKIP = regex.compile(r"omitted>?$|^<|deleted|^\[Call\]|https?://", regex.IGNORECASE)


def sample(path: Path, n: int, seed: int) -> None:
    msgs = []
    for line in path.read_text(encoding="utf-8").splitlines():
        m = HEADER.match(line.replace("\u202f", " "))
        if m and not SKIP.search(m.group(2)):
            toks = tokenize(m.group(2))
            if len([t for t in toks if is_latin(t)]) >= 3:
                msgs.append(toks)
    random.Random(seed).shuffle(msgs)
    GOLD.mkdir(parents=True, exist_ok=True)
    out = GOLD / "to_label.tsv"
    with open(out, "w", encoding="utf-8") as f:
        f.write("# message_id\ttoken\tlabel (en / hi / gu / empty for names, numbers, laughs)\n")
        for mi, toks in enumerate(msgs[:n]):
            for t in toks:
                f.write(f"{mi}\t{t}\t\n")
            f.write("\n")
    print(f"Wrote {min(n, len(msgs))} messages to {out}. Fill in the third column, then run: label_gold.py import")


def import_tsv() -> None:
    rows: dict[int, dict] = {}
    for line in (GOLD / "to_label.tsv").read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        parts = line.split("\t")
        mi, tok, lab = int(parts[0]), parts[1], (parts[2].strip() if len(parts) > 2 else "")
        r = rows.setdefault(mi, {"tokens": [], "labels": []})
        r["tokens"].append(tok)
        r["labels"].append(lab if lab in ("en", "hi", "gu") else None)
    with open(GOLD / "gold.jsonl", "w", encoding="utf-8") as f:
        for r in rows.values():
            if any(r["labels"]):
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"Wrote {len(rows)} messages to {GOLD / 'gold.jsonl'}")


def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("sample")
    s.add_argument("chat", type=Path)
    s.add_argument("--n", type=int, default=300)
    s.add_argument("--seed", type=int, default=3)
    sub.add_parser("import")
    args = ap.parse_args()
    if args.cmd == "sample":
        sample(args.chat, args.n, args.seed)
    else:
        import_tsv()


if __name__ == "__main__":
    main()
