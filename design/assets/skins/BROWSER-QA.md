# Locker Room: Browser QA (27 Dec 2026)

Base: `86ec63bbb3ae0aa9a3a4d1c73ed9c38881059358`. The real Pages response was HTTP 200, 5,506,633 bytes, SHA-1 `3211d79e7d51ab3aa7c1d09ba0b6023e936125d3`, matching the previously deployed build. Chromium direct internet navigation failed in this environment, so the exact downloaded bytes were served over a temporary local HTTP server; game assets are inlined. Chromium software WebGL (SwiftShader), no physical device.

## Confirmed on the published build
- Menu rendered without page/console errors in real Chromium WebGL.
- Shop rendered all 21 selectable kits, including 10 free unique original designs. All ten original browser thumbnails completed and decoded (natural width 420).
- Selected Nordlicht (`aurora`), clicked Anziehen, profile money stayed 0 and worn persisted as aurora. Reload and reopen shop correctly showed Nordlicht / Trägst du gerade.
- Actual rotating/articulated skater with purple/green jersey and helmet rendered in shop, opaque face protection remained.
- Quick match after selection: Christopher alone visibly purple/green; both SCR teammates kept blue, opposing team retained its kit. Two screenshots show different positions and skating poses as play/input continued. Instrumented WebGL draw calls rose from 2,964 to 5,915; no page/console errors. No claim about physical GPU frame rate.
- 390 × 844 Chromium mobile/touch emulation: real CDP finger swipe changed scrollTop 0 → 308 (screen scroll height 1,152); reached and tapped bottom Komet tile, tapped Anziehen, stored worn=comet, no errors. Not physical iPhone Safari.

## One visual defect / minimal fix
The shop's `.rack strong` used `--ink` (#071b33) on dark tile backgrounds: contrast about 1.10:1 on the darkest background and 2.23:1 when the translucent tile lies over white ice. Labels were practically unreadable in screenshots. Change to `--ice` (#f5f8fc). Estimated worst-case contrast 7.29:1 on the brightest possible 72%-opaque dark tile over white. Tested by injecting the exact CSS declaration in actual Chromium: computed colour changed from rgb(7,27,51) to rgb(245,248,252), names clearly legible. The full source with the one-line CSS fix was then built locally; all 193 Vitest tests (23 files) passed and `npm run build` succeeded. No game mechanics, content, save format, assets, wallet or animation changes.

This is a handoff branch only; no main or Pages update.
