# Architecture and art contract (Pilot A)

## Layout

| Folder | Job |
|--------|-----|
| `src/sim` | Headless match: fixed 60 Hz, seeded RNG, event ledger. No DOM, no Three.js. |
| `src/render` | Three.js view; only reads match state and interpolates between ticks. |
| `src/input` | Keyboard, gamepad and touch merged into one `Command` per tick. |
| `src/ui` | Menus, HUD, settings. |

Same seed plus same commands gives the same match. Stats and Carsten's feedback come only from `MatchState.events`.
Player career controls only `h-christopher`; team mode follows the puck carrier.

Engine: own implementation. BREAKAWAY code was not used (its license file is not verified).

## Model slots for James

- Meters, Y-up, **+Z forward**, root on the ice between the skates. Skater about 1.85 m.
- Material slots: `jersey`, `trim`, `pants`, `helmet`, `skin`, `stick`, `number`.
- Stick blade rests 0.75 m ahead and 0.28 m to the shooting side of the root.
- Clips: `idle`, `glide`, `push`, `turnLeft`, `turnRight`, `stop`, `pass`, `shotCharge`, `shoot`, `check`, `recovery`, `bench`; goalie `ready`, `butterfly`.
- The loader is not built yet; `src/render/playerMesh.ts` is the grey-box stand-in with the same slots.

Rink: 60 × 30 m, corner radius 8.5 m, goal lines 4 m from the end boards. Blue lines at ±7.14 m and the venue measurements are **not verified**.

## Not in Pilot A

Opening sequence, practice, manager mode, four-fixture career and saves (Pilot B), goalie control, penalties, offside, icing, sound, 5 v 5, goalie left/right save clips.
