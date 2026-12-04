"""fastText-style token classifier with a small hidden layer, plus browser export."""

from __future__ import annotations

import json
import struct
from pathlib import Path

import numpy as np
import torch
from torch import nn

from .text import CLASSES


class CharNgramLID(nn.Module):
    """Mean of hashed feature embeddings -> ReLU hidden layer -> class logits."""

    def __init__(self, buckets: int = 1 << 16, dim: int = 32, hidden: int = 64, classes: int = len(CLASSES)):
        super().__init__()
        self.buckets, self.dim, self.hidden = buckets, dim, hidden
        self.emb = nn.EmbeddingBag(buckets, dim, mode="mean")
        self.fc1 = nn.Linear(dim, hidden)
        self.fc2 = nn.Linear(hidden, classes)
        nn.init.uniform_(self.emb.weight, -0.1, 0.1)

    def forward(self, ids: torch.Tensor, offsets: torch.Tensor) -> torch.Tensor:
        return self.fc2(torch.relu(self.fc1(self.emb(ids, offsets))))


MAGIC = b"VLID"


def export_for_browser(model: CharNgramLID, out_dir: Path, name: str, meta: dict) -> tuple[Path, Path]:
    """Write <name>.bin (int8 embeddings with per-row scales + float32 dense layers) and <name>.json.

    Layout, little-endian, every section 4-byte aligned:
      "VLID" | u32 version | u32 buckets | u32 dim | u32 hidden | u32 classes
      f32[buckets] row scales | i8[buckets*dim] embeddings
      f32[dim*hidden] W1 (row-major, input x hidden) | f32[hidden] b1
      f32[hidden*classes] W2 | f32[classes] b2
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    emb = model.emb.weight.detach().cpu().numpy().astype(np.float32)
    scale = np.abs(emb).max(axis=1) / 127.0
    scale[scale == 0] = 1.0
    q = np.clip(np.round(emb / scale[:, None]), -127, 127).astype(np.int8)
    w1 = model.fc1.weight.detach().cpu().numpy().T.astype(np.float32)  # dim x hidden
    b1 = model.fc1.bias.detach().cpu().numpy().astype(np.float32)
    w2 = model.fc2.weight.detach().cpu().numpy().T.astype(np.float32)  # hidden x classes
    b2 = model.fc2.bias.detach().cpu().numpy().astype(np.float32)

    bin_path = out_dir / f"{name}.bin"
    with open(bin_path, "wb") as f:
        f.write(MAGIC)
        f.write(struct.pack("<5I", 1, model.buckets, model.dim, model.hidden, len(CLASSES)))
        f.write(scale.astype("<f4").tobytes())
        f.write(q.tobytes())
        for arr in (w1, b1, w2, b2):
            f.write(arr.astype("<f4").tobytes())

    json_path = out_dir / f"{name}.json"
    json_path.write_text(json.dumps({"name": name, "classes": CLASSES, "binary": bin_path.name, **meta}, indent=2))
    return bin_path, json_path
