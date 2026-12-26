# Model contract (for James)

Answers to the Issue #1 review. The loader is in `src/render/modelLoader.ts`; the checks are in `src/render/modelContract.ts`.

## Where the files go

`design/assets/models/skater.glb` and `goalie.glb`. They are picked up at the next build. Without them the game shows the grey-box. Contract problems are printed as console warnings.

## Rig and animation

**Embedded skeleton with named clips.** `src/render/motion.ts` picks clips from the simulation state, `src/render/animator.ts` blends them. Rendering only reads the simulation. Missing clips fall back to a related one.

| Layer | Clips | Playback |
|-------|-------|----------|
| skating | `idle`, `faceoff`, `glide`, `push`, `sprint`, `turnLeft/Right`, `crossLeft/Right`, `stop`, `bench` | loops (`stop` holds), blended by speed and curve; strides share one phase |
| stick | `dribble` | upper body while carrying the puck |
| actions | `pass`, `backhand`, `receive`, `wrist`, `shoot`, `call`, `poke`, `check`, `hipCheck` (at speed), `recovery`, `knockdown` (hard hits) | once over the skating; `shoot` is the slap shot, `wrist` a barely charged one |
| wind-up | `shotCharge` | position = charge |
| goalie | `ready`, `shuffleLeft/Right`, `butterfly`, `saveLeft` (glove), `saveRight` (blocker), `cover`, `recovery` | the save side follows the path of the puck |
| goals | `kneeSlide` (scorer), `celebrate`, `dejected` | once and hold |

- Clips are split at the waist by bone name: spine, chest, neck, head, arms, hands, hem, stick and grip are the upper body.
- Bones `gripL` and `gripR` are children of `stick` and mark the hands. After blending, both arms are solved onto them (`upperArm`, `foreArm`, `hand`).
- The puck follows bone `stick` on screen while it is carried; the simulated puck is unchanged.
- Low quality draws a coarser index made at load time.

## Rebuilding the models

Source body: `design/models/skater-cc0-v2` (CC0). Everything else is built by script with Blender's Python module.

```
pip install bpy
python tools/blender/build_players.py            # add --only goalie or --clips push,shoot while working
node tools/blender/pack.mjs tools/blender/build/skater.raw.glb design/assets/models/skater.glb
node tools/blender/pack.mjs tools/blender/build/goalie.raw.glb design/assets/models/goalie.glb
```

Poses are keyframes in `skater_clips.py` and `goalie_clips.py`; `tests/animation.test.ts` checks the result.

## Shape

- Meters, Y-up, **+Z forward**, root on the ice between the skates, about 1.85 m.
- Author a **left shot**: in `idle` the blade tip is at x = +0.28, y = 0, z = +0.75. Right shots are mirrored by the loader.
- No face. Closed helmet and cage.
- Skater and goalie ≤ 25 000 triangles, ≤ 10 meshes each (draw calls), ≤ 65 bones, textures ≤ 1024 px, each GLB ≤ 800 KB (everything is inlined into one HTML file). Provisional: not yet measured on a real phone.

## Material names (exact)

`jersey`, `trim`, `pants`, `helmet`, `cage`, `gloves`, `skates`, `stick`, `number`

The loader recolours each per team, so jersey, trim and pants must be separate materials (a neutral texture is fine, it gets tinted). An extra material such as `steel` keeps its own colour. `number` is a patch on the back with glTF UVs 0..1 (origin top left); the loader replaces its texture with the player's number.

## Arena modules (loader not built yet)

- `stand-north.glb` (wood seats), `stand-south.glb` (padded), `stand-east.glb`, `stand-west.glb` (terraces), `roof.glb`, `spectator.glb`.
- Meters, origin at centre ice, +X east, −Z north. Keep outside |x| ≤ 31 and |z| ≤ 16.
- The match camera sits south (+Z), about 17 m high and 21–27 m out. South side: at most 2 m high up to z = 18, nothing higher beyond it. Roof at 20 m or higher, or a separate file the match view can hide.
- Static geometry ≤ 60 000 triangles in total; a spectator ≤ 150 triangles, instanced.
