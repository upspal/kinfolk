# Sarvam AI integration

Contracts were checked on 25 December 2026 against Sarvam's OpenAPI spec (https://docs.sarvam.ai/openapi/apis.json) and the official `sarvamai` SDK. All calls are in `supabase/functions/_shared/sarvam.ts`, server side only, using the `api-subscription-key` header.

| Product | Endpoint | Default model | Used for |
|---|---|---|---|
| Saaras | `POST /speech-to-text` | `saaras:v4`, `codemix` mode | Voice-to-quest, voice message transcripts |
| Token Factory | `POST /v2/chat/completions` | `deepseekv4.1-flash-1017`, JSON schema output | Turning a request into a quest draft |
| Sarvam 105B | `POST /v1/chat/completions` | `sarvam-105b` | Fallback if DeepSeek fails |
| Sarvam Translate | `POST /translate` | `sarvam-translate:v1` | Voice messages and quests across languages |
| Mayura | `POST /translate` | `mayura:v1` | Romanised Hindi (automatic language detection) and fallback |
| Document AI | `POST /doc-ai/v1/job/parse`, then status and results | Sarvam Vision, `mixed` content | Photographed lists and prescriptions |
| Bulbul | `POST /text-to-speech` | `bulbul:v4-flash`, one voice for each language | Reading quests and notifications aloud |

## Check it with a real key

```bash
npm run check:sarvam     # reads SARVAM_API_KEY from supabase/functions/.env
```

This speaks a Hindi request with Bulbul, transcribes it with Saaras, translates it with Mayura and turns it into a quest draft with each language model. It uses a small amount of credit.

## Why these defaults

A small live check on 25 December 2026 (8 requests, 3 runs each) decided them. DeepSeek read all 24 deadlines correctly and `sarvam-105b` 21, sometimes inventing a time. Mayura garbled mixed Hindi-English sentences that `sarvam-translate` handled. Both model choices can be changed with environment variables. The language model only names the day; code works out the date.

## Languages

Ten languages work end to end. For each of the eight added on 25 December 2026, a spoken request ("bring my medicines tomorrow evening", read by that language's Bulbul voice) was transcribed, dated and written correctly by the live models.

The app's own text in those eight languages was drafted with `scripts/draft-translations.mts` and checked for completeness, script and placeholders. **It has not been read by native speakers yet.** Edit `src/locales/<code>.json` to correct it.

## Safeguards

- Voice-to-quest returns a draft. A person confirms it before anything is created.
- Model output is cleaned and validated (`quest-draft.ts`). Unknown fields are dropped; the model never writes a date.
- `read-aloud` takes a record id, not text, so it cannot be used as a free speech service.
- Each user has a daily AI allowance (`game_config.ai_calls_per_day`).
- Spoken quest requests are deleted after transcription, and photographed lists after reading. A list photo is stored again only if the person sends the quest with it attached. Recordings are limited to 30 seconds, the Saaras REST limit.

## When something fails

| Failure | What the person gets |
|---|---|
| No key, or the limit is reached | The typed quest form |
| Transcription fails | A chance to record again or type; voice messages still play |
| Both language models fail | Their own words as the quest, marked for checking |
| Translation fails | The original transcript |
| Bulbul fails | The device's built-in voice |

Sarvam Vision is not integrated (lower priority in the spec).
