import type { MatchEvent } from '../sim/types';

export type Cue = 'stick' | 'shot' | 'save' | 'hit' | 'whistle' | 'goal' | 'against' | 'horn';

export function cueFor(e: MatchEvent): Cue | null {
  switch (e.type) {
    case 'pass':
    case 'takeaway':
    case 'faceoff':
      return 'stick';
    case 'shot':
      return 'shot';
    case 'save':
      return 'save';
    case 'check':
      return 'hit';
    case 'whistle':
      return 'whistle';
    case 'goal':
      return e.team === 0 ? 'goal' : 'against';
    case 'periodEnd':
    case 'matchEnd':
      return 'horn';
    default:
      return null;
  }
}
