# Story and Flow Implementation Plan

**Spec:** `docs/superpowers/specs/2026-12-26-story-flow-design.md`. Executed inline, test first.

1. **Tasks** — `src/career/tasks.ts`: `checkTask(id, match)`, `taskText(id, periodSeconds)`; `tests/tasks.test.ts`.
2. **Story** — `src/career/story.ts`: `rivalOf`, `scene`, `choose`, `tasksFor`, `after`, `ending`; career commit books tasks, duel, trust; `tests/story.test.ts`.
3. **Flow** — `src/sim/flow.ts` `benchFast`; `periodTalk` in `src/sim/report.ts`; line-dependent shift length; `tests/flow.test.ts`.
4. **Screens** — `src/ui/storyScreens.ts`, chain in `src/main.ts`, HUD, smoke test.

## Review Focus
- Reload between choice and match: the choice counts once and is not asked again.
- Save from before this change, mid-season: loads and continues.
- Rival benched in chapter 3: lineup stays valid, he is back in chapter 4.
- Goal while fast-forwarding: seen and heard at normal speed.
- Abandoned match: simulated, story continues.
