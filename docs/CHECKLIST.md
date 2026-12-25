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

Foundation, warmth, XP, streaks, quests (including recurring), rituals, memory wall, voice messages, translation, read-aloud, unlockable garden, English and Hindi interface, push pipeline.

## Still to verify

- [ ] Push delivery to a physical phone (needs an EAS project)
- [ ] Recording, calls and layout on physical iOS and Android devices (bundles compile; only the web build has been run)
- [ ] Native speakers to read the eight newer translations (`src/locales`)

## Not built

- Password reset and account deletion screens (needed before a store release)
- Leaving a family or removing a member
- Sarvam Vision, weekly scrapbook, family wellbeing
- Reporting and moderation tools
