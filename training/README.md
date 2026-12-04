# Training the Vaato language identifier

Vaato tags every word of a chat as **English**, **Hindi** or **Gujarati**, including Hindi and Gujarati typed in English letters ("Hinglish", "Gujlish"). Off-the-shelf language detectors are trained on native scripts and mislabel romanized Gujarati as English or Indonesian, so this model is trained from scratch for code-mixed chat.

Native-script words (Gujarati and Devanagari) are identified by their Unicode block in the app; the model handles the Latin-script words, which are the hard part.

## Model

A fastText-style classifier with one hidden layer:

```
token "jovanu", neighbours "kale" / "che"
  → hashed features: whole word, character 1–4-grams of "<jovanu>", previous word, next word
  → mean of 32-d embeddings (65,536 hash buckets)
  → 64-unit ReLU layer → softmax over {en, hi, gu}
```

- Exported as int8 embeddings with per-row scales plus float32 dense layers: **about 2.4 MB**, cached by the browser.
- Inference runs in plain TypeScript (`web/src/lib/nlp/charngram.ts`), no ML runtime needed, in well under a millisecond per word.
- Tokenisation and feature hashing are implemented twice (Python `vaato_lid/text.py`, TypeScript `charngram.ts`). `web/src/lib/nlp/charngram.test.ts` checks they agree token for token and bucket for bucket, and `charngram.model.test.ts` checks the browser output matches PyTorch on an exported model.

## Data

| Source | What it adds | Labels |
|---|---|---|
| [Dakshina](https://github.com/google-research-datasets/dakshina) (Google, CC BY-SA 4.0) | ~10k romanized Gujarati and ~10k romanized Hindi sentences, typed by native speakers (4k per language used, to keep English from being drowned out) | Sentence language for every word |
| [Tatoeba](https://tatoeba.org) English sentences (CC BY 2.0 FR) | 9k short everyday English sentences, for English vocabulary breadth. Names such as "Tom" (never written in lower case) stay unlabelled | Every other word labelled English |
| Hand-written corpus ([`corpus/`](corpus/), committed) | ~880 invented WhatsApp-style messages across 12 chat styles, mixing all three languages inside messages | Word-level, written by Claude, re-checked against our tokenizer |
| Augmentation (training split only) | Spelling variants people really type (che/chhe/6e, nahi/nhi, you/u), dropped vowels (jaldi → jldi), and spliced messages that switch language midway | Labels carried over |
| Synthetic chat via the Claude API (`scripts/synthesize.py`, optional) | Scales the corpus up to thousands of messages through the Message Batches API (~$6 for 6,000) | Word-level, re-checked against our tokenizer |
| Your own gold set (`scripts/label_gold.py`, optional) | Real messages you label by hand | Word-level, by a person; test only |

No real chat is sent anywhere or committed. The corpus and the synthetic prompts are invented, and the gold set is labelled and kept locally in `data/` (git-ignored).

## Run it

Python 3.10+ (tested on 3.11). Training needs no GPU: a few minutes on a laptop CPU.

```bash
cd training
python -m venv .venv && .venv\Scripts\activate      # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

python scripts/fetch_dakshina.py                       # streams ~1.9 GB, keeps a few MB
python scripts/fetch_english.py                        # ~25 MB download, keeps 20k sentences

# Optional: more synthetic data through the API (needs ANTHROPIC_API_KEY and credit)
python scripts/synthesize.py --dry-run                 # preview a request and the cost estimate
python scripts/synthesize.py --submit                  # Batch API = 50% price
python scripts/synthesize.py --collect                 # when the batch has ended (usually < 1 hour)

python scripts/label_gold.py sample path/to/_chat.txt  # optional: hand-label ~300 real messages
python scripts/label_gold.py import

python scripts/build_dataset.py
python scripts/train_lid.py                            # exports to web/public/models/lid-v1.*
```

Then verify the exported model in the browser runtime:

```bash
cd ../web
LID_MODEL_DIR=public/models npx vitest run charngram.model
```

`train_lid.py` writes `lid-v1.report.json` with accuracy, macro-F1, per-class scores and confusion matrices, split by data source. Quote the **gold** numbers when you have them: synthetic test data is easier than real chats.

## Results (lid-v1)

Word-level accuracy on held-out test data, measured in the browser runtime (`web/src/lib/nlp/lid.eval.test.ts`, full report in `web/public/models/lid-v1.eval.json`). Hyper-parameters and the hybrid weight were chosen on the dev split.

| Test set | Words | Lexicon baseline | Trained model | Trained + lexicon (shipped) |
|---|---|---|---|---|
| Hand-written code-mixed chat (held-out conversations) | 668 | 70.8% (macro-F1 0.79) | 86.5% (0.86) | **88.9% (0.88)** |
| Dakshina romanized Hindi/Gujarati sentences | 6,630 | 33.0% | 94.2% | **94.1%** |
| Tatoeba English sentences | 2,846 | 83.0% | 98.4% | **98.8%** |
| All | 10,144 | 49.5% (0.58) | 94.9% (0.95) | **95.1% (0.95)** |

Per-class F1 on the chat test set (shipped model): English 0.94, Hindi 0.83, Gujarati 0.88. Macro-F1 is not shown for the single-language sets, where it is meaningless.

How we got here, measured on the same splits:
- v0, before English data: chat test 86.5%, English F1 0.89. Unseen English words such as "opportunities" or "juices" were often read as Gujarati or Hindi, because the training data had about 20× more Hindi/Gujarati than English. Oversampling the existing English did not help (tested, reverted).
- v1, with 9k Tatoeba sentences balancing the classes: chat test 88.9%, English F1 0.94, and those words are now tagged correctly.

What these numbers do not tell you:
- The chat test set and the lexicon were written by the same author (Claude), so the hybrid's gain there may be optimistic. A hand-labelled set of real messages (`label_gold.py`) is the honest benchmark.
- Hindi is the weakest class in mixed chat (F1 0.83): many short words are shared with Gujarati (kal, na, to, ke) and only context separates them.

Training takes under a minute on a laptop CPU and is deterministic: re-running the commands above reproduces `lid-v1.bin` byte for byte.

## What comes next

- **Emotion and sentiment model.** The app currently scores mood with a lexicon and emoji baseline (`web/src/lib/nlp/sentiment.ts`). The plan is to fine-tune a compact multilingual encoder on SemEval-2020 SentiMix (Hinglish), GoEmotions (English) and Claude-labelled Gujlish, then distil and quantise it to ONNX for `onnxruntime-web`. That needs a GPU for a few hours: Kaggle Notebooks (free T4/P100, ~30 h/week) or Google Colab work well.
