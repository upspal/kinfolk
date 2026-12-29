# Checklist

## Acceptance criteria

| # | Criterion | Evidence |
|---|---|---|
| 1-2 | Two people register, join, see the same world | `family.test.ts`, e2e |
| 3-5 | Create, assign, notify, accept, complete a quest | `quests.test.ts`, e2e |
| 6-8 | Status, rewards exactly once, shared history | `quests.test.ts`, e2e |
| 9 | Warmth changes the shared interface | `scene.ts`, e2e |
| 10 | Asynchronous voice messages | `connection.test.ts`, e2e |
| 11 | Voice to structured quest through Saaras | `functions.test.ts`, plus a live run with real Sarvam models |
| 12 | Both modes on the same data | e2e |
| 13 | Access controls | `family.test.ts` |

## Built

Foundation, families of up to six, a warmth for each pair, XP, days together, quests (including recurring), rituals, memory wall, voice messages, translation, calls in two languages with things to ask, read-aloud, unlockable garden, an interface in ten languages, a helper cat you can talk to, search by meaning, a one-tap demo, dark mode, push pipeline.

## Still to verify

- [ ] Push delivery to a physical phone (needs an EAS project)
- [ ] Recording, calls and layout on physical iOS and Android devices (bundles compile; only the web build has been run)
- [ ] Native speakers to read the eight newer translations (`src/locales`)

## Not built

- Password reset by email (needs an email service; changing a known password works)
- Weekly scrapbook, family wellbeing
- Reporting and moderation tools
