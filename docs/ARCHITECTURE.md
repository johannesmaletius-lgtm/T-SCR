# Architecture

## Layout

| Folder | Job |
|--------|-----|
| `src/sim` | Headless match and practice: fixed 60 Hz, seeded RNG, event ledger. No DOM, no Three.js. |
| `src/career` | League, training, economy and saves as pure functions. |
| `src/audio` | Synthesised sounds, driven by the event ledger. |
| `src/render` | Three.js view; only reads match state and interpolates between ticks. |
| `src/input` | Keyboard, gamepad and touch merged into one `Command` per tick. |
| `src/ui` | Menus, HUD, settings. |

Same seed plus same commands gives the same match. Stats and Carsten's feedback come only from `MatchState.events`.
Player career controls only `h-christopher`; team mode follows the puck carrier.

Engine: own implementation. BREAKAWAY code was not used (its license file is not verified).

## Models

See [MODEL-CONTRACT.md](MODEL-CONTRACT.md). `src/render/playerMesh.ts` is the grey-box fallback with the same material names.

Rink: 60 × 30 m, corner radius 8.5 m, goal lines 4 m from the end boards. Blue lines at ±7.14 m and the venue measurements are **not verified**.

## Ice effects and close-ups

`src/render/iceEffects.ts` (snow, skate marks, goal lamp) and `src/render/director.ts` (goal and centre-faceoff cameras) only read the match state.
Close-ups switch on once `skater.glb` is loaded; reduced motion and practice keep the broadcast view.
Timings and poses to aim for: [MOTION-REFERENCE.md](MOTION-REFERENCE.md).

## Career rules

- SCR is always team 0 in the engine; home/away only affects the schedule and the income.
- Five clubs, single round robin: four SCR matches. Points 3/2/1/0; overtime until a goal.
- A fixture's seed comes from the career seed. A started match that is left can only be settled by simulation.
- `commit` books a result once, together with the other matches of the matchday. The table is always derived.
- **All names and balance values are invented and provisional** (`src/career/data.ts`), waiting for James's season data.

## Overall, money and skins (player career)

- `src/career/overall.ts` turns the event ledger into points; 50 points are one Overall (mean of the four skills). The HUD shows the same calculation live that `commit` books at the end.
- A match that was left or simulated gives no points and no money.
- Money and skins live in their own save (`src/career/profile.ts`, `t-scr.profile.v1`) and outlast a career.
- Skins (`src/career/skins.ts`) are colours by material name, worn by Christopher only. Shop pictures: `design/assets/skins/README.md`.

## Story and flow (player career)

- `src/career/story.ts` holds the four chapters, decisions, reactions and three endings; `src/career/tasks.ts` reads the match tasks from the ledger. All text and values are invented and provisional.
- The rival is the best team mate in Christopher's position and always plays in the other line. Trust decides who starts (chapter 2: always the rival).
- `next()` in `src/main.ts` is the one main button: report → dressing room → training → chapter → briefing → match → ending.
- `src/sim/flow.ts` decides when bench time is wound forward; goals, the break and the own change are never skipped.
- In the player career the first line gets longer shifts (`config.shifts`).

## Not built yet

Further seasons, goalie control, penalties, offside, icing, 5 v 5, injuries, goalie left/right save clips, arena modules.
