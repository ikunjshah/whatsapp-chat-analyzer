# Vaato: WhatsApp chat analyzer

**Vaato** (Gujarati for "conversations") reads an exported WhatsApp chat and shows its rhythm, its mix of English, Gujarati and Hindi, and how the people in it relate. It handles personal chats and groups differently, and everything runs in the browser: the chat is never uploaded.

> The original Streamlit version of this project is preserved under the [`v1`](../../tree/v1) tag.

## What it does

- **Reads any export.** Android and iOS formats, 12/24-hour clocks, every common date order (worked out from the whole file), multi-line messages, system notices, media placeholders, edits, deletions, calls, polls and `.zip` exports.
- **Tags every word by language** with a model trained for code-mixed chat: English, Hindi and Gujarati, including Hindi and Gujarati typed in English letters. Then picks the right stop words for the languages it found, plus stop words learned from the chat itself.
- **Personal chats:** who starts conversations, reply rhythm, effort balance, style sync (Linguistic Style Matching), emoji echo, language follow, double texts, support moments, longest wait.
- **Group chats:** a reply network, roles (The Spark, The Reviver, Night Owl, The Glue…), closest pairs by affinity, participation spread, and the moments everyone talked at once.
- **Both:** timelines, a weekday × hour heatmap, catchphrases (log-odds with an informative Dirichlet prior), phrases on repeat, emoji stats that count 🤦‍♂️ as one emoji, conversations with keywords, mood by month, and a relationship "archetype".
- **Ask the chat (optional, Gemini):** a structured summary (timeline, recurring topics, people, moments worth remembering) and questions in English, Gujarati or Hindi. Short chats are sent whole; long ones send only the conversations relevant to each question, found with BM25 over model-expanded multilingual keywords, and very long chats are summarised in parts. Counts and timings come from Vaato's own statistics rather than the model, and every answer cites days you can click to read the original messages.
- **Story mode:** swipeable cards you can save as images.
- **Share straight from WhatsApp** on Android: install the site, then Export chat → Share → Vaato.

## Privacy

Parsing, analysis and model inference all run on the device, in a Web Worker. The deployed site's Content-Security-Policy only lets the page connect to its own origin and to Google's Gemini API, so it cannot send data anywhere else. Sample chats in the demo are synthetic.

The one feature that sends chat text off the device is the optional **Ask the chat** panel. It is off until the user pastes their own Gemini API key and ticks a consent box; requests then go straight from the browser to Google, with emails, phone numbers, link paths and key- or password-like strings removed first. The key stays in the browser (this tab by default) and is never bundled into the site.

## Architecture

```
web/                         React + TypeScript + Vite, deployed to Netlify
  src/lib/parser/            export parser (Android/iOS/locales) + zip ingest
  src/lib/nlp/               tokenizer, language ID runtime, stop words, mood baseline
  src/lib/ai/                Gemini client, redaction, transcript chunking, BM25 retrieval, prompts
  src/lib/analysis/          stats, conversations, personal + group insights, archetypes
  src/workers/               analysis runs off the main thread
  src/components/            landing page, dashboard sections, story mode
training/                    PyTorch pipeline for the language identifier (see training/README.md)
```

The language identifier is a fastText-style character n-gram network trained in PyTorch on Google's Dakshina corpus, Tatoeba English sentences and a hand-written, word-labelled corpus of code-mixed chat (with augmentation). It is exported as a 2.4 MB int8 binary and run by a small TypeScript inference engine, blended with curated word lists. Tests check the Python and TypeScript feature hashing agree exactly, and that the browser reproduces PyTorch's probabilities.

| Held-out test set | Word-list baseline | Vaato model |
|---|---|---|
| Code-mixed chat messages | 70.8% | **88.9%** |
| Romanized Hindi/Gujarati sentences (Dakshina) | 33.0% | **94.1%** |
| English sentences (Tatoeba) | 83.0% | **98.8%** |

Details, caveats and how to reproduce: [training/README.md](training/README.md).

## Develop

```bash
cd web
npm install
npm run dev        # http://localhost:5173
npm test           # parser, language ID, parity tests
npm run build
```

Netlify builds from `netlify.toml` (base `web`, publish `dist`).

## License

MIT. Analyze only chats you have the right to analyze, and get consent from the people in them.
