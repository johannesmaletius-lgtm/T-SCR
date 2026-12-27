import type { Rng } from './rng';
import type { Vec } from './vec';

export type TeamId = 0 | 1; // 0 = home (SCR), 1 = away
export type Position = 'C' | 'W' | 'D';
export type Role = Position | 'G';
export type Handedness = 'L' | 'R';
export type Mode = 'player' | 'team';
export type Phase = 'faceoff' | 'drop' | 'play' | 'goal' | 'intermission' | 'final';
/** Animation state names are the contract for the future rigged models. */
export type Anim =
  | 'idle' | 'glide' | 'push' | 'turnLeft' | 'turnRight' | 'stop' | 'pass' | 'shotCharge'
  | 'shoot' | 'check' | 'recovery' | 'bench' | 'ready' | 'butterfly' | 'saveLeft' | 'saveRight';

/** 0..100, 60 is an average league player. For a goalie, defence is goalkeeping. */
export interface Skills {
  skating: number;
  shooting: number;
  passing: number;
  defence: number;
}

export interface Member {
  id: string;
  name: string;
  number: number;
  handedness: Handedness;
  skills: Skills;
}

/** Each line is [C, W, D]. */
export interface Squad {
  lines: [Member[], Member[]];
  goalie: Member;
}

export type Tactic = 'defensive' | 'balanced' | 'offensive';

/** How a CPU side likes to play; 1 is neutral. */
export interface Style {
  check: number;
  shoot: number;
  pass: number;
}

export interface Skater {
  id: string;
  team: TeamId;
  role: Role;
  line: 0 | 1 | null; // null for goalies
  name: string;
  number: number;
  handedness: Handedness;
  skills: Skills;
  pos: Vec;
  vel: Vec;
  facing: number; // radians, 0 = +x
  onIce: boolean;
  leaving: number; // seconds since called to the bench, -1 when not called
  energy: number; // 0..1
  stun: number;
  checkCooldown: number;
  pickupLock: number;
  charge: number; // shot wind-up 0..1, -1 when idle
  calling: number; // seconds left of a call for the puck
  deke: number; // seconds left of a deke: nobody gets the puck or a hit in
  armed: boolean; // shot held before the puck arrives: a one-timer
  oneTimer: boolean; // got the pass while armed, shoots with the next tick
  anim: Anim;
  animTime: number;
  ai: { wait: number; move: Vec; sprint: boolean; wantCharge: number; held: number; guess: number; seal: number; slap: boolean };
}

export interface Puck {
  pos: Vec;
  vel: Vec;
  owner: string | null;
  lastTouch: string | null;
  intended: string | null; // receiver of a pass in flight
  passFrom: string | null;
  shooter: string | null; // set while a shot is live
  oneTimer?: boolean; // that shot was taken straight from a pass
}

export type EventType =
  | 'faceoff' | 'pass' | 'passComplete' | 'interception' | 'takeaway' | 'shot' | 'save' | 'goal'
  | 'check' | 'evade' | 'call' | 'shiftStart' | 'shiftEnd' | 'whistle' | 'periodEnd' | 'matchEnd' | 'penalty' | 'penaltyEnd' | 'goalieOut';

export type FoulReason = 'interference' | 'behind';

export interface MatchEvent {
  id: number;
  time: number; // seconds of played time
  period: number;
  type: EventType;
  team: TeamId;
  pos: Vec;
  actor?: string;
  target?: string;
  assists?: string[];
  onIce?: string[];
  onCarrier?: boolean;
  reason?: FoulReason;
  seconds?: number;
  oneTimer?: boolean;
}

export interface Command {
  move: Vec;
  sprint: boolean;
  pass: boolean; // edge; calls for the puck when you do not have it
  shoot: boolean; // held to wind up, released to shoot
  check: boolean; // edge
  change: boolean; // edge
  switch: boolean; // edge, team mode only
  passTo?: string; // CPU: chosen receiver
  aimZ?: number; // CPU: chosen spot in the goal
}

export const idleCommand = (): Command => ({
  move: { x: 0, z: 0 },
  sprint: false,
  pass: false,
  shoot: false,
  check: false,
  change: false,
  switch: false,
});

export interface PlayerChoice {
  position: Position;
  number: number;
  handedness: Handedness;
}

export interface TeamState {
  line: 0 | 1; // line called to play
  shiftTime: number;
  box: { id: string; role: Role; left: number } | null; // player sent off, place left empty
}

export interface MatchState {
  config: {
    seed: number;
    mode: Mode;
    periodSeconds: number;
    periods: number;
    tactics?: [Tactic, Tactic];
    styles?: [Style, Style];
    autoplay?: boolean; // CPU controls everyone
    decisive?: boolean; // overtime until someone scores
    shifts?: [number, number]; // seconds per shift for our first and second line
    intermission?: number; // seconds
    reaction?: number; // added to the CPU's reaction at the faceoff, seconds
    pay?: number; // factor for what the match pays
  };
  rng: Rng;
  tick: number;
  time: number;
  period: number;
  clock: number;
  phase: Phase;
  timer: number;
  spot: Vec;
  score: [number, number];
  skaters: Skater[];
  puck: Puck;
  events: MatchEvent[];
  controlledId: string;
  keeper?: string | null; // shootout: the goalie the player controls
  chain: string[]; // one team's possession order, newest last (assists)
  teams: [TeamState, TeamState];
  deadTime: number;
  draw: { held: boolean; early: boolean }; // the player's stick at the faceoff
  foul: { actor: string; target: string; reason: FoulReason; z: number } | null; // of the current tick
}
