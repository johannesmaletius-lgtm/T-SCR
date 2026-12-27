import * as THREE from 'three';
import { visitorsKit, type ClubKit } from '../career/colours';
import { club } from '../career/data';
import type { Kit } from '../career/skins';
import { GOAL } from '../sim/rink';
import { PLAYER_ID } from '../sim/state';
import type { MatchState, Skater, TeamId } from '../sim/types';
import type { Vec } from '../sim/vec';
import { chaseShot, frameShot, penaltyShot, uprightShot } from './camera';
import { puckHeight, type AimAid } from './aim';
import { Arena } from './arena';
import { Confetti, streak } from './celebrate';
import { Crowd } from './crowd';
import { chooseCut, entranceShot, faceoffShot, finalShot, freshGoal, goalAngle, goalShot, hallShot, houseLights, replayShot, standsOf, type Angle, type Cut, type Shot, type Staged } from './director';
import { IceEffects } from './iceEffects';
import { createModelPlayer, setDetail, type Models } from './modelLoader';
import { KITS, createPlayer, kitOf, type PlayerModel } from './playerMesh';
import type { MotionContext } from './motion';
import { Pace } from './pace';
import { Ribbon } from './ribbon';
import { createRink, dressBenches, letter, type Bulge, type Hall } from './rinkMesh';

type Side = { id: string; name: string; kit: ClubKit };

/** What surrounds a match: the visitors' colours and how full the hall is. */
export interface Occasion {
  kit: ClubKit; // of the opponents
  fill: number; // 0..1
  home?: Side; // whose team Christopher plays for; SCR if left out
  away?: Side; // the opponents, when the match is in their hall
}

export interface ViewOptions {
  staged?: { shot: Staged; t: number; angle?: Angle; path?: Vec[] } | null; // set while the match itself stands still
  puckHalo: boolean;
  gate?: Vec | null; // practice: where to skate next
  closeUps: boolean; // ice-level shots for goals and the centre faceoff
  aim?: AimAid | null; // for the skater with the puck
  penalty?: 0 | 1 | null; // shootout: who shoots
  chase?: 1 | -1 | null; // camera on the ice, looking at the goal on this side
  attack?: 1 | -1; // the side we attack; upright phones look that way
  confetti?: boolean; // for the champions
  calm: boolean; // reduced motion: no close-ups, no pulsing lamp
}

const STAGE: Vec = { x: 11, z: 0 }; // clean ice between the painted lines, for the shop

const POWER_STEPS = 48;
const SWING = 0.3; // seconds a shot leaves its arc in the air

const place = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);

export class View {
  private renderer = new THREE.WebGLRenderer({ antialias: true });
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(36, 1, 0.5, 300);
  private players = new Map<string, PlayerModel>();
  private previous = new Map<string, { x: number; z: number; facing: number }>();
  private puckPrevious: Vec = { x: 0, z: 0 };
  private puck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 16), new THREE.MeshBasicMaterial({ color: 0x0a0c10 }));
  private halo = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.34, 32), new THREE.MeshBasicMaterial({ color: 0x174d9c, transparent: true, opacity: 0.55 }));
  private marker = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 40), new THREE.MeshBasicMaterial({ color: 0x3d8bff }));
  private gate = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.6, 40), new THREE.MeshBasicMaterial({ color: 0x174d9c }));
  private receiver = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 40), new THREE.MeshBasicMaterial({ color: 0x071b33, transparent: true, opacity: 0.8 }));
  private power = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.16, POWER_STEPS, 1, -Math.PI / 2, -Math.PI * 2), new THREE.MeshBasicMaterial({ color: 0x071b33, side: THREE.DoubleSide }));
  private corner = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.27, 28), new THREE.MeshBasicMaterial({ color: 0x3d8bff, side: THREE.DoubleSide, depthTest: false, transparent: true }));
  private sun = new THREE.DirectionalLight(0xffffff, 1.5);
  private focus = new THREE.Vector2();
  private pull = 1;
  private effects = new IceEffects();
  private confetti = new Confetti();
  private streak = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3d8bff, transparent: true, opacity: 0.45, depthWrite: false }));
  private path = new Ribbon(48, 0x3d8bff, 0.85); // of the puck in a replay
  private swing = new Ribbon(20, 0x86aee6, 0.7); // of the blade in a shot
  private arc: { id: string; pairs: [THREE.Vector3, THREE.Vector3][] } = { id: '', pairs: [] };
  private netTime = -1; // seconds since the puck hit the net
  private pace = new Pace();
  private full = true; // figures drawn with all their triangles
  private host: TeamId = 0;
  private rink = createRink();
  private arena = new Arena();
  private crowd = new Crowd();
  private sky = new THREE.HemisphereLight(0xdfeaff, 0x2a3a56, 1.35);
  private cut: Cut | Staged = 'broadcast';
  private cutTick = 0;
  private cutAngle = 0;
  private high = true;
  private lastEvent = 0;
  private turn = 0.5; // of the skater in the shop
  private occasion: Occasion | null = null;
  private penalty: 0 | 1 | null = null;
  private chase: 1 | -1 | null = null;
  private along: 1 | -1 | null = null;
  private settled = false;
  private eye = new THREE.Vector3();
  private target = new THREE.Vector3();
  private carry = new THREE.Vector2(); // puck riding on the blade while stickhandling
  skin: Kit | undefined; // what Christopher wears; everybody else keeps the club kit
  models: Models = {}; // delivered GLBs; empty means grey-box

  constructor(private container: HTMLElement) {
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color(0x06101f);
    this.scene.fog = new THREE.Fog(0x06101f, 70, 160);
    this.scene.add(this.sky, this.arena.group, this.crowd.group);
    this.sun.position.set(-14, 30, 12);
    this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera;
    Object.assign(c, { left: -34, right: 34, top: 20, bottom: -20, near: 1, far: 80 });
    this.scene.add(this.sun);
    this.halo.rotation.x = this.marker.rotation.x = this.gate.rotation.x = this.receiver.rotation.x = this.power.rotation.x = -Math.PI / 2;
    this.receiver.visible = this.power.visible = this.corner.visible = false;
    this.scene.add(this.rink, this.puck, this.halo, this.marker, this.gate, this.receiver, this.power, this.corner, this.effects.group, this.confetti.mesh, this.streak, this.path.mesh, this.swing.mesh);
    this.dressHall(null);
    this.resize();
    // Also catches a turned phone whose page is laid out only after the event.
    new ResizeObserver(() => this.resize()).observe(container);
  }

  setQuality(high: boolean) {
    this.high = high;
    this.pace.reset();
    this.detail(high);
    this.renderer.setPixelRatio(this.ratio());
    this.renderer.shadowMap.enabled = high;
    this.sun.castShadow = high;
    this.effects.dense = high;
    this.crowd.setDense(high);
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) mat.needsUpdate = true;
    });
    this.resize();
  }

  private ratio() {
    return this.pace.ratio(this.high ? Math.min(window.devicePixelRatio, 2) : 1);
  }

  /** All triangles only where they can be seen: near the ice, not from the stands. */
  private detail(full: boolean) {
    this.full = full;
    setDetail(this.models, full);
  }

  /** Name, colours and supporters of the hall; without a match it is ours. */
  private dressHall(occasion: Occasion | null) {
    const own: Side = occasion?.home ?? club('SCR');
    const hall: Hall = { ...(occasion?.away ?? own), town: occasion?.away?.name ?? (own.id === 'SCR' ? 'Garmisch' : own.name) };
    this.host = occasion?.away ? 1 : 0;
    this.crowd.dress(this.host ? own.kit : occasion?.kit ?? own.kit, hall.kit);
    this.crowd.setFill(occasion?.fill ?? 0.8);
    this.arena.dress(hall);
    letter(this.rink, hall);
  }

  /** Whose hall the match is in: 1 for the opponents. */
  get hostTeam() {
    return this.host;
  }

  /** What the camera looks at along the rink, for the sound. */
  get lookAt() {
    return this.focus.x;
  }

  /** Higher than wide: the match is then shown along the rink. */
  get upright() {
    return this.camera.aspect < 1;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setMatch(state: MatchState, occasion?: Occasion) {
    if (occasion) {
      this.occasion = occasion;
      this.dressHall(occasion);
    }
    const own = this.occasion?.home?.kit ?? club('SCR').kit;
    const theirs = this.occasion ? visitorsKit(own, this.occasion.kit) : null;
    const kits = [this.occasion?.home ? kitOf(own) : KITS[0], theirs ? kitOf(theirs) : KITS[1]];
    dressBenches(this.rink, [own.jersey, theirs?.jersey ?? KITS[1].jersey]);
    for (const model of this.players.values()) {
      this.scene.remove(model.group);
      model.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        // GLB geometry is shared between clones; number textures are cached.
        if (!model.group.userData.shared) mesh.geometry?.dispose();
        for (const m of [mesh.material ?? []].flat()) m.dispose();
      });
    }
    this.players.clear();
    this.effects.reset();
    this.cut = 'broadcast';
    this.cutTick = 0;
    this.detail(this.high);
    this.arc = { id: '', pairs: [] };
    this.netTime = -1;
    for (const s of state.skaters) {
      const gltf = s.role === 'G' ? this.models.goalie : this.models.skater;
      const kit = (s.id === PLAYER_ID && s.team === 0 && s.role !== 'G' && this.skin) || kits[s.team];
      const model = gltf ? createModelPlayer(gltf, kit, s) : createPlayer(kit, s);
      this.players.set(s.id, model);
      this.scene.add(model.group);
    }
    this.lastEvent = state.events.length;
    this.carry.set(0, 0);
    this.snapshot(state);
  }

  private context(state: MatchState, s: Skater): MotionContext {
    const last = state.phase === 'goal' ? freshGoal(state) : undefined;
    const lead = state.score[0] - state.score[1];
    const winner = last ? last.team : state.phase === 'final' && lead ? (lead > 0 ? 0 : 1) : null;
    return {
      phase: state.phase,
      spot: state.spot,
      puck: state.puck.pos,
      puckVel: state.puck.vel,
      carrying: state.puck.owner === s.id,
      mood: winner === null ? null : winner !== s.team ? 'dejected' : last?.actor === s.id && s.role !== 'G' ? 'kneeSlide' : 'celebrate',
    };
  }

  /** Call before every simulation tick so rendering can interpolate. */
  snapshot(state: MatchState) {
    for (const s of state.skaters) this.previous.set(s.id, { x: s.pos.x, z: s.pos.z, facing: s.facing });
    this.puckPrevious = { ...state.puck.pos };
  }

  render(state: MatchState, alpha: number, dt: number, options: ViewOptions) {
    const mix = (a: number, b: number) => (Math.abs(b - a) > 2 ? b : a + (b - a) * alpha);
    const playerMode = state.config.mode === 'player';

    for (const s of state.skaters) {
      const model = this.players.get(s.id)!;
      model.group.visible = s.onIce;
      if (!s.onIce) continue;
      const p = this.previous.get(s.id)!;
      const turn = Math.atan2(Math.sin(s.facing - p.facing), Math.cos(s.facing - p.facing));
      model.group.position.set(mix(p.x, s.pos.x), 0, mix(p.z, s.pos.z));
      model.group.rotation.y = Math.PI / 2 - (p.facing + turn * alpha);
      model.pose(s, dt, this.context(state, s));
    }
    for (; this.lastEvent < state.events.length; this.lastEvent++) {
      const e = state.events[this.lastEvent];
      if (e.type === 'takeaway' && e.actor) this.players.get(e.actor)?.animator?.react('poke');
    }
    this.followBlade(state, dt);

    const staged = options.staged ?? null;
    const replay = staged?.shot === 'replay';
    if (!staged || replay || staged.shot === 'final') {
      this.effects.update(state, { calm: options.calm, alpha, feet: this.feet, scale: this.pixels(), lamp: replay && this.inNet(state.puck.pos) });
    }
    this.crowd.update(dt, standsOf(state, this.host, staged?.shot), options.calm);
    this.wobble(state, dt);
    this.followSwing(state, dt);
    this.path.set(staged?.path && !options.calm ? this.pathOf(staged.path) : []);
    // Resurfaced before every period, scratched at its end.
    (this.rink.userData.worn as { value: number }).value = 1.6 + 3 * Math.min(1, Math.max(0, 1 - state.clock / state.config.periodSeconds));

    const px = mix(this.puckPrevious.x, state.puck.pos.x) + this.carry.x;
    const pz = mix(this.puckPrevious.z, state.puck.pos.z) + this.carry.y;
    const height = puckHeight(state);
    this.puck.visible = height < 1.14; // in the referee's hand until it falls
    this.puck.position.set(px, 0.045 + height, pz);
    this.halo.position.set(px, 0.012, pz);
    this.halo.visible = options.puckHalo || replay;
    const line = state.phase === 'play' ? streak({ x: px, z: pz }, state.puck.vel, state.puck.shooter) : null;
    this.streak.visible = !!line;
    if (line) {
      this.streak.position.set(line.x, 0.015, line.z);
      this.streak.rotation.y = line.turn;
      this.streak.scale.x = line.length;
    }
    this.confetti.update(!!options.confetti && !options.calm, dt);
    this.gate.visible = !!options.gate;
    if (options.gate) this.gate.position.set(options.gate.x, 0.012, options.gate.z);

    const me = this.players.get(state.controlledId);
    const meOnIce = !!me?.group.visible;
    // The grey-box figures do not hold up at ice level, so close-ups wait for the rigged skater.
    const cut = staged ? staged.shot : options.closeUps && !options.calm && this.models.skater ? chooseCut(state) : 'broadcast';
    const penalty = cut === 'broadcast' ? options.penalty ?? null : null;
    const chase = cut === 'broadcast' && penalty === null && meOnIce ? options.chase ?? null : null;
    const along = cut === 'broadcast' && penalty === null && chase === null && this.upright ? options.attack ?? null : null;
    const near = this.high && (cut !== 'broadcast' || penalty !== null || chase !== null);
    if (near !== this.full) this.detail(near);
    if (penalty !== this.penalty || chase !== this.chase || along !== this.along || this.cut !== 'broadcast') this.settled = false;
    this.penalty = penalty;
    this.chase = chase;
    this.along = along;
    this.halo.scale.setScalar(along === null ? 1 : 1.35);
    const light = staged?.shot === 'entrance' && !options.calm ? houseLights(staged.t) : 1;
    this.sky.intensity = 1.35 * light;
    this.sun.intensity = 1.5 * light;
    this.arena.setLook(light, cut !== 'broadcast' || penalty !== null || chase !== null);
    this.marker.visible = meOnIce && cut === 'broadcast';
    if (cut !== 'broadcast' && !replay) this.halo.visible = false;
    if (meOnIce) this.marker.position.set(me!.group.position.x, 0.011, me!.group.position.z);

    this.showAim(cut === 'broadcast' ? options.aim ?? null : null, me);

    const skater = meOnIce ? { x: me!.group.position.x, z: me!.group.position.z } : null;
    const shot = frameShot({ x: px, z: pz }, skater, playerMode ? 0.35 : 0);
    // Coming back from a close-up the view is already in place instead of flying there.
    const k = this.cut !== 'broadcast' ? 1 : 1 - Math.exp(-dt * 3.5);
    this.focus.x += (shot.focus.x - this.focus.x) * k;
    this.focus.y += (shot.focus.z - this.focus.y) * k;
    this.pull += (shot.zoom - this.pull) * k;

    if (staged) this.stage(state, staged, { x: px, z: pz });
    else if (cut === 'goal' || cut === 'faceoff') this.closeUp(state, cut, alpha);
    else if (penalty !== null && skater) this.follow(penaltyShot(penalty, skater, { x: px, z: pz }), dt);
    else if (chase !== null && skater) this.follow(chaseShot(skater, { x: px, z: pz }, chase), dt);
    else if (along !== null) this.follow(uprightShot({ x: px, z: pz }, skater, along, this.camera.aspect), dt, true);
    else {
      const zoom = this.pull * Math.max(1, Math.pow(1.6 / this.camera.aspect, 0.75));
      this.setFov(36);
      this.camera.position.set(this.focus.x, 15.5 * zoom, this.focus.y + 21.5 * zoom);
      this.camera.lookAt(this.focus.x, 0, this.focus.y - 1);
    }
    this.cut = cut;
    this.renderer.render(this.scene, this.camera);
    if (this.pace.frame(dt)) {
      this.renderer.setPixelRatio(this.ratio());
      this.resize();
    }
  }

  private feet = (id: string): [THREE.Vector3, THREE.Vector3] | null => {
    const pair = this.high ? this.players.get(id)?.feet : undefined;
    return pair ? [place(pair[0]), place(pair[1])] : null;
  };

  /** Pixels one meter takes at a distance of one meter. */
  private pixels() {
    return (this.container.clientHeight * this.renderer.getPixelRatio()) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  private inNet({ x, z }: Vec) {
    return Math.abs(x) > GOAL.line + 0.05 && Math.abs(x) < GOAL.line + GOAL.depth + 0.3 && Math.abs(z) < GOAL.halfMouth;
  }

  /** The net gives way where the puck hits it and swings back. */
  private wobble(state: MatchState, dt: number) {
    const inside = this.inNet(state.puck.pos);
    const nets = this.rink.userData.nets as Bulge[];
    if (!inside) this.netTime = -1;
    else if (this.netTime < 0) {
      this.netTime = 0;
      const net = nets[state.puck.pos.x > 0 ? 0 : 1];
      net.hit.value.set(Math.sign(state.puck.pos.x) * (GOAL.line + GOAL.depth), 0.4, state.puck.pos.z);
    } else this.netTime += dt;
    const t = this.netTime;
    const push = t < 0 ? 0 : 0.34 * Math.min(1, t / 0.05) * Math.exp(-t * 3.2) * Math.cos(t * 11);
    nets.forEach((net, i) => (net.push.value = inside && i === (state.puck.pos.x > 0 ? 0 : 1) ? push : 0));
  }

  /** The blade draws a short arc through the air when somebody shoots. */
  private followSwing(state: MatchState, dt: number) {
    const shooter = state.skaters.find((s) => s.onIce && s.anim === 'shoot' && s.animTime < SWING);
    const stick = shooter && this.players.get(shooter.id)?.stick;
    if (shooter && stick) {
      if (this.arc.id !== shooter.id || shooter.animTime < 0.02) this.arc = { id: shooter.id, pairs: [] };
      const blade = place(stick[0]);
      this.arc.pairs.push([blade, blade.clone().lerp(place(stick[1]), 0.3)]);
    } else if (this.arc.pairs.length && dt > 0) this.arc.pairs.shift(); // fades from its tail
    this.swing.set(this.arc.pairs);
  }

  private pathOf(points: Vec[]): [THREE.Vector3, THREE.Vector3][] {
    return points.map((p, i) => {
      const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const [x, z] = [(-(b.z - a.z) / l) * 0.06, ((b.x - a.x) / l) * 0.06];
      return [new THREE.Vector3(p.x - x, 0.016, p.z - z), new THREE.Vector3(p.x + x, 0.016, p.z + z)];
    });
  }

  /** The shop: one skater on the empty ice, turning slowly beside (or, held upright, above) the text. */
  renderShowcase(state: MatchState, dt: number, calm: boolean) {
    const s = state.skaters[0];
    const model = this.players.get(s.id)!;
    const { group } = model;
    if (!calm) this.turn += dt * 0.5;
    model.pose(s, dt, this.context(state, s));
    group.visible = true;
    group.position.set(STAGE.x, 0, STAGE.z);
    group.rotation.y = this.turn;
    this.confetti.mesh.visible = this.streak.visible = this.path.mesh.visible = this.swing.mesh.visible = false;
    if (this.high && !this.full) this.detail(true);
    this.puck.visible = this.halo.visible = this.marker.visible = this.gate.visible = this.receiver.visible = this.power.visible = this.corner.visible = false;
    this.sky.intensity = 1.35;
    this.sun.intensity = 1.5;
    this.arena.setLook(1, true);
    this.crowd.update(dt, { cheer: [0.1, 0.1], hands: [0, 0], scarves: 0, wave: false }, calm);
    const upright = this.camera.aspect < 1;
    const away = upright ? 7.4 : 5.6;
    this.setFov(30);
    this.camera.position.set(STAGE.x, 1.35, STAGE.z + away);
    // The skater stands off centre, where the text leaves room.
    const half = Math.tan((15 * Math.PI) / 180) * away;
    this.camera.lookAt(STAGE.x - (upright ? 0 : half * this.camera.aspect * 0.42), upright ? 0.95 - half * 0.42 : 0.95, STAGE.z);
    this.renderer.render(this.scene, this.camera);
    this.puck.visible = true;
  }

  private showAim(aim: AimAid | null, me: PlayerModel | undefined) {
    const mate = aim?.passTo ? this.players.get(aim.passTo)?.group : undefined;
    this.receiver.visible = !!mate?.visible;
    if (mate) this.receiver.position.set(mate.position.x, 0.013, mate.position.z);
    this.power.visible = !!aim?.corner && !!me;
    if (me) this.power.position.set(me.group.position.x, 0.014, me.group.position.z);
    this.power.geometry.setDrawRange(0, Math.ceil((aim?.charge ?? 0) * POWER_STEPS) * 6);
    this.corner.visible = !!aim?.corner;
    if (aim?.corner) {
      this.corner.position.set(aim.corner.x, 0.5, aim.corner.z);
      this.corner.quaternion.copy(this.camera.quaternion);
    }
  }

  /** A camera that moves along without shaking; it starts in place. */
  private follow({ eye, target, fov }: Shot, dt: number, calm = false) {
    const k = this.settled ? 1 - Math.exp(-dt * (calm ? 3.5 : 6)) : 1;
    this.settled = true;
    this.eye.lerp(new THREE.Vector3(eye.x, eye.y, eye.z), k);
    this.target.lerp(new THREE.Vector3(target.x, target.y, target.z), k);
    this.setFov(this.upright && !calm ? fov * 1.35 : fov);
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.target);
  }

  private setFov(fov: number) {
    if (this.camera.fov === fov) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  private aim({ eye, target, fov }: Shot) {
    this.setFov(this.camera.aspect < 1 ? fov * 1.35 : fov);
    this.camera.position.set(eye.x, eye.y, eye.z);
    this.camera.lookAt(target.x, target.y, target.z);
    // Whoever stands right in front of the lens would only be seen from the inside.
    for (const { group } of this.players.values()) {
      if (Math.hypot(group.position.x - eye.x, group.position.z - eye.z) < 1.9 && eye.y < 3) group.visible = false;
    }
  }

  private stage(state: MatchState, { shot, t, angle }: NonNullable<ViewOptions['staged']>, puck: Vec) {
    if (shot === 'entrance') return this.aim(entranceShot(t));
    if (shot === 'hall') return this.aim(hallShot(t));
    if (shot === 'replay') return this.aim(replayShot(this.replayEnd, puck, t, angle, this.replayInto, this.upright));
    const winners = state.score[0] >= state.score[1] ? 0 : 1;
    const me = this.skaterPosition(state.controlledId);
    const someone = state.skaters.find((s) => s.team === winners && s.onIce && s.role !== 'G');
    this.aim(finalShot(winners === 0 && me ? me : someone?.pos ?? { x: 0, z: 0 }, t));
  }

  private replayEnd: 1 | -1 = 1;
  private replayInto = 0;
  /** Which goal the coming replay looks at, and where between the posts the puck went in. */
  setReplay(at: Vec) {
    this.replayEnd = at.x > 0 ? 1 : -1;
    this.replayInto = at.z;
  }

  setScore(home: string, score: [number, number], away: string, clock: string) {
    this.arena.setScore(home, score, away, clock);
  }

  private closeUp(state: MatchState, cut: 'goal' | 'faceoff', alpha: number) {
    const scorer = [...state.events].reverse().find((e) => e.type === 'goal')?.actor;
    const at = (cut === 'goal' && scorer && this.skaterPosition(scorer)) || (cut === 'goal' ? state.puck.pos : state.spot);
    if (cut !== this.cut) {
      this.cutTick = state.tick;
      const others = state.skaters.filter((s) => s.onIce && s.id !== scorer).map((s) => s.pos);
      this.cutAngle = goalAngle(at, state.puck.pos.x > 0 ? 1 : -1, others);
    }
    const t = (state.tick - this.cutTick + alpha) / 60;
    this.aim(cut === 'goal' ? goalShot(at, this.cutAngle, t) : faceoffShot(at, t));
  }

  /** True while an ice-level shot is on screen. */
  get inCloseUp() {
    return this.cut !== 'broadcast' || this.penalty !== null;
  }

  /** The simulation carries the puck at a fixed point; on screen it moves with the blade. */
  private followBlade(state: MatchState, dt: number) {
    const model = state.puck.owner ? this.players.get(state.puck.owner) : undefined;
    let x = 0;
    let z = 0;
    if (model?.animator && model.group.visible && state.phase === 'play') {
      const { blade, bladeDown } = model.animator;
      const a = model.group.rotation.y;
      const limit = bladeDown * Math.min(1, 0.3 / Math.max(1e-6, Math.hypot(blade.x, blade.z)));
      x = (blade.x * Math.cos(a) + blade.z * Math.sin(a)) * limit;
      z = (-blade.x * Math.sin(a) + blade.z * Math.cos(a)) * limit;
    }
    // Released pucks go back to the simulated line quickly, without a jump.
    const k = 1 - Math.exp(-dt * (model ? 26 : 12));
    this.carry.x += (x - this.carry.x) * k;
    this.carry.y += (z - this.carry.y) * k;
  }

  /** Screen position in CSS pixels of a point above the ice. */
  project(p: Vec, height: number) {
    const v = new THREE.Vector3(p.x, height, p.z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.container.clientWidth, y: (0.5 - v.y * 0.5) * this.container.clientHeight, behind: v.z > 1 };
  }

  skaterPosition(id: string): Vec | null {
    const model = this.players.get(id);
    return model?.group.visible ? { x: model.group.position.x, z: model.group.position.z } : null;
  }
}

