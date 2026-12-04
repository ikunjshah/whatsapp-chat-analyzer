# Hand-written labelled chat corpus

Synthetic WhatsApp-style messages written by Claude for training the language
identifier. None of them come from real chats; every name is invented.

## Format

One message per line. Each word carries a language tag after an underscore:

| Tag | Meaning |
|---|---|
| `_e` | English (including English words inside a Gujarati or Hindi sentence) |
| `_g` | Gujarati, in English letters or Gujarati script |
| `_h` | Hindi, in English letters or Devanagari |
| `_o` | Names, places, brands, laughs, and words with no clear language |

Tokens without a tag (punctuation, numbers, emojis) are kept in the text but not
labelled. Words shared between Gujarati and Hindi (na, to, ke, kal, bhai, yaar)
take the language of the surrounding message. Lines starting with `#` are comments.

```
kale_g movie_e jovanu_g che_g , are_e you_e free_e after_e 7 ?
```

`training/scripts/build_dataset.py` turns each line back into text, re-tokenises it
with the app's tokenizer, and checks every word lines up before using it.
