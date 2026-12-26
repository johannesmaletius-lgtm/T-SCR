import type { Anim } from '../sim/types';

/** What a delivered GLB has to provide. Mirrored in docs/MODEL-CONTRACT.md. */
export const MATERIAL_SLOTS = ['jersey', 'trim', 'pants', 'helmet', 'cage', 'gloves', 'skates', 'stick', 'number'] as const;
export const SKATER_CLIPS: Anim[] = ['idle', 'glide', 'push', 'turnLeft', 'turnRight', 'stop', 'pass', 'shotCharge', 'shoot', 'check', 'recovery', 'bench'];
export const GOALIE_CLIPS: Anim[] = ['ready', 'butterfly', 'saveLeft', 'saveRight', 'recovery'];
export const TRIANGLE_BUDGET = { skater: 5000, goalie: 8000 };

export interface ModelInfo {
  height: number; // meters
  triangles: number;
  materials: string[];
  clips: string[];
}

export function checkModel(kind: 'skater' | 'goalie', info: ModelInfo): string[] {
  const problems: string[] = [];
  if (info.height < 1.5 || info.height > 2.2) problems.push(`height ${info.height.toFixed(2)} m, expected about 1.85 m`);
  if (info.triangles > TRIANGLE_BUDGET[kind]) problems.push(`${info.triangles} triangles, budget ${TRIANGLE_BUDGET[kind]}`);
  const slots = MATERIAL_SLOTS.filter((name) => !info.materials.includes(name));
  if (slots.length) problems.push(`missing materials: ${slots.join(', ')}`);
  const clips = (kind === 'goalie' ? GOALIE_CLIPS : SKATER_CLIPS).filter((name) => !info.clips.includes(name));
  if (clips.length) problems.push(`missing clips: ${clips.join(', ')}`);
  return problems;
}

const FALLBACKS: Partial<Record<Anim, Anim[]>> = {
  turnLeft: ['glide'],
  turnRight: ['glide'],
  stop: ['glide'],
  push: ['glide'],
  saveLeft: ['butterfly'],
  saveRight: ['butterfly'],
  idle: ['ready'],
};

/** The clip to play for a simulation state, even if the model is still incomplete. */
export function pickClip(anim: Anim, clips: string[]): string | null {
  return [anim, ...(FALLBACKS[anim] ?? []), 'idle', 'ready'].find((name) => clips.includes(name)) ?? null;
}
