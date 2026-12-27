import { playerStats } from '../sim/report';
import { PLAYER_ID } from '../sim/state';
import type { MatchEvent, MatchState } from '../sim/types';

/** What Carsten asks for in a match. Every task is read from the event ledger. */
export const TASK_IDS = ['pass', 'bench', 'clean', 'shots', 'goal', 'passes', 'point', 'short', 'takeaways', 'conceded', 'win', 'hold', 'shield', 'powerplay'] as const;
export type TaskId = (typeof TASK_IDS)[number];

type Counted = 'shots' | 'passes' | 'takeaways' | 'hold';
const PER_MATCH: Record<Counted, number> = { shots: 2, passes: 8, takeaways: 2, hold: 12 }; // with two-minute periods
const MAX_AGAINST = 1;
const MAX_SHOTS = 5; // against, while Christopher is on the ice, with two-minute periods

const shotLimit = (periodSeconds: number) => Math.round((MAX_SHOTS * periodSeconds) / 120);

/** Shots of the opponents during his shifts. */
function shotsAgainst(events: MatchEvent[]): number {
  let on = false;
  let n = 0;
  for (const e of events) {
    if (e.type === 'shiftStart' && e.actor === PLAYER_ID) on = true;
    else if (e.type === 'shiftEnd' && e.actor === PLAYER_ID) on = false;
    else if (on && e.type === 'shot' && e.team === 1) n++;
  }
  return n;
}

/** Own power plays, and whether the team got a shot away in one of them. */
function powerPlays(events: MatchEvent[]): { had: number; shot: boolean } {
  const box = [false, false];
  let had = 0;
  let shot = false;
  for (const e of events) {
    if (e.type === 'penalty') box[e.team] = true;
    if (e.type === 'penalty' && e.team === 1 && !box[0]) had++;
    if (e.type === 'penaltyEnd') box[e.team] = false;
    if (e.type === 'shot' && e.team === 0 && box[1] && !box[0]) shot = true;
  }
  return { had, shot };
}

const isCounted = (id: TaskId): id is Counted => id in PER_MATCH;
const target = (id: Counted, periodSeconds: number) => Math.max(1, Math.round((PER_MATCH[id] * periodSeconds) / 120));

export function taskText(id: TaskId, periodSeconds: number): string {
  const n = isCounted(id) ? target(id, periodSeconds) : 0;
  const text: Record<TaskId, string> = {
    pass: 'Einen Mitspieler anspielen',
    bench: 'Zurück zur Bank fahren',
    clean: 'Keine Strafe',
    shots: n === 1 ? 'Ein Schuss aufs Tor' : `${n} Schüsse aufs Tor`,
    goal: 'Ein Tor schießen',
    passes: n === 1 ? 'Ein Pass, der ankommt' : `${n} Pässe, die ankommen`,
    point: 'Ein Tor oder eine Vorlage',
    short: 'Kein Wechsel über 55 Sekunden',
    takeaways: n === 1 ? 'Eine Scheibe erobern' : `${n} Scheiben erobern`,
    conceded: `Höchstens ${MAX_AGAINST} Gegentor, während du spielst`,
    win: 'Gewinnen',
    hold: `${n} Sekunden die Scheibe behaupten`,
    shield: `Höchstens ${shotLimit(periodSeconds)} Schüsse gegen euch, während du spielst`,
    powerplay: 'Jede Überzahl zählt: mindestens einmal schießen',
  };
  return text[id];
}

/** Seconds with the puck. The ledger only knows stretches of a second or more, so a short touch does not count. */
const held = (events: MatchEvent[]) => events.reduce((sum, e) => sum + (e.type === 'carry' && e.actor === PLAYER_ID ? e.seconds! : 0), 0);

/** Tasks about avoiding something can only be settled when the match is over. */
export function checkTask(id: TaskId, match: MatchState): { text: string; done: boolean } {
  const s = playerStats(match.events, PLAYER_ID);
  const { periodSeconds } = match.config;
  const over = match.phase === 'final';
  const against = match.events.filter((e) => e.type === 'goal' && e.team === 1 && e.onIce?.includes(PLAYER_ID)).length;
  const count: Record<Counted, number> = { shots: s.shotsOnGoal, passes: s.passesCompleted, takeaways: s.takeaways, hold: Math.floor(held(match.events)) };

  let text = taskText(id, periodSeconds);
  if (isCounted(id)) {
    const n = target(id, periodSeconds);
    if (n > 1 && !over) text += ` · ${Math.min(count[id], n)}/${n}`;
    return { text, done: count[id] >= n };
  }
  const special = powerPlays(match.events);
  const done: Record<Exclude<TaskId, Counted>, boolean> = {
    pass: s.passesCompleted > 0,
    bench: s.shifts > 0,
    clean: over && !s.penalties,
    goal: s.goals > 0,
    point: s.goals + s.assists > 0,
    short: over && !s.longShifts,
    conceded: over && against <= MAX_AGAINST,
    win: over && match.score[0] > match.score[1],
    shield: over && shotsAgainst(match.events) <= shotLimit(periodSeconds),
    powerplay: special.shot || (over && !special.had), // nobody can shoot in a power play that never came
  };
  return { text, done: done[id] };
}
