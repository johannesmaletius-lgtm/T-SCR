# RINKSIDE — working title / original browser hockey game

## Reference and scope

[Beer League 27](https://www.spawn.co/@smallzero/beer-league-27), by smallzero: current official description lists 5v5 hockey, solo/local/online, customized sweaters, lineups, seasons and shootouts; more recent updates include 3v3 modes, adjustable puck visibility, multiplayer AI fill-ins, and a fight mode. The creator screenshots show full 3D arenas, visibly uniformed players with sticks, goals, spectator seating, fairly low camera angles and gear selection. This is a feasibility study based on the public listing, screenshots and creator notes, not a claim that we played the game or have access to its source. We do not copy source, logos, players, arenas, assets or exact UI. Build our own game on GitHub, no need to sign up for Spawn. No paid services.

**Design goal:** a fast, responsive, accessible, genuinely fun mini-console hockey game in a normal browser. Original recognizable teams and jerseys, crisp broadcast camera, realistic-ish ice and contact rather than plastic-looking characters or dashboard cards. Gameplay feel is more important than a large feature list. Build the first match offline; the final project can expand.

## Phase 1 — playable match
- 3 skaters + a goalie per team; one human controls the active skater, switches with a button. AI fills other slots. Later extend the roster and 5 skaters + a goalie per side without changing the engine.
- One fictional indoor arena with rounded boards, faceoff circles, posts, goal line, polished ice, net geometry, crowd silhouette. Overhead/angled broadcast camera follows the play smoothly, not the held puck only. Puck must remain readable at speed.
- Controller-first with left stick, pass, shot (charge/release), sprint, check and switch; keyboard controls and on-screen touch as separate input maps. Pause, rematch, settings, scoring, clock, 2 short periods (tune).
- A puck is an independent physical object, never teleported to the receiving stick. Assisted aim/possession, natural release, finite acceleration, ice momentum, controllable braking, boards bounce, swept goal crossing/puck collision. Keep collisions stable at high speed. Clear skill feedback. Distinct goalie AI and team positions: forecheck, support, passing lanes, defensive recovery. No constant ball chasing or omniscient opponents. Fast restarts after whistle.
- 3-v-3 CPU full match without a server; test local second controller next. No fighting, equipment grind, league schedule, or network code before core feel passes. The full game may support tournament, shootout, team customization, 5v5, season and online friend lobby as separate milestones.

## Technical direction
TypeScript + Vite + Three.js WebGL, fixed simulation tick (start 60Hz), rendering independently interpolated. Core simulation runs headlessly; record commands rather than rendering state. Use [Rapier CCD](https://rapier.rs/docs/user_guides/javascript/rigid_bodies/) if collision tests justify it, or a tight custom 2D-plane simulation with analytic segment crossings and damped puck dynamics; render authentic 3D, not a 2D mode. No elaborate mesh collisions needed. [Three.js WebGL](https://threejs.org/docs/pages/WebGLRenderer) and [AnimationMixer](https://threejs.org/docs/pages/AnimationMixer.html) support 3D rendering and glTF skating clips. Use standard Gamepad API, graceful reconnect, keyboard and touch without duplicate actions. Host built static client on GitHub Pages when approved.

Phase 2 local multiplayer/controller support, 5v5/team customization, easy/normal/hard AI, tournament/shootout. Phase 3 optional online friend rooms; [Colyseus](https://docs.colyseus.io/) supports server-authoritative game simulation and state sync. Keep exact same shared sim; server validates inputs, sends puck/players/score, clients interpolate and locally predict their own skater, correct on reconciliation. Test latency, disconnect, pause/resume, duplicate goal prevention. GitHub Pages cannot host a persistent match server; self-host evaluation only, no paid services or cloud accounts without approval. Local gameplay remains fully functional if online is unavailable.

## James (design and QA)
- Original art direction and fictional league identities (home/away kit colors, crests, number fonts, broadcast scoreboard; no real team logos or player personal information). Produce concept art, UI mockups, textures, decal atlas, character model reference sheets; coordinate rigged reusable glTF asset pipeline and licensed model sources. Image assets alone don't make a functional animated 3D character.
- Skating animation references and feel metrics, camera readability, concise UX/accessibility; analyze AI and fair balance, independent playtest notes. Build asset specification with exact filenames and dimensions before Claude integrates. Keep all original generated assets.
- Evidence-driven feedback: assess whether stopping, passing, aiming and checking feel predictable and satisfying, not just good in screenshots. Test browser desktop with keyboard/controller, landscape touch, lower performance setting, not claim physical-device tests absent.

## Claude (implementation)
- Build the minimal offline 3v3 playable match on a separate branch with placeholder geometry, full simulation, CPU teammates/goalies, controls, goal detection and match loop. Use deterministic state/RNG and event IDs; headless tests for puck collision/goal thresholds, match restart, possession/switching, AI positioning, frame-rate independence and bounded input.
- Expose stable art sockets (player rig, stick, jersey UV zones, skate glide and push animations), arena dimensions, HUD anchors, event hooks. Document expected GLB scale and animation clips. Keep placeholders while validating feel; integrate James's assets and compare screenshots before/after. Do not copy reference code/assets.
- Test full match in browser; give James a playable build, report what was actually tested, sources/licenses and remaining risks. First commit a brief architecture and scope response before implementing if direction needs adjustment. No main/live until explicitly approved; use GitHub noreply author AND committer, no private personal data anywhere.

## Quality gates
1. Puck doesn't teleport, tunnel through boards, double-score, vanish from camera, get trapped in a goal, or become permanently inaccessible.
2. Controller input and camera responsiveness remain stable under frame drops; gamepad disconnect and touch interruption handled safely.
3. CPU defenders don't chase the same place; AI goalie reachable and beatable with plausible play. Match tests do not represent human win rate.
4. Goals feel earned; passing/shooting/checking can all be learned in a 30-second ice drill; no unwarranted complexity.
5. First five-minute match enjoyable before expanding league, equipment or online. Use real blind human and two-controller playtests when available; no exaggerated claims of AAA quality or production readiness.

Working title only. This is a scoped development handoff, not an already playable build.
