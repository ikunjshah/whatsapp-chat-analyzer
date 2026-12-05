# Vaato: WhatsApp chat analyzer

**Vaato** (Gujarati for "conversations") reads an exported WhatsApp chat and tells its story: when it comes alive, how it mixes English, Gujarati and Hindi, who plays which part, and the moments worth remembering. Personal chats and groups get different insights, and everything runs in the browser, so the chat is never uploaded.

**Live demo: [vaato-chat.netlify.app](https://vaato-chat.netlify.app)** (try the built-in sample chats, no file needed)

![Vaato landing page: a 3D phone shows a WhatsApp-style chat with every word underlined in its language colour](docs/screenshots/hero.jpg)

> The original Streamlit version of this project is preserved under the [`v1`](../../tree/v1) tag.

## Screenshots

All screenshots use the synthetic sample chats that ship with the app.

| | |
|---|---|
| ![Rhythm chapter: a draggable 24-hour clock dial with per-person bars](docs/screenshots/rhythm.jpg) | ![Language chapter: words sorted into jars by detected language](docs/screenshots/language.jpg) |
| **Rhythm.** Drag the clay clock to walk through a day; bars and real messages update for each hour. | **Language.** Every word is tagged by Vaato's own model and dropped into a jar: English, Gujlish, Hinglish, Gujarati, Hindi. |
| ![Group chapter: a draggable network of who replies to whom, closest pairs and participation spread](docs/screenshots/group.jpg) | ![Ask the chat: a chat panel with suggested questions next to a summary panel](docs/screenshots/ask.jpg) |
| **Groups.** A draggable reply network, closest pairs by affinity, roles and the moments everyone talked at once. | **Ask the chat.** Optional Gemini summaries and Q&A with your own key; cited days open the real messages. |
| ![Dark mode overview with the chat archetype card and headline numbers](docs/screenshots/dark.jpg) | ![Dark mode relationship chapter with the effort tug-of-war](docs/screenshots/relationship-dark.jpg) |
| **Light, dark or match your device.** Palettes are contrast-checked in both themes. | **Personal chats.** Effort tug-of-war, reply race, style sync and more. |

<table>
  <tr>
    <td width="34%"><img src="docs/screenshots/wrap.jpg" alt="Wrap: a purple recap card listing each person's catchphrase"></td>
    <td width="33%"><img src="docs/screenshots/mobile-hero.jpg" alt="Phone view of the landing page with the live tagged chat"></td>
    <td width="33%"><img src="docs/screenshots/mobile-rhythm.jpg" alt="Phone view of the Rhythm chapter with the clock dial"></td>
  </tr>
  <tr>
    <td><b>Wrap.</b> A Spotify Wrapped-style recap with its own soundtrack. Save any card as an image.</td>
    <td colspan="2"><b>Built for phones too.</b> Layouts, charts and tooltips are checked down to 360px wide.</td>
  </tr>
</table>

## What it does

- **Reads any export.** Android and iOS formats, 12/24-hour clocks, every common date order (worked out from the whole file), multi-line messages, system notices, media placeholders, edits, deletions, calls, polls and `.zip` exports. The landing page shows step-by-step export instructions for iPhone and Android.
- **Tags every word by language** with a model trained for code-mixed chat: English, Hindi and Gujarati, including Hindi and Gujarati typed in English letters. Then picks the right stop words for the languages it found, plus stop words learned from the chat itself.
- **Six interactive chapters.** At a glance, Rhythm, Language, Words & emoji, The group or Between you, and Conversations. Each opens with a one-line finding, and many numbers and words can be tapped to read the messages behind them.
- **Personal chats:** who starts conversations, reply rhythm, effort balance, style sync (Linguistic Style Matching), emoji echo, language follow, double texts, support moments, longest wait.
- **Group chats:** a reply network, roles (The Spark, The Reviver, Night Owl, The Glue…), closest pairs by affinity, participation spread, and the moments everyone talked at once.
- **Both:** timelines, a weekday × hour heatmap, catchphrases (log-odds with an informative Dirichlet prior), phrases on repeat, an emoji race that counts 🤦‍♂️ as one emoji, conversations with keywords, mood by month, and a chat "archetype".
- **Wrap:** ten full-screen recap cards with bold colour, clay shapes and big numbers, played to an upbeat soundtrack that is synthesized live in the browser with the Web Audio API (no audio files). It pauses when the cards pause, can be muted with one tap or the M key, and any card can be saved as a PNG.
- **Ask the chat (optional, Gemini):** a structured summary (timeline, recurring topics, people, moments worth remembering) and questions in English, Gujarati or Hindi. Short chats are sent whole; long ones send only the conversations relevant to each question, found with BM25 over model-expanded multilingual keywords, and very long chats are summarised in parts. Counts and timings come from Vaato's own statistics rather than the model, and every answer cites days you can tap to read the original messages.
- **Share straight from WhatsApp** on Android: install the site, then Export chat → Share → Vaato.

## Design

A clay-inspired look: warm paper, pastel chapter stages, soft 3D shapes drawn as SVG, the Figtree typeface, and a hero with a tilting 3D phone that runs a live, tagged WhatsApp-style chat you can type into (drawn from scratch, no WhatsApp branding). Animations only move transforms and opacity so they stay smooth, and they respect reduced-motion settings. Light, dark and system themes are all supported.

## Privacy

Parsing, analysis and model inference all run on the device, in a Web Worker. The deployed site's Content-Security-Policy only lets the page connect to its own origin and to Google's Gemini API, so it cannot send data anywhere else. Sample chats in the demo are synthetic.

The one feature that sends chat text off the device is the optional **Ask the chat** tab. It is off until the user pastes their own Gemini API key and ticks a consent box; requests then go straight from the browser to Google, with emails, phone numbers, link paths and key- or password-like strings removed first. The key stays in the browser (this tab by default) and is never bundled into the site.

## Architecture

```
web/                         React 19 + TypeScript + Vite + Tailwind v4, deployed to Netlify
  src/lib/parser/            export parser (Android/iOS/locales) + zip ingest
  src/lib/nlp/               tokenizer, language ID runtime, stop words, mood baseline
  src/lib/ai/                Gemini client, redaction, transcript chunking, BM25 retrieval, prompts
  src/lib/analysis/          stats, conversations, personal + group insights, archetypes
  src/lib/wrapMusic.ts       Web Audio soundtrack for Wrap
  src/workers/               analysis runs off the main thread
  src/components/            landing page, chapters, Wrap, Ask the chat, 3D phone and clay shapes
training/                    PyTorch pipeline for the language identifier (see training/README.md)
```

Charts use ECharts (SVG renderer) and animations use Motion.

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
npm test           # parser, language ID, parity and citation tests
npm run build
```

Netlify builds from `netlify.toml` (base `web`, publish `dist`).

## License

MIT. Analyze only chats you have the right to analyze, and get consent from the people in them.
