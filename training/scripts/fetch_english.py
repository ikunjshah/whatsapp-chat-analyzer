"""Download English sentences from Tatoeba to give the model broad English vocabulary.

Tatoeba (https://tatoeba.org, CC BY 2.0 FR) is a large collection of short, everyday
sentences, which is closer to chat than encyclopedic text. The export is ~25 MB
(bz2); it is streamed and decompressed in memory, and only a sample of short
sentences is kept (~1 MB).

    python scripts/fetch_english.py
"""

from __future__ import annotations

import bz2
import random
import urllib.request
from pathlib import Path

URL = "https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences.tsv.bz2"
OUT = Path(__file__).resolve().parents[1] / "data" / "english"
KEEP = 20_000


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    print(f"Downloading {URL} (about 25 MB) ...")
    with urllib.request.urlopen(URL) as resp:
        raw = bz2.decompress(resp.read()).decode("utf-8")
    sentences = []
    for line in raw.splitlines():
        parts = line.split("\t")
        if len(parts) < 3:
            continue
        s = parts[2].strip()
        n = len(s.split())
        # Chat-length sentences only, plain ASCII so nothing non-English slips in.
        if 3 <= n <= 16 and s.isascii():
            sentences.append(s)
    random.Random(11).shuffle(sentences)
    kept = sentences[:KEEP]
    path = OUT / "tatoeba.en.txt"
    path.write_text("\n".join(kept), encoding="utf-8")
    print(f"{len(sentences)} candidate sentences, kept {len(kept)} in {path}")


if __name__ == "__main__":
    main()
