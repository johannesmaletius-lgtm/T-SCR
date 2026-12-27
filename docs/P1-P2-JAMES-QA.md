# Independent P1/P2 acceptance — 27 December 2026

Live main base `291adb7240c33c6f5f55a79ac6ae6e9ae13fcf5d`. P1 full-game hockey and P2 multi-season manager had already been published. The original deployed index.html was downloaded (7,781,933 bytes, SHA-1 `aed93517354dbef1161464366840b0e1e8a775b4`) and was byte-identical to an independent production build of this exact main. 411/411 original unit tests passed.

## Independent browser acceptance

The production build was served over HTTP in Chromium with software WebGL. The `fullGame` (60s) and `managerSeasons` (76s) sections ran sequentially rather than overloading the renderer, zero errors. Full 5v5 career match; quick match with 12 figures in 1280×720, 390×844, 844×390; choice and new career persistence. Desktop and mobile images visually inspected: puck halo and controlled player legible, portrait camera correctly oriented, manager office/transfer illustrations coherent with the rest of the game. Three manager seasons in 3v3, one in 5v5, scouted/contracted, youth promoted, an observed sale, fatigue/rotation, played and abandoned and simulated games, cash ledger per matchday, renewals, season transitions plus save/reload/export/import. The 3v3 sample reached a promotion then a relegation; 5v5 also promoted. Clock acceleration is not a real human playthrough. Actual iPhone/Safari and real-device frame rates unverified.

## Corrected defects

1. Offside must mark the blue-line crossing before possession changes: a lone early receiver collecting on the same tick used to hide himself from `early()`. A delayed-offside shot also used to score before rule enforcement. Split enforcement before/after pickup and disallow that goal; a cleared zone still allows legal goals. An illegal pass no longer credits completion/one-timer. Only rules-enabled 5v5 affected.
2. Icing is evaluated before a defender's instantaneous puck pickup; this fixes the case where a fast defender was incorrectly treated as cancelling icing.
3. An empty-net penalty could leave the full lineup after the goalie returned, because the two skaters have the same slot. Ensure both leave that slot until penalty ends; tested 3v3 and 5v5, both offenders and pending line change, exact restored slot.
4. Manager summer preview now includes wages and headcount of second-team replacements that `fillUp` necessarily brings in. Exact wage/headcount equality instead of loose inequality; both formats, three seasons letting everyone go. Round season prizes to whole game-money units to remove floating point cents.
5. Manager saves must reconcile `opening + books == budget` (floating tolerance for legacy round-off). Malformed/corrupted ledger refused; previous valid saves remain compatible. Adapted one save-separation fixture so its changed budget is supported by its initial books; original separation assertion retained.
6. Manual reserve/lineup swap now recalculates displayed fatigue from the new lineup immediately, matching the engine's individual energy values.

### Regression evidence

Copied the new tests onto the exact original main: nine failures and one passing clearance-control in the targeted comparison. Candidate: **420/420 tests in 37 files**, new targeted checks green, TypeScript/Vite and privacy/third-party notice gates green. Final candidate reran both actual HTTP browser sections: `fullGame` 53s, `managerSeasons` 64s, zero assertions/browser errors; 3v3 finished T2 fourth, second, first/promoted and 5v5 T2 fourth. Final budget 48,200 and 29,000 fictional units respectively; ledger, transfers, export/import and reload verified. Nine additional tests; the enhanced summer tests and save fixture retain intent. No e-mail-like strings in production HTML/notices; no raw private metadata. Candidate is separate; no Pages or main changes.

## Balancing sanity check

24 paired short CPU-v-CPU games per version, 12 seeds per 3v3/5v5, same normal difficulty, 3×60 seconds. Result: all 24 paired *summaries* identical, no hangs, including score, regulation time, shots, offside, icing, penalties and pulled goalie count. 3v3 aggregate 9:7 goals, 194 shots, 8 penalties; 5v5 5:7 goals, 131 shots, 7 penalties, 9 offside. Raw [pilot results](P1-P2-QA-PILOT.json). These are a small sanity check, not a balance claim; dedicated regression scenarios exercise rare rules. Keep difficulty curves unchanged until human tests. Strong-powerplay identity still deserves a targeted human or larger conditional PP test, as Claude noted; don't blindly boost it on the basis of rare full-match goals.

P3 still belongs to Claude's visual integration: the two original wear textures already exist, no need to regenerate them. Retain the 3v3 and 5v5 options, all assets and saves. Human controls/feel, real iPhone Safari, licensed club identity and final release approval remain open.
