# Model contract (for James)

Answers to the Issue #1 review. The loader is in `src/render/modelLoader.ts`; the checks are in `src/render/modelContract.ts`.

## Where the files go

`design/assets/models/skater.glb` and `goalie.glb`. They are picked up at the next build. Without them the game shows the grey-box. Contract problems are printed as console warnings.

## Rig and animation

**Embedded skeleton with named clips** (no node-driven poses). Three.js `AnimationMixer`, 0.12 s crossfade. A missing clip falls back to a related one, so a first sample with only `idle` already loads.

| Clip | Playback |
|------|----------|
| `idle`, `glide`, `push`, `turnLeft`, `turnRight`, `stop`, `recovery`, `bench` | loop, about 1 s |
| `pass`, `shoot`, `check` | once, 0.35 s |
| `shotCharge` | once and hold, 0.8 s |
| goalie `ready` | loop |
| goalie `butterfly`, `saveLeft`, `saveRight` | once and hold, 0.6 s |
| goalie `recovery` | loop |

The simulation does not trigger `saveLeft`, `saveRight` or goalie `recovery` yet.

## Shape

- Meters, Y-up, **+Z forward**, root on the ice between the skates, about 1.85 m.
- Author a **left shot**: in `idle` the blade tip is at x = +0.28, y = 0, z = +0.75. Right shots are mirrored by the loader.
- No face. Closed helmet and cage.
- Skater and goalie ≤ 25 000 triangles, ≤ 10 meshes each (draw calls), ≤ 65 bones, textures ≤ 1024 px, each GLB ≤ 800 KB (everything is inlined into one HTML file). Provisional: not yet measured on a real phone.

## Material names (exact)

`jersey`, `trim`, `pants`, `helmet`, `cage`, `gloves`, `skates`, `stick`, `number`

The loader recolours each per team, so jersey, trim and pants must be separate materials (a neutral texture is fine, it gets tinted). `number` is one quad on the back with UVs 0..1; the loader replaces its texture with the player's number.

## Arena modules (loader not built yet)

- `stand-north.glb` (wood seats), `stand-south.glb` (padded), `stand-east.glb`, `stand-west.glb` (terraces), `roof.glb`, `spectator.glb`.
- Meters, origin at centre ice, +X east, −Z north. Keep outside |x| ≤ 31 and |z| ≤ 16.
- The match camera sits south (+Z), about 17 m high and 21–27 m out. South side: at most 2 m high up to z = 18, nothing higher beyond it. Roof at 20 m or higher, or a separate file the match view can hide.
- Static geometry ≤ 60 000 triangles in total; a spectator ≤ 150 triangles, instanced.
