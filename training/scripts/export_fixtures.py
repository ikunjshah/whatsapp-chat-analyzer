"""Write the Python/TypeScript parity fixture used by web/src/lib/nlp/charngram.test.ts.

    python scripts/export_fixtures.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from vaato_lid.text import features, fnv1a, tokenize  # noqa: E402

CASES = [
    "Kale movie jovanu che, are you free after 7?",
    "Yaar kal ka plan pakka hai na?? Heyyyy I’ll call",
    "ઘરે પહોંચી ગયા, call you later 😂",
    "thank you bhai ❤️❤️ 🤦‍♂️ ok",
    "@Ravi Patel aa joyu ke nai? https://example.com/x",
    "Café naïve résumé",
]
BUCKETS = 1 << 16

out = []
for text in CASES:
    toks = tokenize(text)
    out.append(
        {
            "text": text,
            "tokens": toks,
            "features": [features(toks, i) for i in range(len(toks))],
            "ids": [[fnv1a(f) % BUCKETS for f in features(toks, i)] for i in range(len(toks))],
        }
    )
dest = ROOT.parent / "web" / "src" / "lib" / "nlp" / "__fixtures__" / "lid-parity.json"
dest.parent.mkdir(parents=True, exist_ok=True)
dest.write_text(json.dumps({"buckets": BUCKETS, "cases": out}, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"Wrote {dest}")
