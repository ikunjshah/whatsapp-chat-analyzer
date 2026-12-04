"""Train the character n-gram language identifier and export it for the browser.

    python scripts/train_lid.py                       # trains on data/processed, exports to web/public/models
    python scripts/train_lid.py --out-dir some/dir    # export somewhere else (e.g. for experiments)

Writes a metrics report (accuracy, macro-F1 and confusion matrix per data source)
next to the exported model, so the numbers quoted in the README are reproducible.
"""

from __future__ import annotations

import argparse
import json
import random
import sys
import time
from pathlib import Path

import numpy as np
import torch
from sklearn.metrics import classification_report, confusion_matrix, f1_score
from torch import nn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from vaato_lid.model import CharNgramLID, export_for_browser  # noqa: E402
from vaato_lid.text import CLASSES, feature_ids, tokenize  # noqa: E402

DATA = ROOT / "data" / "processed"
DEFAULT_OUT = ROOT.parent / "web" / "public" / "models"


def load(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def examples(rows: list[dict], buckets: int) -> tuple[list[list[int]], list[int], list[str]]:
    feats, ys, sources = [], [], []
    for r in rows:
        for i, lab in enumerate(r["labels"]):
            if lab is None:
                continue
            feats.append(feature_ids(r["tokens"], i, buckets))
            ys.append(CLASSES.index(lab))
            sources.append(r["source"])
    return feats, ys, sources


def batchify(feats: list[list[int]]) -> tuple[torch.Tensor, torch.Tensor]:
    offsets = np.cumsum([0] + [len(f) for f in feats[:-1]])
    ids = torch.tensor([i for f in feats for i in f], dtype=torch.long)
    return ids, torch.tensor(offsets, dtype=torch.long)


@torch.no_grad()
def predict(model: CharNgramLID, feats: list[list[int]], bs: int = 4096) -> np.ndarray:
    model.eval()
    out = []
    for s in range(0, len(feats), bs):
        ids, off = batchify(feats[s : s + bs])
        out.append(model(ids, off).argmax(-1).numpy())
    return np.concatenate(out) if out else np.array([], dtype=int)


def report(y: list[int], p: np.ndarray, sources: list[str]) -> dict:
    res = {}
    for src in ["all", *sorted(set(sources))]:
        idx = [i for i, s in enumerate(sources) if src == "all" or s == src]
        if not idx:
            continue
        yt = np.array(y)[idx]
        yp = p[idx]
        labels = list(range(len(CLASSES)))
        res[src] = {
            "tokens": len(idx),
            "accuracy": float((yt == yp).mean()),
            "macro_f1": float(f1_score(yt, yp, labels=labels, average="macro", zero_division=0)),
            "per_class": classification_report(yt, yp, labels=labels, target_names=CLASSES, output_dict=True, zero_division=0),
            "confusion": confusion_matrix(yt, yp, labels=labels).tolist(),
        }
    return res


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, default=DATA)
    ap.add_argument("--out-dir", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--name", default="lid-v1")
    ap.add_argument("--buckets", type=int, default=1 << 16)
    ap.add_argument("--dim", type=int, default=32)
    ap.add_argument("--hidden", type=int, default=64)
    ap.add_argument("--epochs", type=int, default=6)
    ap.add_argument("--lr", type=float, default=3e-3)
    ap.add_argument("--batch", type=int, default=512)
    ap.add_argument("--seed", type=int, default=1)
    args = ap.parse_args()
    random.seed(args.seed)
    torch.manual_seed(args.seed)

    train_rows, dev_rows, test_rows = (load(args.data / f"{s}.jsonl") for s in ("train", "dev", "test"))
    Xtr, ytr, _ = examples(train_rows, args.buckets)
    Xdv, ydv, sdv = examples(dev_rows, args.buckets)
    Xte, yte, ste = examples(test_rows, args.buckets)
    print(f"train {len(Xtr)} tokens, dev {len(Xdv)}, test {len(Xte)}")

    counts = np.bincount(ytr, minlength=len(CLASSES)).astype(np.float32)
    weights = torch.tensor(counts.sum() / (len(CLASSES) * np.maximum(counts, 1)))
    model = CharNgramLID(args.buckets, args.dim, args.hidden)
    opt = torch.optim.Adam(model.parameters(), lr=args.lr)
    loss_fn = nn.CrossEntropyLoss(weight=weights)

    best, best_state = -1.0, None
    order = list(range(len(Xtr)))
    for epoch in range(1, args.epochs + 1):
        model.train()
        random.shuffle(order)
        t0, total = time.time(), 0.0
        for s in range(0, len(order), args.batch):
            idx = order[s : s + args.batch]
            ids, off = batchify([Xtr[i] for i in idx])
            y = torch.tensor([ytr[i] for i in idx])
            opt.zero_grad()
            loss = loss_fn(model(ids, off), y)
            loss.backward()
            opt.step()
            total += loss.item() * len(idx)
        dev_f1 = f1_score(ydv, predict(model, Xdv), average="macro") if Xdv else 0.0
        print(f"epoch {epoch}: loss {total / max(1, len(order)):.4f}, dev macro-F1 {dev_f1:.4f} ({time.time() - t0:.0f}s)")
        if dev_f1 > best:
            best, best_state = dev_f1, {k: v.clone() for k, v in model.state_dict().items()}

    if best_state:
        model.load_state_dict(best_state)
    metrics = {"dev": report(ydv, predict(model, Xdv), sdv), "test": report(yte, predict(model, Xte), ste)}
    for split in ("dev", "test"):
        for src, m in metrics[split].items():
            print(f"{split:4s} {src:10s} tokens {m['tokens']:6d}  acc {m['accuracy']:.4f}  macro-F1 {m['macro_f1']:.4f}")

    meta = {
        "version": 1,
        "buckets": args.buckets,
        "dim": args.dim,
        "hidden": args.hidden,
        "ngram": [1, 4],
        "trainedOn": {"messages": len(train_rows), "tokens": len(Xtr)},
        "metrics": {s: {k: {"accuracy": v["accuracy"], "macro_f1": v["macro_f1"], "tokens": v["tokens"]} for k, v in m.items()} for s, m in metrics.items()},
    }
    bin_path, json_path = export_for_browser(model, args.out_dir, args.name, meta)

    # Reference probabilities so the browser runtime can be checked against PyTorch
    # (web/src/lib/nlp/charngram.model.test.ts, run with LID_MODEL_DIR set).
    model.eval()
    parity = []
    with torch.no_grad():
        for text in ["Kale movie jovanu che, are you free after 7?", "Yaar kal ka plan pakka hai na", "Sorry late reply, kaam ma hato"]:
            toks = tokenize(text)
            probs = []
            for i in range(len(toks)):
                ids, off = batchify([feature_ids(toks, i, args.buckets)])
                probs.append(torch.softmax(model(ids, off), -1)[0].tolist())
            parity.append({"text": text, "tokens": toks, "probs": probs})
    (args.out_dir / f"{args.name}.parity.json").write_text(json.dumps(parity, indent=1))
    (args.out_dir / f"{args.name}.report.json").write_text(json.dumps(metrics, indent=2))
    print(f"Exported {bin_path} ({bin_path.stat().st_size / 1e6:.1f} MB) and {json_path}")


if __name__ == "__main__":
    main()
