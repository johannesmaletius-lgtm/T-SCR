# T-SCR · Hockey Career

Unofficial private development project: original 3D browser hockey inspired by SC Riessersee and the Olympia Eissportzentrum. Start as Christopher, a young SCR player, with coach Carsten, or play a separate manager career. Fictional characters and results; no official affiliation.

## Start here
- [Claude implementation kickoff](docs/CLAUDE-KICKOFF.md) — approved pilot scope and implementation task.
- [Club/arena research and open-source candidates](docs/SCR-CAREER-RESEARCH.md).
- [Original match-engine brief](docs/CLAUDE-BRIEF.md) — older generic scope; SCR brief supersedes identity.
- [James art direction and integration contract](design/ART-DIRECTION.md).

Use **Issue #1** for coordination: Claude posts code plans/builds/test evidence, James posts design assets and review. Work in separate branches (Claude code / James design). Main contains agreed documentation only at setup; no public/live deployment until approved. Check licenses, official branding and privacy before release. Never commit private personal data; use verified GitHub noreply metadata.

Status: "Mein Weg" is playable from the locker room to the ending, about an hour at the default length (development branch, not published).

## Play

- **Mein Weg:** create Christopher, opening, practice, then a season of six matches: four league games, semi-final and final (or the match for third, or relegation). A rival fights Christopher for the starting place. A scene with a decision before every match, tasks from Carsten, the duel in the dressing room, three endings and a season review.
- **Penaltys:** a shootout, five each. You shoot as Christopher and stand in goal yourself for the other half.
- **Difficulty:** easy, normal, hard; hard pays more. **Awards:** sixteen things worth doing once, each pays money.
- **Overall and shop:** every action on the ice moves Christopher's Overall live; matches pay money for skins.
- **Manager:** lineup, tactic, training, one signing, lead the match or simulate it; same league and playoffs.
- Saves stay in the browser (one per career) and can be exported and imported.
- Every opponent plays differently. Checks from behind or away from the puck are penalties: the team plays short-handed.
- Time on the bench runs six times as fast (F or a tap for normal speed). Entrance, goal replay and final shot can be skipped with any key.
- Synthesised match sounds (switch off in the pause menu).

```
npm install
npm run dev      # or: npm run build, then open dist/index.html (works offline)
npm test
```

Keys: WASD/arrows skate, J pass or call, K/Space shot (hold; held before the pass arrives it is a one-timer), L check, with the puck a deke, Shift sprint, Q switch (team mode), C line change, F bench speed, V camera (stands or ice), Esc pause. At the faceoff press pass or shot when the puck touches the ice, not before.

`npm run smoke` plays the built game in a browser; `npm run smoke -- season touch` runs single parts.

- [Architecture](docs/ARCHITECTURE.md) · [Model contract for James](docs/MODEL-CONTRACT.md)
- [Zeichenliste (what still has to be drawn)](docs/ZEICHENLISTE.md)
