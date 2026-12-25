# Sarvam AI integration

Contracts were taken from the official `sarvamai` Python SDK, version 0.1.52. All calls are in `supabase/functions/_shared/sarvam.ts`, server side only, using the `api-subscription-key` header.

| Product | Endpoint | Default model | Used for |
|---|---|---|---|
| Saaras | `POST /speech-to-text` | `saaras:v4`, `codemix` mode | Voice-to-quest, voice message transcripts |
| Sarvam 105B | `POST /v1/chat/completions` | `sarvam-105b`, JSON schema output | Turning a request into a quest draft |
| Token Factory | `POST /v2/chat/completions` | `deepseekv4.1-flash-1017` | Fallback if the primary model fails |
| Mayura | `POST /translate` | `mayura:v1` | Voice messages and quests across languages |
| Bulbul | `POST /text-to-speech` | `bulbul:v3`, speaker `priya` | Reading quests and notifications aloud |

## Safeguards

- Voice-to-quest returns a draft. A person confirms it before anything is created.
- Model output is cleaned and validated (`quest-draft.ts`). Unknown fields are dropped; past or absurd deadlines become "no deadline".
- `read-aloud` takes a record id, not text, so it cannot be used as a free speech service.
- Each user has a daily AI allowance (`game_config.ai_calls_per_day`).
- Spoken quest requests are deleted after transcription. Recordings are limited to 30 seconds, the Saaras REST limit.

## When something fails

| Failure | What the person gets |
|---|---|
| No key, or the limit is reached | The typed quest form |
| Transcription fails | A chance to record again or type; voice messages still play |
| Both language models fail | Their own words as the quest, marked for checking |
| Translation fails | The original transcript |
| Bulbul fails | The device's built-in voice |

Sarvam Vision is not integrated (lower priority in the spec).
