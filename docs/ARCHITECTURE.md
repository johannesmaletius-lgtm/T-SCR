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

## Staging

`main.ts` puts a camera shot on stage (`entrance`, `replay`, `final`) while the simulation stands still. `src/render/replay.ts` records the last seconds of a match; `src/render/arena.ts` and `crowd.ts` build the hall. `crowdLevel` in `director.ts` drives both the stands and the sound. Reduced motion skips all staged shots.

## Cameras and aim

- `src/render/camera.ts`: from the stands (`frameShot`), on the ice behind the skater (`chaseShot`, setting `camera`), shootout (`penaltyShot`). On a screen higher than wide `uprightShot` replaces the view from the stands: from above, along the rink, attack going up, framed between the plates and the controls. The last three look along the rink, so `turnStick` turns the player's stick before it becomes a command; the simulation knows nothing about cameras.
- `src/render/aim.ts` asks the same functions as the simulation for the receiver and the corner, so the aid never promises something else.

## Shootout and difficulty

- `src/sim/shootout.ts` runs the normal engine with one skater and one goalie. `MatchState.keeper` hands our goalie to the player; only then goalies come out and stand firmer.
- `src/career/difficulty.ts` changes the opponents' skills, their faceoff reaction and the pay. Our own team is never touched.

`src/render/celebrate.ts` holds the confetti for the champions and the streak behind hard shots; `src/audio/song.ts` is our own goal tune as plain data.

## Career rules

- SCR is always team 0 in the engine; home/away only affects the schedule and the income.
- Five clubs, single round robin: four SCR matches. Points 3/2/1/0; overtime until a goal.
- Then two playoff rounds (`advance`): 1 v 4 and 2 v 3, final and match for third. If SCR is last it plays the fourth instead; losing that means a relegation match against Wintersberg. SCR always plays six matches.
- One decision per match, booked once in `Career.decisions`. Club profiles and styles: `data.ts`.
- Penalties (`src/sim/penalties.ts`): one player per side in the box at most; a second foul makes it longer; a goal against ends it.
- A long wind-up close to the net gives the shot away: the goalie moves along and reacts faster (`READ`, `SET` in `goalie.ts`). A quick shot is weaker but surprises him.
- Pulled goalie (`src/sim/pulled.ts`): one or two behind late in the last period, a fourth skater comes on (Christopher if he is on the bench). The goalie returns at the next faceoff once the risk is over.
- Save version 3; versions 1 (four matches, with or without the first story) and 2 are upgraded on loading and go on with the playoffs.
- `tests/pacing.test.ts` measures the length of a season with the CPU at the controls plus assumed reading times: 50 to 70 minutes at "Normal".
- A fixture's seed comes from the career seed. A started match that is left can only be settled by simulation.
- `commit` books a result once, together with the other matches of the matchday. The table is always derived.
- **All names and balance values are invented and provisional** (`src/career/data.ts`), waiting for James's season data.

## Overall, money and skins (player career)

- `src/career/overall.ts` turns the event ledger into points; 50 points are one Overall (mean of the four skills). The HUD shows the same calculation live that `commit` books at the end.
- A match that was left is finished by the CPU for the team (`Report.auto`): no statistics, tasks, duel, points, money or awards, and trust, form, energy and skills stay as they were. The cup award needs a final he played (`playedFinal`). Reports from older saves are not rewritten.
- Money and skins live in their own save (`src/career/profile.ts`, `t-scr.profile.v1`) and outlast a career.
- Awards (`src/career/awards.ts`) and the three stars are read from the ledger of matches the player really played; `grant` pays each award once.
- Skins (`src/career/skins.ts`) are colours by material name, worn by Christopher only. Shop pictures: `design/assets/skins/README.md`.

## Story and flow (player career)

- `src/career/story.ts` holds six scenes, decisions, reactions and endings; `src/career/tasks.ts` reads the match tasks from the ledger. The decision picks the tasks. All text and values are invented and provisional.
- The rival is the best team mate in Christopher's position and always plays in the other line. Trust decides who starts (second match: always the rival). The first line gets longer shifts (`config.shifts`).
- `next()` in `src/main.ts` is the one main button: report → dressing room → training → scene → briefing → match → ending.
- The ending combines placing (champion, arrived, apprentice) with trust (starting place, contract, loan).
- `src/sim/flow.ts` decides when bench time is wound forward; goals, the break and the own change are never skipped.

## Not built yet

Further seasons, goalie control in matches, offside, icing, 5 v 5, injuries, goalie left/right save clips.
