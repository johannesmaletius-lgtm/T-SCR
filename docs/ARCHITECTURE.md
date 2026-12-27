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
Marks and snow come from the feet of the model (`footL`, `footR`), not from the middle of the skater. `src/render/ribbon.ts` draws the arc of the blade in a shot and the way of the puck in a replay.
`ice-wear.webp` and `boards-wear.webp` are laid over ice and boards in the shader; the ice gets worse until the end of a period and is fresh after the break.
Close-ups switch on once `skater.glb` is loaded; reduced motion and practice keep the broadcast view.
Timings and poses to aim for: [MOTION-REFERENCE.md](MOTION-REFERENCE.md).

## Staging

`main.ts` puts a camera shot on stage (`entrance`, `replay`, `final`) while the simulation stands still. `src/render/replay.ts` records the last seconds of a match; `src/render/arena.ts` and `crowd.ts` build the hall. `standsOf` in `director.ts` drives both the stands and the sound: the block of the hosts and the block of the visitors each have a mood of their own. Reduced motion skips all staged shots.

- A replay shows the goal twice (`replayMoment`): from the corner, then slower from behind the net, on the side the puck did not go in.
- `Occasion.away` puts the match into the opponents' hall. `src/career/colours.ts` decides what the visitors wear when two kits are too much alike and which colour is dark enough for lettering.
- `src/render/pace.ts` lowers the resolution, never the simulation, when pictures come too slowly. From the stands figures are drawn with fewer triangles, near the ice with all of them. Pages that cover the hall are not rendered behind.

## Cameras and aim

- `src/render/camera.ts`: from the stands (`frameShot`), on the ice behind the skater (`chaseShot`, setting `camera`), shootout (`penaltyShot`). On a screen higher than wide `uprightShot` replaces the view from the stands: from above, along the rink, attack going up, framed between the plates and the controls. The last three look along the rink, so `turnStick` turns the player's stick before it becomes a command; the simulation knows nothing about cameras.
- `src/render/aim.ts` asks the same functions as the simulation for the receiver and the corner, so the aid never promises something else.

## Shootout and difficulty

- `src/sim/shootout.ts` runs the normal engine with one skater and one goalie. `MatchState.keeper` hands our goalie to the player; only then goalies come out and stand firmer.
- `src/career/difficulty.ts` changes the opponents' skills, their faceoff reaction and the pay. Our own team is never touched.

`src/render/celebrate.ts` holds the confetti for the champions and the streak behind hard shots; `src/audio/song.ts` is our own goal tune as plain data.

## Career rules

- The own club (`Career.club`, SCR in the first season and for the manager) is always team 0 in the engine; home/away only affects the schedule and the income.
- Five clubs, single round robin: four SCR matches. Points 3/2/1/0; overtime until a goal.
- Then two playoff rounds (`advance`): 1 v 4 and 2 v 3, final and match for third. If SCR is last it plays the fourth instead; losing that means a relegation match against Wintersberg. SCR always plays six matches.
- One decision per match, booked once in `Career.decisions`. Club profiles and styles: `data.ts`.
- Penalties (`src/sim/penalties.ts`): one player per side in the box at most; a second foul makes it longer; a goal against ends it.
- A long wind-up close to the net gives the shot away: the goalie moves along and reacts faster (`READ`, `SET` in `goalie.ts`). A quick shot is weaker but surprises him.
- Pulled goalie (`src/sim/pulled.ts`): one or two behind late in the last period, a fourth skater comes on (Christopher if he is on the bench). The goalie returns at the next faceoff once the risk is over.
- Save version 4; versions 1 (four matches, with or without the first story), 2 and 3 are upgraded on loading and go on where they were, a started match included. A season that had ended goes on into the summer.
- `tests/pacing.test.ts` measures the length of a season with the CPU at the controls plus assumed reading times: 50 to 70 minutes at "Normal".
- A fixture's seed comes from the career seed. A started match that is left can only be settled by simulation.
- `commit` books a result once, together with the other matches of the matchday. The table is always derived.
- **All names and balance values are invented and provisional** (`src/career/data.ts`), waiting for James's season data.

## Five against five, rules and play identities

- One engine for both modes. `config.format` is 3 (default, also when missing) or 5, `config.rules` switches offside and icing on. The mode is chosen for a quick match or a new career; `Career.format` is only stored for 5, so every older save stays three against three.
- `Skater.slot` is the place in a line: C, W, D and in the full game a second W and D. Changes, penalties and the bench match by slot, never by role alone.
- The additional four players of a club come from `depth` in `data.ts`. They belong to the club; only the manager career has its own four in the squad and in the lineup (`SLOT_POSITIONS`: ten places, the last four are W, D of line 1 and W, D of line 2).
- `src/sim/rules.ts`: **simplified rules of this game, not those of any league.** Offside is called when the puck is carried in behind a team mate; after a pass or shot the call waits and lapses once everybody is back out. Icing needs a puck from the own half over the goal line, untouched, with a defender closer to it; a short-handed team may do it.
- `src/sim/formation.ts`: where the skaters go in the full game, plus power play and box in both modes. A short-handed team clears the puck; the power play prefers one more pass to a shot from far out.
- Identities (`Identity` in `types.ts`, one per club in `data.ts`) change where a side goes and when it passes, never its skills. `tests/fullGame.test.ts` measures the difference on the ice.
- In the full game a goalie reads a shot later when somebody stands in his sight (`screened` in `goalie.ts`).
- The `carry` event books who kept the puck for a second or longer; the tasks `hold`, `shield` and `powerplay` read the ledger like all others.
- Single skills decide less in the full game, so the difficulty shifts opponents further there (`full` in `difficulty.ts`).

Measured with the CPU playing Christopher, opponents of the first four matchdays, three-minute periods (72 matches per level in 3 v 3, 56 in 5 v 5). It shows the grading, not how it feels to a person:

| Mode | Level | Goals | Shots | Penalties | Won |
| --- | --- | --- | --- | --- | --- |
| 3 v 3 | easy | 2.7 : 1.8 | 24 : 23 | 1.4 | 69 % |
| 3 v 3 | normal | 2.6 : 2.4 | 24 : 23 | 1.5 | 56 % |
| 3 v 3 | hard | 2.0 : 2.6 | 22 : 25 | 1.5 | 46 % |
| 5 v 5 | easy | 2.2 : 1.3 | 18 : 15 | 1.1 | 68 % |
| 5 v 5 | normal | 1.9 : 2.0 | 18 : 18 | 1.1 | 52 % |
| 5 v 5 | hard | 1.4 : 2.1 | 17 : 16 | 1.2 | 41 % |

A match takes 9 to 10 minutes of ice time in both modes; the full game has about four offside calls, icing is rare.

## Overall, money and skins (player career)

- `src/career/overall.ts` turns the event ledger into points; 50 points are one Overall (mean of the four skills). The HUD shows the same calculation live that `commit` books at the end.
- A match that was left is finished by the CPU for the team (`Report.auto`): no statistics, tasks, duel, points, money or awards, and trust, form, energy and skills stay as they were. The cup award needs a final he played (`playedFinal`). Reports from older saves are not rewritten.
- Money and skins live in their own save (`src/career/profile.ts`, `t-scr.profile.v1`) and outlast a career.
- Awards (`src/career/awards.ts`) and the three stars are read from the ledger of matches the player really played; `grant` pays each award once.
- Skins (`src/career/skins.ts`) are colours by material name, worn by Christopher only. Shop pictures: `design/assets/skins/README.md`.

## Further seasons (player career)

- `src/career/seasons.ts` holds everything between two seasons. `nextSeason` is one pure step and one save: the file has the old season or the new one, never something in between. Anything but a valid offer returns the career unchanged.
- Three leagues with five clubs each (`Career.tiers`). The champion swaps with the last club above; the last club of a league defends its place against the champion from below. Exactly one swap per border, so every league keeps five clubs. Nobody drops out of the lowest league: there the last match is a friendly. Leagues without the own club are drawn from the career seed, so opening the summer twice shows the same summer.
- A league up or down moves the strength of a club by five (`TIER_STEP`).
- `offersOf`: the own club always offers, so a career cannot end against his will. Roles decide how much trust a starting place needs (`needsFor`), contracts change the pay per match.
- A long season is a double round robin (`leagueDays` 8 instead of 4) plus the two playoff rounds.
- `src/career/chapters.ts` holds the scenes after season 1. A scene fits the situation, is drawn from the seed and never comes twice in a season; words in `Career.memory` let a decision come back later. More ice time states its risk; the number shown is the number rolled.
- From season 2 on the Overall grows more slowly the higher it is (`develop`).
- Goals of a season pay once at its end, and only if he played at least half of the matches himself. `payOnce` in `profile.ts` remembers how far every career was paid, so an older save file played again earns nothing twice.
- `Career.history` keeps one `SeasonRecord` per season; totals and records are derived.

## Manager career

- `src/career/office.ts` is the season at the desk, `src/career/closing.ts` the summer; both are pure functions. A refused step returns the same career and says why. Pages: `src/ui/officeScreens.ts`.
- `Career.office` exists only in the manager career. Saves from before get it when they are loaded (`equip`): squad, lineup, budget, results and the old signing stay; age, contract and room to grow are added.
- **Books:** every change of the budget goes through `book` with an id that can only be used once per season, so opening amount + bookings = budget at any time. Prize, goals, grant of the board and help after relegation are derived (`settlement`) and booked together with the step into the next season.
- **Market:** drawn from the career seed and the season, so it is the same whenever the page is opened. The asking price follows a player's name, not always his strength. `offerFor` is both what the page shows and what `sign` books. Closed after the regular season. A sale pays at most half of the value, and nobody is sold in the season he came, so trading in circles never pays.
- **Scouting:** `range` always contains the truth, but not in its middle; two reports narrow it.
- **Youth:** two boys a season, one may come up. Up to 23 players grow by playing, more with extra sessions (`mentee`), never beyond `top`. From 32 on they get slower; after a season at 36 they stop.
- **Rotation:** every player has his own load. Tired legs, form and a strange position (8 points) change the skills handed to the engine; the lineup page shows the same number (`today`).
- **Style:** the manager picks one of the play identities; it goes into `config.identities` like that of every club.
- **Never stuck:** a squad always keeps enough players for each position (`needs`); holes in summer are filled from the second team. A club below 20,000 is topped up by the board, which then allows no signings for a season. There is no dismissal.

Measured with two scripted managers in simulated matches (three periods of two minutes, seven seasons, normal): one who does nothing keeps his place or slowly goes down while money piles up; one who rotates, signs and renews within the shown income moves between the two upper leagues and rarely needs the board. This shows the bookkeeping, not how it feels to a person.

## Story and flow (player career)

- `src/career/story.ts` holds six scenes, decisions, reactions and endings; `src/career/tasks.ts` reads the match tasks from the ledger. The decision picks the tasks. All text and values are invented and provisional.
- The rival is the best team mate in Christopher's position and always plays in the other line. Trust decides who starts (second match: always the rival). The first line gets longer shifts (`config.shifts`).
- `next()` in `src/main.ts` is the one main button: report → dressing room → training → scene → briefing → match → ending.
- The ending combines placing (champion, arrived, apprentice) with trust (starting place, contract, loan).
- `src/sim/flow.ts` decides when bench time is wound forward; goals, the break and the own change are never skipped.

## Not built yet

Goalie control in matches, injuries, goalie left/right save clips.
