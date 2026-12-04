"""Create word-level labelled, code-mixed chat messages with Claude (Message Batches API).

Public data has romanized Hindi and Gujarati, but almost nothing that looks like
real WhatsApp chat: Gujarati, Hindi and English mixed inside one message, with
spelling variants ("che/chhe/6e"), elongations and slang. Claude writes those
messages and labels every word; the labels are then checked against our own
tokenizer in build_dataset.py, and messages that don't align are dropped.

No real chat is ever sent to the API. Every prompt is built from the persona and
topic lists below.

    python scripts/synthesize.py --dry-run          # show one request and a cost estimate
    python scripts/synthesize.py --submit           # create the batch (50% cheaper than live calls)
    python scripts/synthesize.py --collect          # download results when the batch has ended
"""

from __future__ import annotations

import argparse
import itertools
import json
import random
from pathlib import Path

import anthropic
from anthropic.types.message_create_params import MessageCreateParamsNonStreaming
from anthropic.types.messages.batch_create_params import Request

MODEL = "claude-opus-5-5"
OUT = Path(__file__).resolve().parents[1] / "data" / "synthetic"

SYSTEM = """You write realistic WhatsApp messages between young people in Gujarat and other parts of India, and label the language of every word.

How these people type:
- Gujarati and Hindi are almost always written in English letters ("Gujlish", "Hinglish"), mixed freely with English, often inside one message.
- Spelling is inconsistent: che / chhe / 6e, nathi / nai, kem cho / kmcho, su / shu, tame / tme, pan / pn, hu / huh, karvanu / krvanu, kyare / kyre, bahut / bohot / bht, nahi / nhi, kya / kia.
- Elongations and slang: "haaa", "yesss", "nooo", "achhaaa", "bro", "yaar", "bhai", "lol", "pls", "tc", "gn".
- Messages are short (1 to 18 words), like real chat: plans, food, family, exams, jobs, festivals, jokes, travel, cricket, movies, gossip, support when someone is low.
- Occasionally a few words in Gujarati or Devanagari script.

Labelling rules, per word in the order it appears:
- "en": English words, including English words used inside a Gujarati or Hindi sentence ("movie", "plan", "office", "sorry").
- "gu": Gujarati words, in either script.
- "hi": Hindi words, in either script.
- "other": names of people and places, brands, numbers, laughs ("haha", "hehe"), and words that are equally valid in Gujarati and Hindi with no clue from context.
When a word is shared between Gujarati and Hindi (na, to, ke, kal, bhai, yaar), label it with the language of the surrounding sentence.
"words" must contain every word of "text" exactly as written, in order, without punctuation or emojis."""

PERSONAS = [
    "two college friends in Ahmedabad", "siblings, one studying in the US", "a family group with parents and cousins",
    "office colleagues in Mumbai", "a cousin group planning a wedding", "flatmates in Pune from Gujarat and Delhi",
    "school friends who meet once a year", "a couple in a long-distance relationship", "a garba practice group",
    "friends planning a trip to Goa", "a cricket-watching group", "a study group before exams",
]
MIXES = [
    "mostly Gujlish with English words mixed in",
    "mostly Hinglish with English words mixed in",
    "an even mix of Gujlish and English",
    "mostly English with some Gujlish phrases",
    "mostly English with some Hinglish phrases",
    "a three-way mix: Gujlish, Hinglish and English, people switching mid-message",
    "pure English, casual",
    "pure Gujlish",
    "pure Hinglish",
]

SCHEMA = {
    "type": "object",
    "properties": {
        "messages": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "text": {"type": "string"},
                    "words": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "w": {"type": "string"},
                                "lang": {"type": "string", "enum": ["en", "gu", "hi", "other"]},
                            },
                            "required": ["w", "lang"],
                            "additionalProperties": False,
                        },
                    },
                },
                "required": ["text", "words"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["messages"],
    "additionalProperties": False,
}


def build_requests(n: int, per_request: int, seed: int) -> list[Request]:
    rnd = random.Random(seed)
    combos = list(itertools.product(PERSONAS, MIXES))
    rnd.shuffle(combos)
    requests = []
    for i in range(n):
        persona, mix = combos[i % len(combos)]
        prompt = (
            f"Write {per_request} consecutive WhatsApp messages from {persona}. "
            f"Language style: {mix}. Vary message length and spelling. "
            f"Return them with every word labelled."
        )
        requests.append(
            Request(
                custom_id=f"syn-{i:04d}",
                params=MessageCreateParamsNonStreaming(
                    model=MODEL,
                    max_tokens=16000,
                    system=[{"type": "text", "text": SYSTEM, "cache_control": {"type": "ephemeral"}}],
                    messages=[{"role": "user", "content": prompt}],
                    output_config={"effort": "medium", "format": {"type": "json_schema", "schema": SCHEMA}},
                ),
            )
        )
    return requests


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--requests", type=int, default=150, help="number of batch requests")
    ap.add_argument("--per-request", type=int, default=40, help="messages generated per request")
    ap.add_argument("--seed", type=int, default=13)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--dry-run", action="store_true")
    mode.add_argument("--submit", action="store_true")
    mode.add_argument("--collect", action="store_true")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    id_file = OUT / "batch_id.txt"

    if args.dry_run:
        reqs = build_requests(args.requests, args.per_request, args.seed)
        print(json.dumps(reqs[0]["params"]["messages"], indent=2))
        # Rough estimate: ~70 output tokens per labelled message plus thinking, at batch (50%) prices.
        out_tokens = args.requests * (args.per_request * 70 + 1500)
        print(f"\n{len(reqs)} requests, about {args.requests * args.per_request} messages.")
        print(f"Estimated output: {out_tokens / 1e6:.2f}M tokens, roughly ${out_tokens / 1e6 * 10:.2f} at batch prices for {MODEL}.")
        return

    client = anthropic.Anthropic()
    if args.submit:
        batch = client.messages.batches.create(requests=build_requests(args.requests, args.per_request, args.seed))
        id_file.write_text(batch.id)
        print(f"Submitted batch {batch.id} ({args.requests} requests). Run --collect once it has ended (usually under an hour).")
        return

    batch_id = id_file.read_text().strip()
    batch = client.messages.batches.retrieve(batch_id)
    if batch.processing_status != "ended":
        print(f"Batch {batch_id} is {batch.processing_status}: {batch.request_counts}")
        return
    kept = refused = failed = 0
    with open(OUT / "raw.jsonl", "w", encoding="utf-8") as f:
        for result in client.messages.batches.results(batch_id):
            if result.result.type != "succeeded":
                failed += 1
                continue
            msg = result.result.message
            if msg.stop_reason == "refusal":
                refused += 1
                continue
            if msg.stop_reason == "max_tokens":
                failed += 1
                continue
            text = next((b.text for b in msg.content if b.type == "text"), "")
            for m in json.loads(text)["messages"]:
                f.write(json.dumps({"request": result.custom_id, **m}, ensure_ascii=False) + "\n")
                kept += 1
    print(f"Wrote {kept} messages to {OUT / 'raw.jsonl'} ({refused} refused, {failed} failed requests).")


if __name__ == "__main__":
    main()
