# Kinfolk

*A little world that grows with your family.*

**[Try the demo garden, no sign-up](https://kinfolk-snowy.vercel.app/demo)** · **[Open Kinfolk](https://kinfolk-snowy.vercel.app)** · **[Watch the 77-second demo](https://youtu.be/q5rfUp7DHHk)** · **[See the new translated calls (32 seconds)](https://youtu.be/srYXpSw_9hM)**

Make an account, share the code with one family member, and watch the garden change.

![The Kinfolk front page: "Maa speaks Hindi. You hear English, in her voice.", beside a pixel garden and a message to play in both languages](docs/images/front-page.png)

![The home screen with a pixel garden and a big Talk to Maa button, the quest journal, the character screen, and Maa's home in Comfort Mode with large Hindi text](docs/images/screens.png)

Kinfolk is a private, shared pixel world for families who live apart. Phone calls, voice messages, photos and small favours make a shared garden bloom. Everyday errands become friendly quests, and a parent can create one simply by speaking.

It works in ten languages: English, हिन्दी, বাংলা, मराठी, తెలుగు, தமிழ், ગુજરાતી, ಕನ್ನಡ, മലയാളം and ਪੰਜਾਬੀ. Each person picks their own, and Kinfolk translates between them.

Built with Expo (React Native, TypeScript), Supabase, and Sarvam AI.

## How Sarvam AI is used

| When | Product |
|---|---|
| **A family call where each person speaks, and hears, their own language**, with live captions | Saaras, Sarvam Translate, then Voice Cloning or Bulbul, sentence by sentence |
| During that call, questions worth asking appear, taken from the two people's own quests, memories and messages | Sarvam 105B, with DeepSeek on Token Factory as backup |
| Someone photographs a handwritten shopping list or a prescription, and it becomes a checklist | Document AI (Sarvam Vision) |
| A one-minute tutorial from the same cat, spoken in all ten languages, with a skip button | Written with Token Factory, recorded once with Bulbul |
| **The garden cat**: tap her on any main screen, say what you want in your own words ("call Rohan", "make the text bigger", "what do I have to do today?"), or several things in one breath, and she does the tapping. She asks before anything is sent or changed | Dictate, DeepSeek on Token Factory, Bulbul |
| A parent speaks a request in any of the ten languages, or a mix, and changes their mind halfway ("tomorrow, no, Saturday") | Dictate, with Saaras as backup |
| A voice message is written down exactly as it was said | Saaras (speech to text) |
| The words become a quest with a day, time and checklist | DeepSeek on Sarvam's Token Factory, with Sarvam 105B as backup |
| **"I miss you" is not a chore**: if a spoken request sounds like a message, the app offers to send it in the person's own voice. If it is about medicine or a doctor, it asks them to check the details first | Sarvam Prism |
| A voice message is read in the other person's language | Sarvam Translate, with Mayura as backup |
| **Hinglish, and the same for all nine languages**: one switch writes everything in English letters ("Aaj tumhari bahut yaad aayi") while people still speak and hear their own language | The app's text by Token Factory, checked by sound; family messages converted on the phone |
| "Listen" on any quest or message | Bulbul (text to speech), with a native voice for each language |
| Maa speaks Hindi and Rohan hears it in English, in a voice like hers, if she allows it | Instant Voice Cloning |
| Searching memories for "flower" finds "गुड़हल खिला" | EmbeddingGemma 2 on Token Factory |

**To try the call alone:** open the demo, tap *Call*, then *Talk in your own languages*, then *Open Maa's phone*. She answers in a second tab. Speak from either one.

The person always confirms a quest before it is sent, and AI never decides rewards. Details: [docs/SARVAM.md](docs/SARVAM.md).

## Run it locally

You need Node 22+, Docker, and optionally the Expo Go app or a simulator.

```bash
npm install
npx supabase start                 # Postgres, Auth, Realtime, Storage; applies all migrations
cp .env.example .env               # paste the publishable key from `npx supabase status`
npm run seed                       # optional demo family
npm run web                        # or: npm start, then open on a phone
```

Demo accounts (password `kinfolk-demo`): `maa@kinfolk.demo` (Hindi, Comfort Mode) and `rohan@kinfolk.demo` (English, Playful Mode). Open them in two browsers to watch changes arrive live.

On a real phone, set `EXPO_PUBLIC_SUPABASE_URL` to your computer's LAN address.

### Turn on the AI features

```bash
cp supabase/functions/.env.example supabase/functions/.env    # add SARVAM_API_KEY
npm run functions
```

Without a key the app still works: quests are typed, voice messages play without a transcript, and "Listen" uses the device's own voice.

Hosting, push notifications and production setup: [docs/SETUP.md](docs/SETUP.md).

## Environment variables

| Where | Name | Purpose |
|---|---|---|
| `.env` | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY` | Public client settings |
| `supabase/functions/.env` | `SARVAM_API_KEY` | Sarvam AI, server only |
| `supabase/functions/.env` | `PUSH_WEBHOOK_SECRET` | Lets the database call `send-push` |
| `supabase/functions/.env` | `SARVAM_*_MODEL`, `EXPO_ACCESS_TOKEN` | Optional overrides |

## Tests

```bash
npm run typecheck
npm run test:unit           # AI output validation, time zones, fallbacks
npm run test:integration    # against the local stack: pairing, RLS, rewards, decay
# With `npx supabase functions serve --env-file tests/functions/test.env` running:
npm run test:functions      # edge functions against a Sarvam contract mock
npm run build:web && npm run serve:web &
npm run test:e2e            # two browsers: the whole story, then a call in two languages
```

`test:e2e` needs Playwright available (`npm i -D playwright && npx playwright install chromium`). The Sarvam mock lives only in `tests/`; the app never uses it.

## Structure

```
src/app         screens (Expo Router)
src/ui          shared components, recorder, profile form
src/world       pixel engine: sprites, icons, the garden scene
src/lib         Supabase client, API calls, queries, audio, push, translations
src/theme       Playful and Comfort design tokens
supabase/migrations   schema, rewards config, engine, RPCs, security, push + cron
supabase/functions    live-call, voice-to-quest, process-voice, read-aloud, send-push
tests           unit, integration, functions, e2e
docs            setup, architecture, Sarvam contracts, checklist
```

How it works: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Status against the spec: [docs/CHECKLIST.md](docs/CHECKLIST.md).
