import type { MatchConfig } from '../sim/match';
import type { Member } from '../sim/types';
import { clamp } from '../sim/vec';

export const DIFFICULTIES = ['leicht', 'normal', 'schwer'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

interface Terms {
  skaters: number; // added to every skill of the opponents
  goalie: number;
  reaction: number; // of their centre at the faceoff, in seconds
  pay: number;
}

const TERMS: Record<Difficulty, Terms> = {
  leicht: { skaters: -9, goalie: -8, reaction: 0.12, pay: 0.75 },
  normal: { skaters: 0, goalie: 0, reaction: 0, pay: 1 },
  schwer: { skaters: 9, goalie: 7, reaction: -0.07, pay: 1.4 },
};

export const difficulty = (d: Difficulty): Terms => TERMS[d];

/** The same match against weaker or stronger opponents. Our own team is never touched. */
export function withDifficulty(config: MatchConfig, d: Difficulty): MatchConfig {
  const { skaters, goalie, reaction, pay } = TERMS[d];
  if (!config.squads || d === 'normal') return config;
  const shift = (m: Member, by: number): Member => {
    const v = (x: number) => clamp(x + by, 20, 99);
    return { ...m, skills: { skating: v(m.skills.skating), shooting: v(m.skills.shooting), passing: v(m.skills.passing), defence: v(m.skills.defence) } };
  };
  const [ours, theirs] = config.squads;
  const line = (l: Member[]) => l.map((m) => shift(m, skaters));
  return {
    ...config,
    reaction,
    pay,
    squads: [ours, { lines: [line(theirs.lines[0]), line(theirs.lines[1])], goalie: shift(theirs.goalie, goalie) }],
  };
}
