# Release candidate (issue #2)

## How to check

```
npm ci
npm test
npm run build
npm run smoke
npm run smoke -- playedSeason
```

`smoke` needs Playwright with Chromium and writes its pictures to `smoke-output/`.

| Part | What it shows |
|------|---------------|
| `season` | Six matches left and settled: result counts, nothing personal, no money, no award |
| `wholeMatch`, `playedSeason` | Matches played to the end: statistics, tasks, Overall, pay, awards once |
| `managerAndShop` | Manager season simulated to the end, buying and wearing a skin, reload |
| `wardrobe` | All 21 looks at 390×844 with an old profile: name readable, model dressed, kept after a reload |
| `phones` | 390×844, 360×800, 844×390: no plate or button covers another, stick plus shot with two fingers, turning, camera button |
| `penalties` | Shootout with both roles to the end |

## Still to be checked by hand: iPhone with Safari

Everything above ran in Chromium with emulated phones. On a real device:

- [ ] Upright and sideways: plates and buttons clear of the camera island and the home bar
- [ ] Turning during a match, with a finger on the stick
- [ ] Stick plus pass or shot for a whole period, no zoom, no scrolling, no text selection
- [ ] Sound after the first tap, silent when switched off
- [ ] Smooth picture with "Grafik: Sparsam" and "Hoch", heat after a whole match
- [ ] Save still there after closing Safari; export and import of a career
- [ ] Upright camera: no dizziness when the puck changes sides quickly

## For the owner

- Rights to the name, the mark and the depiction of the club have to be cleared before a wider release. Nothing in the game claims they are.
