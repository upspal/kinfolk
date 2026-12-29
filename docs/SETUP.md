# Production setup

## 1. Supabase project

Create a project, then:

```bash
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push
npx supabase secrets set --env-file supabase/functions/.env
npx supabase functions deploy
```

`db push` creates every table, policy, RPC, the private `family-media` bucket and the hourly housekeeping job. If email confirmation is on, new users confirm by email before signing in.

Put the project URL and publishable key in `.env` before building the app.

## 2. Push notifications

In-app notifications work without this section. For phone notifications:

1. `npx eas-cli init` (adds the EAS project id to `app.json`) and make a development or production build. Expo Go cannot receive remote push on Android.
2. Set `PUSH_WEBHOOK_SECRET` as a function secret (any long random string).
3. Tell the database where to send them, in the SQL editor:

```sql
insert into private.settings values
  ('push_url', 'https://<ref>.supabase.co/functions/v1/send-push'),
  ('push_secret', '<the same secret>');
```

People turn notifications on in Settings; the app never asks at launch.

## 3. Web

**Vercel (recommended):** import the repository at vercel.com/new and add two environment variables, `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` (the publishable key). `vercel.json` holds the rest. Then set the site address as the Site URL under Authentication in Supabase.

**GitHub Pages** also works, but link previews of invitations may not. Build with the hosted project's public settings, then publish `dist/` to the `gh-pages` branch:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co EXPO_PUBLIC_SUPABASE_KEY=<publishable key> \
EXPO_PUBLIC_WEB_URL=https://<user>.github.io/kinfolk npm run build:pages
```

For any other host:

`npm run build:web` writes a static site to `dist/`. Serve it with every unknown path falling back to `index.html`.

## AI spending

`game_config.ai_calls_per_day` limits each person and `ai_calls_per_day_total` limits everyone together (500 a day). When the total is reached, people can still type. Calls in two languages are counted separately, by sentence, with `call_lines_per_day`, `call_lines_per_day_demo` and `call_lines_per_day_total`.

## Tuning rewards

All values live in two tables: `reward_rules` (XP, warmth and daily limit per activity) and `game_config` (floor, caps, and how long quiet may last before anything changes; today nothing ever drops). Change a row; no release is needed. Quests keep the reward they were created with.

## Larger families

`families.max_members` defaults to 2. Raise it to let more people join with the same code. Warmth is kept per pair.
