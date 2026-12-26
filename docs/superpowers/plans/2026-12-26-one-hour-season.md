# One-hour season: implementation plan

> **For agentic workers:** execute task by task (superpowers:executing-plans), test first.

**Goal:** "Mein Weg" is a complete season of about 60 minutes with story, playoffs and a living arena.

**Architecture:** The engine gains penalties and club styles as config. The career gains staged fixtures (`Fixture.stage`), decisions and objectives as pure functions. Staging (entrance, replay, intermission) lives in the view and `main.ts` and never changes the simulation.

**Tech stack:** TypeScript, Three.js, Vitest, Vite single file. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-one-hour-season-design.md`

## Global constraints
- `src/sim` and `src/career` stay free of DOM and Three.js; same seed and commands give the same match.
- No faces, no real names, no sponsors. German UI copy.
- Version 1 saves are upgraded, never rejected or overwritten unread.
- Commits use noreply metadata.

## Review focus
- Version 1 save with a finished four-match season: goes on with the semi-final.
- Reload between decision and match, or during a match: decision counts once, match cannot be rerolled.
- Penalised centre at a faceoff, or Christopher in the box when the lines change: play goes on, nobody appears twice.
- Pause, blur or a key press during entrance, replay or intermission: nothing gets stuck.
- SCR last in the table: still six matches and an ending.

## Tasks

1. **Penalties and styles** (`src/sim/penalties.ts`, `check` in `actions.ts`, `shifts.ts`, `stoppage.ts`, `ai.ts`; test `tests/penalties.test.ts`)
   - `TeamState.box: { id, role, left } | null`; event `penalty` (`actor`, `target`, `reason: 'interference' | 'behind'`), event `penaltyEnd`.
   - Check on a player without the puck, or from behind: whistle, box for `max(15, periodSeconds * 0.12)` s of play. A second foul extends the box. A goal against the short side ends it.
   - `config.styles?: [Style, Style]`, `Style = { check, shoot, pass }` multipliers (1 = neutral). `faceoffTaker(state, team)` replaces "the centre".
   - Tests: box empties the role, line change keeps it empty, return after time, goal ends it, faceoff without a centre, 1–5 penalties per simulated match on average.
2. **Season with playoffs** (`career.ts`, `data.ts`, `save.ts`; tests `career`, `save`)
   - `SEASON_DAYS = 6`, `Fixture.stage`, `LEAGUE`, club `WIN`, `advance(c)`, `placement(c)`, `upgrade(v1)`; version 2.
   - Club profiles: skills, style, tactic, short scouting text, kit colour.
3. **Objectives** (`src/career/objectives.ts`; test `tests/objectives.test.ts`): one set per matchday, live progress, trust and form when all are met.
4. **Story** (`src/career/story.ts`; test `tests/story.test.ts`): `sceneFor(c)`, `decide(c, option)`, `ending(c)`, `review(c)`.
5. **Arena** (`src/render/arena.ts`, `crowd.ts`, `rinkMesh.ts`, `playerMesh.ts` kits): stands, roof, lamps, boards, ice texture, scoreboard, instanced crowd with excitement.
6. **Staging** (`src/render/replay.ts`, `director.ts`, `view.ts`, `main.ts`; test `tests/replay.test.ts`): entrance, slow-motion replay, final celebration, skip on any key.
7. **Screens and flow** (`careerScreens.ts`, `screens.ts`, `hud.ts`, `style.css`, `main.ts`): scene, briefing, intermission, ending, review, automatic bench fast-forward, length choice, grain.
8. **Sound** (`sound.ts`, `cues.ts`): crowd by excitement, clapping rhythm, boards and post, skating, quiet pad in scenes.
9. **Pacing and proof** (`tests/pacing.test.ts`, `scripts/smoke.cjs`, docs): a season measures 50–70 minutes; browser run through a whole season to the ending.
