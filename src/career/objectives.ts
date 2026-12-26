import { playerStats } from '../sim/report';
import { PLAYER_ID } from '../sim/state';
import type { MatchEvent } from '../sim/types';

/** What Carsten asks of Christopher in each match. Everything is read from the event ledger. */
export interface Task {
  label: string;
  done: boolean;
}

type Stats = ReturnType<typeof playerStats>;
type Check = (s: Stats, events: MatchEvent[], score: [number, number]) => Task;

const count = (label: string, target: number, value: (s: Stats) => number): Check => (s) => ({
  label: `${label} ${Math.min(value(s), target)}/${target}`,
  done: value(s) >= target,
});
/** Counts as done only once he has played a shift, so it is not ticked off at the first whistle. */
const clean: Check = (s) => ({ label: 'Keine Strafe', done: s.shifts > 0 && s.penalties === 0 });

const SETS: Check[][] = [
  [count('Pass zum Mitspieler', 1, (s) => s.passesCompleted), count('Zurück zur Bank', 1, (s) => s.shifts), clean],
  [count('Schüsse aufs Tor', 3, (s) => s.shotsOnGoal), count('Pässe angekommen', 3, (s) => s.passesCompleted)],
  [count('Scheiben erobern', 2, (s) => s.takeaways), clean],
  [count('Pässe angekommen', 6, (s) => s.passesCompleted), count('Schüsse aufs Tor', 3, (s) => s.shotsOnGoal)],
  [count('An einem Tor beteiligt', 1, (s) => s.goals + s.assists), clean],
  [count('Scheiben erobern', 2, (s) => s.takeaways), (_s, _e, [us, them]) => ({ label: 'In Führung bleiben', done: us > them })],
];

export function tasksFor(matchday: number, events: MatchEvent[], score: [number, number]): Task[] {
  const stats = playerStats(events, PLAYER_ID);
  return (SETS[matchday - 1] ?? []).map((check) => check(stats, events, score));
}

/** The same tasks before the match, without the running count. */
export const taskNames = (matchday: number) =>
  tasksFor(matchday, [], [0, 0]).map(({ label }) => label.replace(/^(.*) 0\/(\d+)$/, (_, name, n) => (n === '1' ? name : `${name}: ${n}`)));
