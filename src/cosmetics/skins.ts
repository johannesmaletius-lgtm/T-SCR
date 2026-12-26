import catalog from './catalog.json';
import { PLAYER_ID } from '../sim/state';
import type { Skater } from '../sim/types';

export type Skin = (typeof catalog)[number];
export const SKINS: readonly Skin[] = Object.freeze(catalog);
export const DEFAULT_SKIN = 'classic';
export const skinId = (value: unknown): string =>
  typeof value === 'string' && SKINS.some((s) => s.id === value) ? value : DEFAULT_SKIN;
export const skinById = (id: string): Skin | undefined => SKINS.find((s) => s.id === id);
export const skinName = (id: string): string => skinById(id)?.name ?? 'SCR Original';
/** No attributes, numbers, team membership or simulation inputs change. The skin is Christopher's own. */
export const skinForPlayer = (id: string, player: Pick<Skater, 'id' | 'team' | 'role'>): Skin | undefined =>
  player.id === PLAYER_ID && player.team === 0 && player.role !== 'G' ? skinById(id) : undefined;

const textures = import.meta.glob('../../design/assets/skins/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const skinImage = (id: string, part: 'jersey' | 'helmet' | 'preview'): string | undefined =>
  textures[`../../design/assets/skins/${id}-${part}.webp`];
