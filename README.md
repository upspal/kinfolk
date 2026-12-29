# Kinfolk

**Kinfolk is an app that gets families to talk more.** You call, leave voice notes and ask small favours, each in your own language. Every time you talk, the garden your family shares grows.

*Sarvam AI year-end hackathon. Track: **Call Family More**.*

| **Try it now** | **[Open the demo garden](https://kinfolk-snowy.vercel.app/demo)**. No sign-up. You get a garden of your own, with a sample family in it |
|:---|:---|
| **The product, explained** | [One page with screenshots](https://kinfolk-snowy.vercel.app/about/kinfolk) |
| **Sarvam, step by step** | [Follow one sentence through the models](https://kinfolk-snowy.vercel.app/about/how) |
| **Watch** | [The demo, 77 seconds](https://youtu.be/q5rfUp7DHHk) and [a translated call, 32 seconds](https://youtu.be/srYXpSw_9hM). Both were filmed before the current design |

![The Kinfolk front page: "Maa speaks Hindi. You hear English, in her voice.", beside a pixel garden and a message to play in both languages](docs/images/front-page.png)

**On this page:** [The problem](#the-problem) · [What we built](#what-we-built) · [Sarvam](#sarvam-is-how-they-talk) · [Rewards](#the-garden-pays-you-to-talk) · [Try it in two minutes](#try-it-in-two-minutes) · [Trust](#what-we-promise-the-family) · [How it is made](#how-it-is-made) · [Run it](#run-it-yourself)

## The problem

> "Eaten?" "Yes." "Okay, bye."

Most of us know this call. It is not short because nobody cares. We think it is short for three reasons:

| Why the call is short | What Kinfolk does |
|---|---|
| **We think in different languages.** She is herself in Hindi. He is quicker in English | A call where each person speaks, and hears, their own language |
| **Nobody knows what to ask.** After food and health, it has nowhere to go | Questions drawn from the family's own favours, photos and voice notes |
| **It is easy to leave for tomorrow** | A shared garden where talking counts most, and every talk grows a flower |

It is for families of up to six who live apart: a parent who would rather speak than type, and a grown child who keeps meaning to call.

## What we built

### 1. A call in two languages

The same moment on two phones. Maa speaks Hindi and Rohan gets English, first in writing and then spoken.

<img src="public/shots/call.webp" width="620" alt="Two phones side by side. Rohan's shows Maa's words in English with her Hindi underneath. Maa's shows her own Hindi, and a question to ask Rohan.">

### 2. Something to ask when it goes quiet

This question came from a note in which Maa asked whether he had eaten. The card lights up after a silence. The two of them still do the talking.

<img src="public/shots/quiet.webp" width="380" alt="Gone quiet? Ask Maa: Did you cook something special for yourself today?">

### 3. Voice notes that cross languages, in a voice like hers

If Maa has said yes, Rohan hears the English in a voice like her own. If someone starts to ask a favour but says "I miss you", Kinfolk offers to send it as a message instead of a task.

<img src="public/shots/note.webp" width="380" alt="A voice note from Maa in Hindi, its English translation, and a button to hear it in Maa's voice">

### 4. Favours, asked by speaking

One spoken sentence becomes a small quest with a day, a time and a checklist. If it is about medicine, she is asked to check the details before it goes. A photo of a handwritten list works too.

<img src="public/shots/favour.webp" width="380" alt="A quest from Maa: Bring my medicines tomorrow evening, with her Hindi words, a checklist and a time">

### 5. Made for Maa as much as for Rohan

Comfort Mode is the same garden with big letters and big buttons. A cat on every main screen takes spoken requests ("call Rohan", "make the text bigger") and finds the right button. She asks before anything is sent.

Kinfolk speaks **ten languages**: English, हिन्दी, বাংলা, मराठी, తెలుగు, தமிழ், ગુજરાતી, ಕನ್ನಡ, മലയാളം and ਪੰਜਾਬੀ. One switch writes the Indian ones in English letters ("Aaj tumhari bahut yaad aayi").

<img src="public/shots/comfort.webp" width="380" alt="Comfort Mode in Hindi, with four large buttons">

### 6. Room for the whole family

Everyone lives in one garden, and you share a separate warmth with each of them. Tap Papa, and the big button calls Papa. Calls and voice notes stay between two people, because that is where the real talking happens.

<img src="public/shots/people.webp" width="380" alt="Maa, Papa and Isha side by side, each with a small warmth bar, and Rohan's warmth with Maa below">

## Sarvam is how they talk

Take Sarvam out, and Maa and Rohan have a pretty garden and the same short call. Families switch between Hindi and English in the middle of a sentence, and a parent may not want to type at all.

```mermaid
flowchart LR
  subgraph Call
    A[Maa speaks Hindi] --> B[Saaras writes it down] --> C[Sarvam Translate] --> D[Voice Cloning or Bulbul] --> E[Rohan hears English]
  end
  subgraph Favour
    F[Maa asks for something] --> G[Dictate cleans it up] --> H[Prism: task, message or medicine?] --> I[DeepSeek on Token Factory drafts it] --> J[Maa checks and sends]
  end
```

| Sarvam product | Its job in Kinfolk | Code |
|---|---|---|
| **Saaras** | Writes down each sentence of a call, and every voice note | [`live-call`](supabase/functions/live-call/index.ts), [`process-voice`](supabase/functions/process-voice/index.ts) |
| **Sarvam Translate** (Mayura as backup) | Turns it into the other person's language. Lines that mix languages, such as "तेरा favourite राजमा", go to DeepSeek on Token Factory | [`live-call`](supabase/functions/live-call/index.ts), [`process-voice`](supabase/functions/process-voice/index.ts) |
| **Instant Voice Cloning** | Says the translation in a voice like the speaker's, with permission | [`own-voice`](supabase/functions/own-voice/index.ts), [`live-call`](supabase/functions/live-call/index.ts) |
| **Bulbul** | Reads favours aloud, speaks on calls when a voice is not cloned, and is the cat's voice | [`read-aloud`](supabase/functions/read-aloud/index.ts), [`helper`](supabase/functions/helper/index.ts) |
| **Dictate** | Hears a spoken favour, and drops the "umm" and the changed mind | [`voice-to-quest`](supabase/functions/voice-to-quest/index.ts), [`helper`](supabase/functions/helper/index.ts) |
| **Prism** | Tells "I miss you" from "bring my medicine" | [`meaning.ts`](supabase/functions/_shared/meaning.ts) |
| **Token Factory** (DeepSeek) | Turns words into a quest, and a request to the cat into one of the app's own actions | [`quest-draft.ts`](supabase/functions/_shared/quest-draft.ts), [`helper-plan.ts`](supabase/functions/_shared/helper-plan.ts) |
| **Token Factory** (EmbeddingGemma) | Search "flower" and find "गुड़हल खिला" | [`search-memories`](supabase/functions/search-memories/index.ts) |
| **Sarvam 105B** | Suggests what to ask next on a call, and stands in if DeepSeek fails | [`call-prompts.ts`](supabase/functions/_shared/call-prompts.ts) |
| **Document AI** | Turns a photo of a handwritten list into a checklist | [`voice-to-quest`](supabase/functions/voice-to-quest/index.ts) |

We chose the models by testing them. A few results from our own small checks, not benchmarks:

- Mixed lines: from "तेरा favourite राजमा बनाया है", Sarvam Translate made "Your father has made rasam". DeepSeek got all 17 of our mixed test lines right in nine languages, so it takes those.
- Dates in spoken requests: DeepSeek read all 24 correctly and Sarvam 105B read 21, so DeepSeek drafts quests.
- Questions in ten languages: Sarvam 105B stayed in the right language and took about 1 second. DeepSeek slipped into Hindi for some, so Sarvam 105B writes them.
- Message or task: Prism sorted 27 of 28 clear sentences correctly, and never took a task for a message.
- "परसों" (the day after tomorrow) was often lost in translation, so our code checks that a translation still names the same day.

Every endpoint, model and fallback: [docs/SARVAM.md](docs/SARVAM.md).

## The garden pays you to talk

A reward system pushes people towards whatever it pays for. Ours pays for talking.

| | XP, yours | Warmth, shared |
|---|---:|---:|
| **A call** | **25** | **+10** |
| **A voice note** | **8** | **+4** |
| A shared photo | 5 | +3 |
| A hard favour | 12 | +5 |
| An easy favour | 4 | +2 |

- **Warmth belongs to two people.** It lights the garden and opens a swing, a fountain and pets for the whole family. Calling Papa counts as much as calling Maa.
- **Flowers that remember.** Every call and voice note grows a flower. Tap one to go back to that day, play the note again, or read a line you kept from the call, in both languages. A note you have not heard is a bud.
- **It is not a daily chore.** Warmth never drops, there is no streak to lose, and a reminder comes once a week at most. Home shows two favours at a time, never a wall of them. Rewards have a daily limit, and nobody is ranked.

<img src="public/shots/garden.webp" width="380" alt="The shared garden, with flowers around Rohan, Maa, Papa and Isha">

<img src="public/shots/flower.webp" width="380" alt="A flower for Saturday, 26 December, with Maa's rajma secret in English and Hindi, kept from the call">

## Try it in two minutes

1. **[Open the demo](https://kinfolk-snowy.vercel.app/demo).** You are Rohan, and the cat shows you round. Maa, Papa and your sister Isha are there too.
2. **Listen to Maa's note**, then tap the flowers in the garden. One holds good news from Isha, another a line from Maa worth keeping.
3. **Do her favour.** Tap *I will do it*, then *Mark as done*, and see what opens.
4. **Make a call by yourself.** Tap *Talk to Maa*, then *Talk in your own languages*, then *Open Maa's phone*. She answers in a second tab. Speak from either one.
5. **Tap Papa** at the top. The warmth is now yours and his, and he has a favour to ask.
6. **Become Maa.** Tap *Switch to Maa* to see Comfort Mode in Hindi, and ask for something out loud.

The garden opens in light mode. The moon at the top turns it dark.

With a real family: make an account, and send the code to up to five others. In the demo, Papa and Isha are samples and cannot pick up a call.

## What we promise the family

- **Always a real person.** There is no AI relative to chat to. AI carries what one person said to another.
- **A person presses send.** AI writes a draft and someone in the family reads it first.
- **AI never gives rewards.** XP and warmth are decided in the database. Model output is checked before it is used.
- **Your voice is yours.** Speaking in a voice like yours is off until you turn it on.
- **Calls are forgotten.** The sound goes when the call ends, and the words within a day. Only lines you keep stay.
- **Voice notes stay between two.** The rest of the family can see that one was sent, and never what was said.
- **Families are walled off.** Row-level security guards every table, and our tests try to read and change another family's data.
- **Keys stay on the server.** The app never sees the Sarvam key, and daily limits protect it.

## How it is made

```mermaid
flowchart LR
  App["Expo app: React Native, TypeScript"] -- "reads, guarded by row-level security" --> DB[("Supabase Postgres: rewards, limits, history")]
  App -- "signed-in requests" --> Fn["Edge Functions"] --> S["Sarvam AI"]
  Fn --> DB
  DB -- "live changes" --> App
```

One codebase, running on the web today. The pixel world is drawn by our own small engine from text, with no outside art. More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```bash
npm run typecheck
npm run test:unit           # 27 tests: AI output checks, languages, colours, flowers
npm run test:integration    # 43 tests: pairing, access rules, rewards, limits
npm run test:functions      # 27 tests: server code against a mock of Sarvam, odd input, thirty taps at once
npm run build:web && npm run serve:web &
npm run test:e2e            # real browsers: two people's whole story, a call, the cat, rough handling
```

The last two need `npx supabase functions serve --env-file tests/functions/test.env` running, and `test:e2e` needs Playwright. The Sarvam mock lives only in `tests/`; the app never uses it.

```
src/app         screens (Expo Router)
src/ui          shared components, recorder, profile form
src/world       pixel engine: sprites, icons, the garden scene
src/lib         Supabase client, API calls, queries, audio, push, translations
src/theme       Playful and Comfort design tokens
supabase/migrations   schema, rewards config, engine, RPCs, security, push + cron
supabase/functions    demo, goodbye, helper, live-call, own-voice, process-voice, read-aloud, search-memories, send-push, voice-to-quest
tests           unit, integration, functions, e2e
docs            setup, architecture, Sarvam contracts, checklist
```

## Run it yourself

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

The settings each part needs are listed below. Hosting, push notifications and production setup: [docs/SETUP.md](docs/SETUP.md).

## Environment variables

| Where | Name | Purpose |
|---|---|---|
| `.env` | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY` | Public client settings |
| `supabase/functions/.env` | `SARVAM_API_KEY` | Sarvam AI, server only |
| `supabase/functions/.env` | `PUSH_WEBHOOK_SECRET` | Lets the database call `send-push` |
| `supabase/functions/.env` | `SARVAM_*_MODEL`, `EXPO_ACCESS_TOKEN` | Optional overrides |
