"""Download Google's Dakshina dataset and keep only romanized Gujarati and Hindi sentences.

Dakshina (Roark et al., 2020, CC BY-SA 4.0) contains Wikipedia sentences in 12
South Asian languages, including ~10k per language romanized by native speakers.
The archive is ~1.9 GB; it is streamed and only the romanized text files are kept
(a few MB), so the full tarball never touches the disk.

    python scripts/fetch_dakshina.py
"""

from __future__ import annotations

import re
import sys
import tarfile
import urllib.request
from pathlib import Path

URL = "https://storage.googleapis.com/gresearch/dakshina/dakshina_dataset_v1.0.tar"
OUT = Path(__file__).resolve().parents[1] / "data" / "dakshina"
# Only the romanized halves of the native/roman sentence pairs.
WANTED = re.compile(r"/(gu|hi)/romanized/(gu|hi)\.romanized\.rejoined\.(dev|test)\.roman\.txt$")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    print(f"Streaming {URL} (about 1.9 GB) ...")
    kept: dict[str, list[str]] = {"gu": [], "hi": []}
    with urllib.request.urlopen(URL) as resp, tarfile.open(fileobj=resp, mode="r|") as tar:
        for member in tar:
            m = WANTED.search(member.name)
            if not m or not member.isfile():
                continue
            f = tar.extractfile(member)
            if f is None:
                continue
            lines = f.read().decode("utf-8").splitlines()
            # Some files are tab-separated alignments; the romanized text is the last column.
            sentences = [ln.split("\t")[-1].strip() for ln in lines if ln.strip()]
            kept[m.group(1)].extend(sentences)
            print(f"  {member.name}: {len(sentences)} sentences")
    for lang, sents in kept.items():
        if not sents:
            sys.exit(f"No romanized {lang} files found; the archive layout may have changed.")
        path = OUT / f"{lang}.romanized.txt"
        path.write_text("\n".join(dict.fromkeys(sents)), encoding="utf-8")
        print(f"Wrote {path} ({len(set(sents))} unique sentences)")


if __name__ == "__main__":
    main()
