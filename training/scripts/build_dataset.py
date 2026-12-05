"""Merge synthetic chat, Dakshina and (optionally) hand-labelled gold data into train/dev/test splits.

Every example is re-tokenized with the same tokenizer the browser uses, so the
model is trained on exactly the tokens it will see in production.

    python scripts/build_dataset.py
Output: data/processed/{train,dev,test}.jsonl, one message per line:
    {"tokens": [...], "labels": ["en"|"hi"|"gu"|null, ...], "source": "synthetic"|"dakshina"|"gold"}
"""

from __future__ import annotations

import json
import random
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import regex  # noqa: E402

from vaato_lid.text import is_latin, normalize_word, tokenize  # noqa: E402

DATA = ROOT / "data"
CORPUS = ROOT / "corpus"
OUT = DATA / "processed"
TAGS = {"e": "en", "h": "hi", "g": "gu", "o": "other"}
DAKSHINA_PER_LANG = 4_000
ENGLISH_SENTENCES = 9_000


def align(tokens: list[str], words: list[dict]) -> list[str | None] | None:
    """Map Claude's labelled words onto our tokens. Returns None when they can't be aligned."""
    labelled = []
    for w in words:
        # A labelled "word" may hold several of our tokens (e.g. "don't" vs "don", "t").
        for t in tokenize(w["w"]):
            labelled.append((normalize_word(t), w["lang"]))
    labels: list[str | None] = []
    j = 0
    for tok in tokens:
        found = None
        for k in range(j, min(j + 3, len(labelled))):
            if labelled[k][0] == tok:
                found = k
                break
        if found is None:
            return None
        lang = labelled[found][1]
        labels.append(lang if lang in ("en", "hi", "gu") and is_latin(tok) else None)
        j = found + 1
    return labels


def load_synthetic() -> dict[str, list[dict]]:
    path = DATA / "synthetic" / "raw.jsonl"
    groups: dict[str, list[dict]] = {}
    if not path.exists():
        print(f"(no synthetic data at {path})")
        return groups
    dropped = 0
    for line in path.read_text(encoding="utf-8").splitlines():
        m = json.loads(line)
        tokens = tokenize(m["text"])
        labels = align(tokens, m["words"]) if tokens else None
        if labels is None or not any(labels):
            dropped += 1
            continue
        groups.setdefault(m["request"], []).append({"tokens": tokens, "labels": labels, "source": "synthetic"})
    kept = sum(len(v) for v in groups.values())
    print(f"synthetic: kept {kept}, dropped {dropped} that did not align with the tokenizer")
    return groups


def parse_corpus_line(line: str) -> dict | None:
    """'kale_g movie_e , are_e you_e ?' -> {"text": "kale movie, are you?", "words": [...]}"""
    parts, words = [], []
    for tok in line.split():
        word, sep, tag = tok.rpartition("_")
        if sep and tag in TAGS and word:
            parts.append(word)
            words.append({"w": word, "lang": TAGS[tag]})
        else:
            parts.append(tok)
    if not words:
        return None
    text = regex.sub(r"\s+([,.?!])", r"\1", " ".join(parts))
    return {"text": text, "words": words}


def load_corpus() -> dict[str, list[dict]]:
    """Hand-written labelled chat (corpus/*.txt), grouped in chunks of 15 lines for splitting."""
    groups: dict[str, list[dict]] = {}
    misaligned, unlabelled = [], 0
    for path in sorted(CORPUS.glob("*.txt")):
        lines = [ln.strip() for ln in path.read_text(encoding="utf-8").splitlines() if ln.strip() and not ln.startswith("#")]
        for n, line in enumerate(lines):
            m = parse_corpus_line(line)
            if m is None:
                continue
            tokens = tokenize(m["text"])
            labels = align(tokens, m["words"]) if tokens else None
            if labels is None:
                misaligned.append(f"{path.name}:{n + 1}: {line}")
                continue
            if not any(labels):
                # Native script only, or only names/laughs: nothing for the romanized model to learn.
                unlabelled += 1
                continue
            groups.setdefault(f"{path.stem}-{n // 15}", []).append({"tokens": tokens, "labels": labels, "source": "corpus"})
    kept = sum(len(v) for v in groups.values())
    print(f"corpus: kept {kept} messages, skipped {unlabelled} with no romanized labels, {len(misaligned)} misaligned")
    for d in misaligned[:10]:
        print("  misaligned", d)
    return groups


# Spelling variants people actually type. Applied to training copies only.
VARIANTS = {
    "che": ["chhe", "6e", "chhe"], "chhe": ["che", "6e"], "nathi": ["nthi"], "karvanu": ["krvanu"], "kyare": ["kyre"],
    "tame": ["tme"], "pan": ["pn"], "kem": ["km"], "su": ["shu"], "shu": ["su"], "saru": ["sru"], "hatu": ["htu"],
    "javanu": ["jvanu"], "aavu": ["avu"], "aavje": ["avje"], "ghare": ["ghre"], "bov": ["bau", "bahu"], "nai": ["nay", "ni"],
    "nahi": ["nhi", "nai"], "hai": ["h", "he"], "kya": ["kia"], "bahut": ["bht", "bohot", "bhot"], "kyun": ["kyu"],
    "mujhe": ["mjhe", "muje"], "theek": ["thik"], "achha": ["accha", "acha"], "kar": ["kr"], "raha": ["rha"], "rahi": ["rhi"],
    "hoon": ["hu", "hun"], "main": ["mai", "me"], "yaar": ["yr", "yar"], "you": ["u"], "your": ["ur"], "are": ["r"],
    "please": ["pls", "plz"], "thanks": ["thx", "thnx"], "okay": ["ok", "okk"], "tomorrow": ["tmrw", "tmr"],
    "people": ["ppl"], "because": ["bcz", "coz"], "message": ["msg"], "really": ["rly"], "what": ["wat"],
}
VOWELS = set("aeiou")


def drop_vowels(w: str) -> str:
    """'jaldi' -> 'jldi': chat shorthand keeps the first and last letters."""
    if len(w) < 5:
        return w
    return w[0] + "".join(c for c in w[1:-1] if c not in VOWELS) + w[-1]


def augment(rows: list[dict], copies: int, rnd: random.Random) -> list[dict]:
    """Noisy copies (spelling variants, dropped vowels) plus spliced messages that switch language midway."""
    out = []
    for r in rows:
        for _ in range(copies):
            toks = []
            for t, lab in zip(r["tokens"], r["labels"]):
                if lab and t in VARIANTS and rnd.random() < 0.5:
                    t = rnd.choice(VARIANTS[t])
                elif lab and rnd.random() < 0.08:
                    t = drop_vowels(t)
                toks.append(t)
            out.append({"tokens": toks, "labels": list(r["labels"]), "source": "corpus-aug"})
    by_lang: dict[str, list[dict]] = {}
    for r in rows:
        c = Counter(l for l in r["labels"] if l)
        if c and len(r["tokens"]) >= 4:
            by_lang.setdefault(c.most_common(1)[0][0], []).append(r)
    langs = [l for l in by_lang if by_lang[l]]
    for _ in range(len(rows)):
        if len(langs) < 2:
            break
        a_lang, b_lang = rnd.sample(langs, 2)
        a, b = rnd.choice(by_lang[a_lang]), rnd.choice(by_lang[b_lang])
        i, j = rnd.randint(2, len(a["tokens"]) - 1), rnd.randint(1, len(b["tokens"]) - 2)
        out.append({"tokens": a["tokens"][:i] + b["tokens"][j:], "labels": a["labels"][:i] + b["labels"][j:], "source": "corpus-aug"})
    return out


def load_dakshina(rnd: random.Random) -> list[dict]:
    out = []
    for lang in ("gu", "hi"):
        path = DATA / "dakshina" / f"{lang}.romanized.txt"
        if not path.exists():
            print(f"(no Dakshina data at {path})")
            continue
        # Keep romanized lines only (an early version of fetch_dakshina.py also kept native-script files).
        sents = [s for s in path.read_text(encoding="utf-8").splitlines() if s and sum(c.isascii() for c in s) > 0.9 * len(s)]
        rnd.shuffle(sents)
        taken = 0
        for s in sents:
            tokens = tokenize(s)
            if len(tokens) < 3:  # also drops the numeric alignment-log lines
                continue
            # Dakshina sentences are monolingual transliterations, so every word gets the sentence's language.
            out.append({"tokens": tokens, "labels": [lang if is_latin(t) and not t.isdigit() else None for t in tokens], "source": "dakshina"})
            taken += 1
            if taken >= DAKSHINA_PER_LANG:
                break
    print(f"dakshina: {len(out)} sentences")
    return out


def load_english(rnd: random.Random) -> list[dict]:
    """Tatoeba English sentences. Names (words never seen in lower case, like "Tom") stay unlabelled."""
    path = DATA / "english" / "tatoeba.en.txt"
    if not path.exists():
        print(f"(no English data at {path})")
        return []
    sents = path.read_text(encoding="utf-8").splitlines()
    lower_seen = {w for s in sents for w in regex.findall(r"\b[a-z][a-z']*\b", s)}
    out = []
    for s in sents[:ENGLISH_SENTENCES]:
        raw = [m.group(0) for m in regex.finditer(r"\p{L}[\p{L}\p{M}\p{N}'’]*", s)]
        tokens = tokenize(s)
        if len(tokens) < 3 or len(raw) != len(tokens):
            continue
        labels = ["en" if (w[0].islower() or normalize_word(w) in lower_seen) and is_latin(t) else None for w, t in zip(raw, tokens)]
        out.append({"tokens": tokens, "labels": labels, "source": "tatoeba"})
    rnd.shuffle(out)
    print(f"english: {len(out)} Tatoeba sentences")
    return out


def load_lexicon() -> list[dict]:
    """The app's curated word lists (web/src/lib/nlp/lexicon.ts) as single-word examples, for vocabulary breadth.

    Words listed under more than one language are left out: their language depends on context.
    """
    src = (ROOT.parent / "web" / "src" / "lib" / "nlp" / "lexicon.ts").read_text(encoding="utf-8")
    sets = {"EN_STOP": "en", "EN_WORDS": "en", "HI_LATN_STOP": "hi", "HI_MARKERS": "hi", "GU_LATN_STOP": "gu", "GU_MARKERS": "gu"}
    words: dict[str, set[str]] = {}
    blocks = regex.split(r"\nexport const ", src)
    for block in blocks:
        name = block.split(" ", 1)[0]
        if name not in sets:
            continue
        for chunk in regex.findall(r"`([^`]*)`", block):
            for wd in chunk.split():
                for t in tokenize(wd):
                    words.setdefault(t, set()).add(sets[name])
    out = [{"tokens": [w], "labels": [next(iter(l))], "source": "lexicon"} for w, l in sorted(words.items()) if len(l) == 1 and is_latin(w)]
    print(f"lexicon: {len(out)} unambiguous words")
    return out


def main() -> None:
    rnd = random.Random(7)
    OUT.mkdir(parents=True, exist_ok=True)
    splits: dict[str, list[dict]] = {"train": [], "dev": [], "test": []}

    # Split synthetic data by request so near-duplicate messages never straddle train and test.
    groups = load_synthetic()
    keys = sorted(groups)
    rnd.shuffle(keys)
    for i, k in enumerate(keys):
        split = "test" if i % 10 == 0 else "dev" if i % 10 == 1 else "train"
        splits[split].extend(groups[k])

    # Hand-written corpus: split by 15-line chunk (consecutive lines are one conversation),
    # then augment the training part only so test messages never leak in as variants.
    corpus = load_corpus()
    keys = sorted(corpus)
    rnd.shuffle(keys)
    corpus_train = []
    for i, k in enumerate(keys):
        split = "test" if i % 6 == 0 else "dev" if i % 6 == 1 else "train"
        splits[split].extend(corpus[k])
        if split == "train":
            corpus_train.extend(corpus[k])
    splits["train"].extend(augment(corpus_train, copies=4, rnd=rnd))
    splits["train"].extend(load_lexicon() * 2)

    for ex in load_english(rnd):
        r = rnd.random()
        splits["test" if r < 0.05 else "dev" if r < 0.10 else "train"].append(ex)

    for ex in load_dakshina(rnd):
        r = rnd.random()
        splits["test" if r < 0.05 else "dev" if r < 0.10 else "train"].append(ex)

    gold = DATA / "gold" / "gold.jsonl"
    if gold.exists():
        golds = [json.loads(line) for line in gold.read_text(encoding="utf-8").splitlines()]
        for g in golds:
            g["source"] = "gold"
        splits["test"].extend(golds)
        print(f"gold: {len(golds)} hand-labelled messages (test only)")

    for name, rows in splits.items():
        rnd.shuffle(rows)
        with open(OUT / f"{name}.jsonl", "w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
        dist = Counter(l for r in rows for l in r["labels"] if l)
        print(f"{name}: {len(rows)} messages, labelled tokens {dict(dist)}")


if __name__ == "__main__":
    main()
