import { playerStats } from '../sim/report';
import { PLAYER_ID } from '../sim/state';
import type { MatchState } from '../sim/types';

/** What Carsten asks for in a match. Every task is read from the event ledger. */
export const TASK_IDS = ['pass', 'bench', 'clean', 'shots', 'goal', 'passes', 'point', 'short', 'takeaways', 'conceded', 'win'] as const;
export type TaskId = (typeof TASK_IDS)[number];

type Counted = 'shots' | 'passes' | 'takeaways';
const PER_MATCH: Record<Counted, number> = { shots: 2, passes: 8, takeaways: 2 }; // with two-minute periods
const MAX_AGAINST = 1;

const isCounted = (id: TaskId): id is Counted => id in PER_MATCH;
const target = (id: Counted, periodSeconds: number) => Math.max(1, Math.round((PER_MATCH[id] * periodSeconds) / 120));

export function taskText(id: TaskId, periodSeconds: number): string {
  const n = isCounted(id) ? target(id, periodSeconds) : 0;
  const text: Record<TaskId, string> = {
    pass: 'Einen Mitspieler anspielen',
    bench: 'Zurück zur Bank fahren',
    clean: 'Niemanden ohne Scheibe checken',
    shots: n === 1 ? 'Ein Schuss aufs Tor' : `${n} Schüsse aufs Tor`,
    goal: 'Ein Tor schießen',
    passes: n === 1 ? 'Ein Pass, der ankommt' : `${n} Pässe, die ankommen`,
    point: 'Ein Tor oder eine Vorlage',
    short: 'Kein Wechsel über 55 Sekunden',
    takeaways: n === 1 ? 'Eine Scheibe erobern' : `${n} Scheiben erobern`,
    conceded: `Höchstens ${MAX_AGAINST} Gegentor, während du spielst`,
    win: 'Gewinnen',
  };
  return text[id];
}

/** Tasks about avoiding something can only be settled when the match is over. */
export function checkTask(id: TaskId, match: MatchState): { text: string; done: boolean } {
  const s = playerStats(match.events, PLAYER_ID);
  const { periodSeconds } = match.config;
  const over = match.phase === 'final';
  const against = match.events.filter((e) => e.type === 'goal' && e.team === 1 && e.onIce?.includes(PLAYER_ID)).length;
  const count: Record<Counted, number> = { shots: s.shotsOnGoal, passes: s.passesCompleted, takeaways: s.takeaways };

  let text = taskText(id, periodSeconds);
  if (isCounted(id)) {
    const n = target(id, periodSeconds);
    if (n > 1 && !over) text += ` · ${Math.min(count[id], n)}/${n}`;
    return { text, done: count[id] >= n };
  }
  const done: Record<Exclude<TaskId, Counted>, boolean> = {
    pass: s.passesCompleted > 0,
    bench: s.shifts > 0,
    clean: over && !s.hitsWithoutPuck,
    goal: s.goals > 0,
    point: s.goals + s.assists > 0,
    short: over && !s.longShifts,
    conceded: over && against <= MAX_AGAINST,
    win: over && match.score[0] > match.score[1],
  };
  return { text, done: done[id] };
}
