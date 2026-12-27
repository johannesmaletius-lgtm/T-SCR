# Independent P0 review and career art (Issue #4)

Base: Claude `9f631e5c86eb29610a7e81a414bdb41eac47fc34`; cumulative RC `d5d784a02075dce9a54885f3467f9012d04f11b1` behind it. This is a separate branch, not deployed.

## Engineering

- Claude's exact P0: **347/347 tests**, TypeScript/Vite build green. Independent production-build `threeSeasons` HTTP browser run in real Chromium/software WebGL: all season transitions, summer/club switch, both 6/10-game seasons, actual complete accelerated match per year, subsequent auto-settlement, reload and export/import passed (81s, no errors).
- Found and fixed simultaneous promotion/relegation selecting the same club twice (reproducible: seed 9, SCR in tier 1, MOR challenger). Each club can now move at most one adjacent tier, original five clubs per tier maintained. Regression checks 576 short/long, tier/seed/end-result combinations plus the specific seed.
- Found and fixed legacy wallet paid-step gap: opening/importing a known career anchors prior booked fixtures without granting money, so an earlier backup cannot pay a previously credited match again. Old history, wallet, skins and profile are kept. Missing older backups with no newer known record cannot be retroactively inferred; no false claim of exactly-once across independent copied browser profiles or a crash between storage writes.
- Legacy pre-fix reports with no recorded Overall are not counted as *provably played* for season goals/veteran awards; old statistics remain. Three played half-seasons truly required for Veteran. UI discloses unverifiable historical records.
- Candidate with art/QA corrections: **352/352 tests** (35 files), production build/TypeScript green; zero email-like strings in release HTML/notices, required MIT/OFL/CC0 notice markers present; no public personal data added. Exact Git author and committer use noreply.

## Graphics

All 25 requested assets provided in exact paths from `GRAFIK-AUFTRAEGE.md`:
- P0: 7 original narrative WebP (summer road, contract table, new locker room, promotion ice, relegation hall, video room, night bus). Six wired into existing screens (summer, new club outlook, champion/relegation endings, video/bus scenes). Contract-table art reserved for a future signed-contract screen; not shown on unrelated screens.
- P0: 14 individually original monochrome ivory vector signs exactly 64×64, no letters or actual club marks; SCR deliberately excluded. Used in summer offers, league table and season history. Inspected at 32px, distinct silhouettes and personal-data-safe.
- P2: office-night and transfer-desk original WebP; available for Claude's upcoming manager implementation, not force-integrated into old manager layout.
- P3: ice wear 2048×1024, boards wear 2048×256 grayscale; horizontal boards seam verified adjacent pixel differences, both low contrast. Reserved for renderer integration.
- All nine narrative/manager illustrations exactly 1672×941, all 11 WebP <200KB, no EXIF/ICC/XMP. Root decoded and checked all sizes; visual review of all narrative assets and all club marks. No recognizable faces, text, brands or official crests in artwork. [Contact sheet](season-art-review.webp).

## Browser QA

Testing uses actual production JS on local HTTP with headless Chromium and software WebGL. Accelerated clock for repeatable test, not a human skill or actual elapsed playtime measurement. After the first art and fairness patch, all 3 seasons again completed (75s, zero errors), including summer and outlook at desktop/phone/landscape; root visually inspected the new illustrations and text layout. First new season changed club after relegation; ongoing play continued. Final 352-test build with all club marks and corrected legacy award count completed `threeSeasons` again in 76s, zero assertions/browser errors; offers decoded 64×64 SVG marks only for fictional clubs, no SCR logo. Results: SCR in Bergliga (2nd), MOR in Talliga (4th then 5th), profile money 2110 fictional units. Desktop and portrait offer screens verified visually.

Physical iPhone/Safari, long human match feel and progression balance remain open. P1 optional 5v5/expanded rules and P2 multi-season manager are still future Claude work. Keep 3v3 compatibility, no automatic release or live merge, rights clarification remains with owner.
