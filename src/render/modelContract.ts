import type { Anim } from '../sim/types';

/** What a delivered GLB has to provide. Mirrored in docs/MODEL-CONTRACT.md. */
export const MATERIAL_SLOTS = ['jersey', 'trim', 'pants', 'helmet', 'cage', 'gloves', 'skates', 'stick', 'number'] as const;
export const SKATER_CLIPS: Anim[] = ['idle', 'glide', 'push', 'turnLeft', 'turnRight', 'stop', 'pass', 'shotCharge', 'shoot', 'check', 'recovery', 'bench'];
export const GOALIE_CLIPS: Anim[] = ['ready', 'butterfly', 'saveLeft', 'saveRight', 'recovery'];
/** Nice to have: used when present, otherwise the related clip in FALLBACKS plays. */
export const EXTRA_CLIPS = {
  skater: ['faceoff', 'sprint', 'crossLeft', 'crossRight', 'dribble', 'receive', 'wrist', 'call', 'poke', 'backhand', 'hipCheck', 'knockdown', 'celebrate', 'kneeSlide', 'dejected'],
  goalie: ['shuffleLeft', 'shuffleRight', 'cover', 'celebrate', 'dejected'],
};
// Provisional: not yet measured on a real phone. Eight figures are on the ice at once.
export const TRIANGLE_BUDGET = { skater: 25_000, goalie: 25_000 };
export const MAX_MESHES = 10; // each one is a draw call per figure

export interface ModelInfo {
  height: number; // meters
  triangles: number;
  meshes: number;
  materials: string[];
  clips: string[];
}

export function checkModel(kind: 'skater' | 'goalie', info: ModelInfo): string[] {
  const problems: string[] = [];
  if (info.height < 1.5 || info.height > 2.2) problems.push(`height ${info.height.toFixed(2)} m, expected about 1.85 m`);
  if (info.triangles > TRIANGLE_BUDGET[kind]) problems.push(`${info.triangles} triangles, budget ${TRIANGLE_BUDGET[kind]}`);
  if (info.meshes > MAX_MESHES) problems.push(`${info.meshes} meshes, at most ${MAX_MESHES}`);
  const slots = MATERIAL_SLOTS.filter((name) => !info.materials.includes(name));
  if (slots.length) problems.push(`missing materials: ${slots.join(', ')}`);
  const clips = (kind === 'goalie' ? GOALIE_CLIPS : SKATER_CLIPS).filter((name) => !info.clips.includes(name));
  if (clips.length) problems.push(`missing clips: ${clips.join(', ')}`);
  return problems;
}

const FALLBACKS: Record<string, string[]> = {
  turnLeft: ['glide'],
  turnRight: ['glide'],
  stop: ['glide'],
  push: ['glide'],
  saveLeft: ['butterfly'],
  saveRight: ['butterfly'],
  idle: ['ready'],
  faceoff: ['idle'],
  sprint: ['push', 'glide'],
  crossLeft: ['turnLeft', 'push', 'glide'],
  crossRight: ['turnRight', 'push', 'glide'],
  receive: ['glide'],
  wrist: ['shoot'],
  poke: ['pass'],
  backhand: ['pass'],
  hipCheck: ['check'],
  knockdown: ['recovery'],
  kneeSlide: ['celebrate'],
  shuffleLeft: ['ready'],
  shuffleRight: ['ready'],
  cover: ['butterfly'],
};

/** The clip to play for a simulation state, even if the model is still incomplete. */
export function pickClip(anim: string, clips: string[]): string | null {
  return [anim, ...(FALLBACKS[anim] ?? []), 'idle', 'ready'].find((name) => clips.includes(name)) ?? null;
}
