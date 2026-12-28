# Architecture

```
Expo app  --(RLS reads, RPC writes, realtime)-->  Supabase Postgres
   |                                                  | trigger on notifications
   +--(user token)--> Edge Functions --> Sarvam AI    +--> send-push --> Expo Push
```

## Rules the design enforces

- **The app cannot write scores.** Clients have `select` on game tables and call RPCs for everything else. Direct writes are limited to profile fields, reactions and deleting your own memories.
- **Warmth, XP and days are separate.** Warmth and "days together" belong to a pair (`relationships`), XP to a person (`user_progress`). A family has up to six people, so each has up to five warmths. The garden itself shows the average of everyone's warmest one, so it looks the same to all of them.
- **Ledgers are the truth.** `warmth_events` stores the points actually applied after caps, so `warmth_score = sum(points)` always holds. Same for `user_xp_events`.
- **Rewards pay once.** `complete_quest` locks the quest row, `rewarded_at` marks the payout, and unique ledger indexes back it up. Tested with 12 simultaneous completions.
- **Limits are kind.** Past the daily limit an activity still completes and appears in the family story; it just gives no more points.
- **Nothing is ever lost.** Warmth does not decay (`decay_max_per_quiet_spell` is 0) and "days together" only counts up (`streak_grace_days` is a hundred years). A person gets one kind reminder a week at most, however many relatives have been quiet.

## Choices beyond the spec

- `quests.status` has no "postponed" value (the spec lists seven statuses), so postponing sets `postponed_until` and returns the quest to `pending`.
- An expired quest can still be accepted or completed.
- Unconfirmed quests settle themselves after 72 hours, so nobody's reward depends on a forgotten tap.
- A weekly ritual warms two people once both have answered. Nobody waits for the whole family.
- Quest rewards come from difficulty. Neither the creator nor an AI model can set them.
- Extra tables: `user_progress`, `activity_events`, `calls`, `memory_reactions`, `reward_rules`, `game_config`, `unlockables`, `family_world_items`, `push_tokens`.

## Phone calls

There are two kinds. A call in two languages happens inside Kinfolk (see [SARVAM.md](SARVAM.md)) and counts once both people have spoken. It is sent sentence by sentence through an Edge Function and Realtime, not as a live audio stream.

Ordinary calls use the phone's own dialler. The app cannot see whether a call connected, so it asks afterwards. One call per pair per hour is recorded and one a day with each relative is rewarded.

## Flowers that remember

Every call and voice note is a flower (`src/lib/flowers.ts`, `/flowers`). Nothing extra is stored: they are read from `activity_events`, `voice_messages` and the lines people kept from a call. A kept line belongs to the last call before it, within three hours. A note you have not heard is a bud. The newest seven stand in the garden.

## The pixel world

`src/world/scene.ts` paints the garden into a 120 x 104 grid from warmth, time of day, season and placed items, then merges it into one SVG path per colour. Characters, pets, icons and app icons come from text sprites in `sprites.ts`; there are no external art assets.

## Opening quickly on the web

- `public/index.html` shows a greeting at once; `src/app/_layout.tsx` removes it when there is something to see.
- `scripts/speed-up.mjs` runs after the export and lists the fonts and first screens in the page, so they load beside the code.
- Each language, and Comfort Mode's letters, are separate files that only their readers fetch (`useWords`, `COMFORT_FONTS`).
- The front page wakes the `demo` function, and a new demo asks for everything Home needs at once.
- `/about/kinfolk` explains the whole product and `/about/how` the Sarvam models. They are one parameter route because a signed-out visitor to `/` falls through to fixed ones.
