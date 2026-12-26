# SCR Locker Room — Collection 01

Ten original cosmetic designs, plus the unchanged SCR Original kit. All ten original designs are available at no cost; the ten legacy solid-colour shop kits and prices remain unchanged. None changes health, skills, simulation, team membership, career progression, save format, hitboxes, skeleton, or animations. Christopher alone wears the selected kit (also in quick match/practice); the rest of the team and opposition retain their normal kits. The selected style is device-local and persists in the career-independent profile. The opaque face cage is never recolored or altered.

- Alpenglühen — alpine silhouettes, copper/orange mountain ridges.
- Gletscherbruch — angular white/cyan fracture graphics.
- Mitternachtsfuchs — obsidian/gold chevrons, original geometric fox.
- Nordlicht — indigo, green and violet flowing bands.
- Wolfsrudel — forest-green and silver claws.
- Retro 84 — cream/red/navy heritage stripes.
- Feuersturm — carmine and ember flame shapes.
- Königsklasse — violet, brass, art-deco stepped ornament.
- Tiefsee — petrol/turquoise concentric waves.
- Komet — cyan and magenta comet streaks.

Each skin has separate WebP jersey and helmet prints, its own glove, pants, skate and stick colors, and a real Blender-rendered preview using the project's actual rig and opaque face protection. No team marks, licensed logos, actual names, user data or third-party graphics are used. Source 3D body: Mint Ice Hockey Player, CC0, adapted in the existing project. Texture artwork is original geometric print design.

## Integration
`src/cosmetics/catalog.json` is the palette manifest. `src/render/skinMaterials.ts` adds a per-primitive planar rest-space UV projection only when the delivered jersey or helmet lacks UVs. Existing back number UV and the cage and steel materials are preserved. Cached maps are decoded only for the selected skin. Kit changes take effect at the next match or practice; no simulation state is modified. Controls: main menu or player hub → Shop → select one of the ten original designs → Anziehen. Legacy shop colours remain under Weitere Farben.

## Regenerate
From repository root, `python tools/skins/make_patterns.py` (Pillow); `blender -b --python tools/skins/render_previews.py` (existing source GLB and Blender). Convert each resulting preview PNG to WebP at quality 90. Only the WebP files are included in the repository/build. The portfolio image is composed from these images; not a mocked gameplay screenshot.

## Verification
146 unit/integration tests pass, production Vite build passes, actual GLB skinned geometry/material wiring tested for all 10 looks and every preview rendered with the actual rig. One earlier full test run intermittently failed the pre-existing, randomized stick-grip precision test; the next two complete runs passed. No animation mechanics were changed. Cloud browser hardware WebGL was unavailable, so real Safari/iPhone play remains a manual verification.
