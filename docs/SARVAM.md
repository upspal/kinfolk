# Sarvam AI integration

Contracts were checked on 25 December 2026 against Sarvam's OpenAPI spec (https://docs.sarvam.ai/openapi/apis.json) and the official `sarvamai` SDK. All calls are in `supabase/functions/_shared/sarvam.ts`, server side only, using the `api-subscription-key` header.

| Product | Endpoint | Default model | Used for |
|---|---|---|---|
| Dictate | `POST /v2/dictate` | `clean` style, family names as vocabulary | Spoken quests, memory captions and requests to the garden cat |
| Saaras | `POST /speech-to-text` | `saaras:v4`, `codemix` mode | Voice message transcripts; fallback for Dictate |
| Instant Voice Cloning | `POST /voices/clone` | The message itself as `ref_audio` | Speaking a translation in a voice like the sender's |
| Embeddings | `POST /v2/embeddings` | `embeddinggemma-2` | Searching memories by meaning |
| Token Factory | `POST /v2/chat/completions` | `deepseekv4.1-flash-1017`, JSON schema output | Turning a request into a quest draft, and a request to the garden cat into one of the app's own actions |
| Sarvam 105B | `POST /v1/chat/completions` | `sarvam-105b` | Questions to ask during a call, in the caller's language; fallback if DeepSeek fails elsewhere |
| Sarvam Prism | `POST /v2/systemone` | `sarvam-prism`, two fixed questions | Telling a message from a task, and spotting medicines and appointments |
| Sarvam Translate | `POST /translate` | `sarvam-translate:v1` | Voice messages and quests across languages |
| Mayura | `POST /translate` | `mayura:v1` | Romanised Hindi (automatic language detection) and fallback |
| Document AI | `POST /doc-ai/v1/job/parse`, then status and results | Sarvam Vision, `mixed` content | Photographed lists and prescriptions |
| Bulbul | `POST /text-to-speech` | `bulbul:v4-flash`, one voice for each language | Reading quests and notifications aloud, the garden cat's answers, and her recorded tutorial |

## Check it with a real key

```bash
npm run check:sarvam     # reads SARVAM_API_KEY from supabase/functions/.env
```

This speaks a Hindi request with Bulbul, transcribes it with Saaras, translates it with Mayura and turns it into a quest draft with each language model. It uses a small amount of credit.

## Why these defaults

A small live check on 25 December 2026 (8 requests, 3 runs each) decided them. DeepSeek read all 24 deadlines correctly and `sarvam-105b` 21, sometimes inventing a time. Mayura garbled mixed Hindi-English sentences that `sarvam-translate` handled. Both model choices can be changed with environment variables. The language model only names the day; code works out the date.

**Call questions.** On 27 December 2026 both models wrote five questions from the same notes, twice in each of ten languages (100 questions each). `sarvam-105b` was in the right script every time except for stray Hindi letters in up to 2 of 10 Punjabi questions, with a median of about 1 second. DeepSeek took 2 to 3 seconds and answered in Hindi for Telugu and Kannada (all 20), and in Hindi for Marathi in the samples read. So `sarvam-105b` writes them, lines with another language's letters are dropped, and DeepSeek steps in if fewer than three are left.

**Lines that mix languages.** On 29 December 2026 `sarvam-translate` turned "तेरा favourite राजमा बनाया है" (I made your favourite rajma) into "Your father has made rasam", and plain "तेरा राजमा बनाया है" into "thirteen rajma": it reads "तेरा" (your) as "तेरह" (thirteen). Mayura and a first pass through transliteration did no better. DeepSeek got all 17 of our mixed lines right in nine Indian languages, in about the same time. So `_shared/mixed.ts` sends lines with English words inside an Indian language, and lines with "तेरा", to DeepSeek. If it is slow (6 seconds), away or answers in the wrong script, Sarvam Translate does the line as before.

**The day after tomorrow.** On 28 December 2026 `sarvam-translate` lost "परसों" and its equivalents in all nine Indian languages, mostly as "tomorrow evening" or "the evening after tomorrow". `_shared/days.ts` now checks that a translation names the same day. If not, DeepSeek and then `sarvam-105b` translate the line with the word's meaning spelled out, and that answer is checked too. In a live run of 46 lines (every language into and out of English, and Hindi into four others, about the future and the past) all 46 named the right day. Such a line takes about 1 to 2 seconds longer. A quest's date never depended on this: code works it out from the original words.

## Prism: what did they mean?

Once a request is written down, `_shared/meaning.ts` asks Prism two fixed questions, at the same time as the quest is being drafted: is this a task, a message or neither, and is it about medicine or a health appointment? Prism returns a probability for each answer and writes no text.

- **A message, at least 80% sure:** the app offers to send the recording as a voice message. "No, make it a quest" is always there.
- **Neither, at least 80% sure:** the app offers to listen again.
- **Medicine, at least 50% likely:** the app shows the details once more before sending. A needless check costs one tap, so the bar is lower.
- **Anything else, or Prism unreachable:** the quest form opens as usual.

The garden cat uses the same check on favours, so "tell Rohan I miss him" opens the voice recorder. Prism never creates, sends or rewards anything.

In a live check on 27 December 2026 with 30 short sentences written for it, in nine Indian languages, English and Hinglish, 27 of the 28 with a clear answer were sorted correctly, no task was mistaken for a message, and 29 of 30 health answers were right (it missed a physiotherapy reminder). The median was about 0.4 seconds. These are the project's own sentences, not a benchmark.

## Languages

Ten languages work end to end. For each of the eight added on 25 December 2026, a spoken request ("bring my medicines tomorrow evening", read by that language's Bulbul voice) was transcribed, dated and written correctly by the live models.

The app's own text in those eight languages was drafted with `scripts/draft-translations.mts` and checked for completeness, script and placeholders. **It has not been read by native speakers yet.** Edit `src/locales/<code>.json` to correct it.

## Safeguards

- Voice-to-quest returns a draft. A person confirms it before anything is created.
- Model output is cleaned and validated (`quest-draft.ts`). Unknown fields are dropped; the model never writes a date.
- `read-aloud` takes a record id, not text, so it cannot be used as a free speech service.
- Each person has a daily AI allowance (`game_config.ai_calls_per_day`), smaller for demo visitors, and the whole app has one too. The app's total is counted separately, so deleting an account gives nothing back.
- Spoken quest requests are deleted after transcription, and photographed lists after reading. A list photo is stored again only if the person sends the quest with it attached. Recordings are limited to 30 seconds, the Saaras REST limit.

## Calls in two languages

`live-call` handles one spoken sentence at a time: Saaras writes it down, Sarvam Translate translates it, the caption appears on the other phone, and then the voice follows. In a filmed call on the live site on 26 December 2026, the other person began to hear a sentence 5 to 6 seconds after it was said, and saw its caption about 2 to 3 seconds before that. It feels like talking through an interpreter, not like an ordinary phone call, so the app suggests an ordinary call to people who share a language.

- The app asks for this function to run beside the database in Ireland. Run near the caller, it took 4.7 to 6 seconds a sentence instead of 2.5 to 3.
- On the web, the microphone stays open and `src/lib/ear.ts` finds the sentences. It does not listen while the other person's words are playing, so nothing echoes back. On phones with the native app, each sentence is recorded with a tap.
- The other person's words are spoken in a voice like theirs only if they allowed it, and otherwise by Bulbul.
- What was said can be read by the two people on the call and nobody else. The sounds are erased when the call ends and the words within a day. A line someone chooses to keep becomes a memory the whole family can see.
- Questions to ask come from quests, memories and voice messages between the two of them. Surprises are left out. If the model fails, everyday questions take their place.
- Each sentence costs three requests, so calls have their own daily allowance: `call_lines_per_day` (200 a person), `call_lines_per_day_demo` (40 a demo visitor) and `call_lines_per_day_total` (600 for everyone).

## Voice cloning and permission

- Off until the person whose voice it is turns it on in Settings. Turning it off stops it at once.
- The same setting covers calls.
- `own-voice` takes a message id. It only speaks the stored translation of that message, only to its sender or receiver, and the app labels it as AI.
- The recording is sent as `ref_audio` with each request. No voice is created on Sarvam's side with `/voices/create`, and Kinfolk does not store the result.
- Samples can be 15 seconds at most. A longer message borrows a recent shorter one from the same sender to the same receiver.

## Memory search

Captions are turned into vectors the first time a family searches, and stored where only the server can read them. On 26 December 2026, 14 captions and 20 queries in six languages were compared: the `sentence similarity` prefix put a right answer first 17 times, the search prefixes 14 times. Photos without a caption cannot be found.

## When something fails

| Failure | What the person gets |
|---|---|
| No key, or the limit is reached | The typed quest form |
| Dictate fails | Saaras writes down the words |
| Voice cloning fails | A short apology; the original message still plays |
| Transcription fails | A chance to record again or type; voice messages still play |
| Both language models fail | Their own words as the quest, marked for checking |
| Translation fails | The original transcript |
| Bulbul fails | The device's built-in voice |

## The garden cat

`helper` hears a request with Dictate and asks the language model to pick up to five actions, in order, from a fixed list in `supabase/functions/_shared/helper-plan.ts`. The model sees numbered lists of the family's names and the person's own open quests, and answers with a number, so it cannot name a person or quest that is not theirs. The answer is checked, anything odd becomes "I did not catch that", and the function itself changes nothing. The app shows a button that says exactly what will happen, and the person's own tap runs the same rules as every other button.

With several requests in one breath, the app lists them all, asks once, does what it can at once, then opens the screens one at a time and offers the next thing when the person comes back. If any part is not understood, she says so and does nothing.

The recording is sent to Sarvam and not stored. Each request uses one of the person's daily AI helps. Questions about health, news or money are turned back to the family.

`scripts/tour-voices.mts` records the tutorial into `public/tour`, so playing it uses no credit.

## English letters ("Hinglish")

People who speak Hindi, Tamil or another Indian language but read English letters more easily can switch the writing over in Settings or on the sign-in page. It is a choice for that device, like dark mode. Speech, translation and what is stored stay in the language's own script.

- The app's own text is written by the Token Factory model with `scripts/draft-roman.mts`. Each line is compared by sound with a rule-based reading, because a model may quietly swap a word; lines that differ are redone.
- Family messages, captions and calls are converted on the device by `src/lib/roman.ts`, which costs nothing and works at once. It borrows spellings from the app's own text. Tamil and Bengali spellings are the roughest.
- Sarvam's Transliterate was tried first on 27 December 2026. It was good for Hindi, but replaced words in the Tamil and Bengali samples, so it is not used.

## Which voice speaks

Everyone chooses the voice that reads to them in Settings, from the Bulbul voices listed per language in `supabase/functions/_shared/voices.ts`. The server only accepts a voice that speaks the listener's language. The samples in Settings, the tutorial and the demo's Maa are recorded once into `public/tour/` (`scripts/tour-voices.mts`, `scripts/demo-voices.mts`), so playing them never calls the API.

The cast: Maa is `shalini_hi_companion`, Rohan (demo video) is `aayan_hi_conversational`, the garden cat is `ritu_hi_kids` in English and Hindi, a little quick, and `sanchita_enhi_companion` reads to everyone who has not chosen another voice. Bulbul lists only male voices for Punjabi, so `simran_enhi_companion` speaks it there.
