"""Tokenisation and feature hashing shared with the browser.

Everything here has a TypeScript twin in web/src/lib/nlp (tokenize.ts and
charngram.ts). The parity fixture written by scripts/export_fixtures.py is
checked by the web test suite, so the two can never drift apart silently.
"""

from __future__ import annotations

import unicodedata

import regex

# A word must start with a letter: emoji variation selectors (U+FE0F) are combining marks too.
WORD_RE = regex.compile(r"\p{L}[\p{L}\p{M}\p{N}'’]*")
URL_RE = regex.compile(r"\bhttps?://[^\s<>\"']+|\bwww\.[^\s<>\"']+", regex.IGNORECASE)
MENTION_RE = regex.compile(
    r"@[\u2068]?(\+?\d[\d ]{6,16}\d|[\p{L}\p{N}][\p{L}\p{N}._-]*(?: [\p{Lu}][\p{L}._-]*){0,2})[\u2069]?"
)
ELONGATION_RE = regex.compile(r"(\p{L})\1{2,}")

#: Romanised classes the model predicts. Native scripts are handled by Unicode block.
CLASSES = ["en", "hi", "gu"]


def normalize_word(w: str) -> str:
    """Mirror of normalizeWord() in tokenize.ts."""
    w = unicodedata.normalize("NFC", w.lower()).replace("’", "'")
    w = ELONGATION_RE.sub(r"\1", w)
    return w.strip("'")


def tokenize(text: str) -> list[str]:
    """Mirror of tokenize() in tokenize.ts."""
    cleaned = MENTION_RE.sub(" ", URL_RE.sub(" ", text))
    out = []
    for m in WORD_RE.finditer(cleaned):
        w = normalize_word(m.group(0))
        if w:
            out.append(w)
    return out


def is_latin(word: str) -> bool:
    c = ord(word[0]) if word else 0
    return 0x41 <= c <= 0x7A or 0xC0 <= c <= 0x24F


def fnv1a(s: str) -> int:
    """32-bit FNV-1a over UTF-8 bytes. Mirror of fnv1a() in charngram.ts."""
    h = 0x811C9DC5
    for b in s.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def features(tokens: list[str], i: int, n_min: int = 1, n_max: int = 4) -> list[str]:
    """Feature strings for token i: its character n-grams, the whole word, and its neighbours."""
    w = tokens[i]
    padded = f"<{w}>"
    feats = [f"W:{w}"]
    for n in range(n_min, n_max + 1):
        for j in range(len(padded) - n + 1):
            feats.append(f"C{n}:{padded[j:j + n]}")
    feats.append(f"P:{tokens[i - 1]}" if i > 0 else "P:<s>")
    feats.append(f"N:{tokens[i + 1]}" if i + 1 < len(tokens) else "N:</s>")
    return feats


def feature_ids(tokens: list[str], i: int, buckets: int, n_min: int = 1, n_max: int = 4) -> list[int]:
    return [fnv1a(f) % buckets for f in features(tokens, i, n_min, n_max)]
