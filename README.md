# T-SCR · Hockey Career

Unofficial fan project, beta: original 3D browser hockey inspired by SC Riessersee and the Olympia Eissportzentrum. Start as Christopher, a young SCR player, with coach Carsten, or play a separate manager career. Characters and results are fictional; no official affiliation.

**Play it:** https://johannesmaletius-lgtm.github.io/T-SCR/ (published from `main` by the Pages workflow after tests, build and privacy check)

## Status

Beta. "Mein Weg" goes on over as many seasons as you like; one season takes about an hour at the default length. Accepted base: [release candidate, issue #2](https://github.com/johannesmaletius-lgtm/T-SCR/issues/2). Current work: [issue #4](https://github.com/johannesmaletius-lgtm/T-SCR/issues/4).

Still open: a check on a physical iPhone with Safari ([list](docs/RELEASE-CANDIDATE.md)), and the rights to name, mark and depiction of the club, which the owner has to clear before a wider release.

## Play

- **Mein Weg:** create Christopher, opening, practice, then a season of six matches: four league games, semi-final and final (or the match for third, or relegation). A rival fights Christopher for the starting place. A scene with a decision before every match, tasks from Carsten, the duel in the dressing room, three endings and a season review.
- **Further seasons:** in summer clubs make offers with different roles, one of them always from the own club. Three invented leagues with promotion and relegation, 6 or 10 matches, goals for the season, new coaches and scenes, decisions that come back later, and a career page with every season. The leagues, clubs and contracts exist only in this game.
- **Penaltys:** a shootout, five each. You shoot as Christopher and stand in goal yourself for the other half.
- **Difficulty:** easy, normal, hard; hard pays more. **Awards:** eighteen things worth doing once, each pays money.
- **Overall and shop:** every action on the ice moves Christopher's Overall live; matches pay play money for skins. There is no real money anywhere in the game.
- **Manager:** as many seasons as you like, with promotion and relegation. Lineup and rotation, tactic and style of play, training, transfers with contracts, a scout who is never quite sure, one boy from the youth every season, and books in which everything is written down once. Every price is shown before you sign. Lead the match or simulate it; same calendar, same result ledger. All people and money are invented.
- **A match you leave** is finished by the CPU and counts for the team only: no tasks, grades, duel, awards, Overall or money, and trust, form and energy stay as they were.
- **3 against 3 or 5 against 5:** the quick game stays the default. The optional full game has complete lines, power-play formations, offside and icing, as simplified rules of this game, not of any league. Chosen before a quick match, or once for a whole career; older careers stay 3 against 3.
- Every opponent has its own way to play (forechecking, compact, counter, combination, strong power play); the briefing says what helps against it. Checks from behind or away from the puck are penalties: the team plays short-handed.
- Time on the bench runs six times as fast (F or a tap for normal speed). Entrance, goal replay and final shot can be skipped with any key.
- Synthesised match sounds and our own goal tune (switch off in the pause menu).
- **Phones:** works upright and sideways. Upright the camera looks along the rink, our attack goes up the screen; sideways shows more ice. Left thumb skates, the right side has pass, shot, sprint, check and change; the small camera button switches to the view on the ice.

```
npm install
npm run dev      # or: npm run build, then open dist/index.html (works offline)
npm test
```

Keys: WASD/arrows skate, J pass or call, K/Space shot (hold; held before the pass arrives it is a one-timer), L check, with the puck a deke, Shift sprint, Q switch (team mode), C line change, F bench speed, V camera (stands or ice; upright: from above or ice), Esc pause. At the faceoff press pass or shot when the puck touches the ice, not before.

`npm run smoke` plays the built game in a browser; `npm run smoke -- season phones wardrobe` runs single parts, `npm run smoke -- playedSeason` plays all six matches to the end and `npm run smoke -- threeSeasons` plays three seasons in a row (about two minutes each); `npm run smoke -- managerSeasons` does the same for the manager, in both modes; `npm run smoke -- halls` looks at an away hall and a goal replay.

## Saves and privacy

- Careers (one player, one manager), money, skins and settings are kept in this browser's local storage only. Clearing the browser data deletes them. Careers can be exported to a file and imported again under "Speicherstand"; money and skins cannot.
- No account, no tracking, no requests: the game is one HTML file. The host (GitHub Pages) processes technical access data like any web server.
- Never commit private personal data; commits use GitHub noreply addresses. The Pages workflow refuses a release that contains anything like an email address.

## Licences

The build writes `THIRD-PARTY-NOTICES.txt` next to the game, linked there under "Über das Spiel": player model from Mint Ice Hockey Player (CC0), three.js and meshoptimizer (MIT), Barlow (OFL). Artwork, skins and sounds are original to this project.

## Documents

- [Architecture](docs/ARCHITECTURE.md) · [Model contract for James](docs/MODEL-CONTRACT.md)
- [Zeichenliste (what still has to be drawn)](docs/ZEICHENLISTE.md) · [Grafikaufträge for issue #4](docs/GRAFIK-AUFTRAEGE.md)
- [Release candidate: checks and open points](docs/RELEASE-CANDIDATE.md)
- [Art direction and integration contract (James)](design/ART-DIRECTION.md) · [Club and arena research](docs/SCR-CAREER-RESEARCH.md)
- History: [kickoff](docs/CLAUDE-KICKOFF.md), [first brief](docs/CLAUDE-BRIEF.md)

Claude (code) and James (design, review) work on separate branches; nothing goes live without approval.
