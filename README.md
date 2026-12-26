# T-SCR · Hockey Career

Unofficial private development project: original 3D browser hockey inspired by SC Riessersee and the Olympia Eissportzentrum. Start as Christopher, a young SCR player, with coach Carsten, or play a separate manager career. Fictional characters and results; no official affiliation.

## Start here
- [Claude implementation kickoff](docs/CLAUDE-KICKOFF.md) — approved pilot scope and implementation task.
- [Club/arena research and open-source candidates](docs/SCR-CAREER-RESEARCH.md).
- [Original match-engine brief](docs/CLAUDE-BRIEF.md) — older generic scope; SCR brief supersedes identity.
- [James art direction and integration contract](design/ART-DIRECTION.md).

Use **Issue #1** for coordination: Claude posts code plans/builds/test evidence, James posts design assets and review. Work in separate branches (Claude code / James design). Main contains agreed documentation only at setup; no public/live deployment until approved. Check licenses, official branding and privacy before release. Never commit private personal data; use verified GitHub noreply metadata.

Status: Pilot A and B are playable on a development branch (grey-box players, not published).

## Play

- **Mein Weg:** create Christopher, opening, practice, then four matchdays with training, grades and a table.
- **Overall and shop:** every action on the ice moves Christopher's Overall live; matches pay money for skins.
- **Manager:** lineup, tactic, training, one signing, lead the match or simulate it.
- Saves stay in the browser (one per career) and can be exported and imported.
- Synthesised match sounds (switch off in the pause menu).

```
npm install
npm run dev      # or: npm run build, then open dist/index.html (works offline)
npm test
```

Keys: WASD/arrows skate, J pass or call, K/Space shot (hold), L check, Shift sprint, Q switch (team mode), C line change, F skip while benched, Esc pause.

- [Architecture](docs/ARCHITECTURE.md) · [Model contract for James](docs/MODEL-CONTRACT.md)
- [Zeichenliste (what still has to be drawn)](docs/ZEICHENLISTE.md)
