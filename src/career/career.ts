import { coachFeedback, grades, playerStats, type Grades } from '../sim/report';
import type { MatchConfig } from '../sim/match';
import { member, SLOTS } from '../sim/roster';
import { simulateMatch } from '../sim/simulate';
import { PLAYER_ID } from '../sim/state';
import type { MatchState, Member, PlayerChoice, Skills, Squad, Tactic } from '../sim/types';
import { clamp } from '../sim/vec';
import { handicap, nextLineup, rivalOf, tasksFor, trustFrom } from './story';
import { develop, matchPay, overallOf, pointsLog, totalPoints } from './overall';
import { checkTask, type TaskId } from './tasks';
import { CLUBS, ECONOMY, FREE_AGENTS, LINE_POSITIONS, SCR_PLAYERS, club, type ClubId, type SquadPlayer } from './data';

export interface Fixture {
  id: string;
  matchday: number; // 1..4
  home: ClubId;
  away: ClubId;
  score?: [number, number]; // home, away
  overtime?: boolean;
}

export type Focus = keyof Skills | 'recovery';

export interface Report {
  fixtureId: string;
  us: number;
  them: number;
  overtime: boolean;
  grades?: Grades;
  feedback: string[];
  // player career only
  tasks?: { id: TaskId; done: boolean }[];
  duel?: [number, number]; // average grade: Christopher, rival
  trust?: number; // change through this match
  // only when he played it himself
  overall?: [number, number]; // before and after
  points?: number;
  pay?: number;
}

export interface Career {
  version: 1;
  mode: 'player' | 'manager';
  seed: number;
  matchday: number; // 5 once the season is over
  fixtures: Fixture[];
  squad: SquadPlayer[];
  lineup: string[]; // C, W, D of line 1, then line 2
  goalie: string;
  choice: PlayerChoice;
  trust: number; // coach (player career) or board (manager career), 0..100
  form: number; // 0..100
  fatigue: number; // 0..100
  trained: boolean; // this matchday
  playing: string | null; // fixture that was started and not yet committed
  reports: Report[];
  budget: number;
  tactic: Tactic;
  signed: string | null;
  choices: Record<string, string>; // story decision per matchday
}

export const SEASON_DAYS = 4;
const MATCH_MINUTES_DEFAULT = 120;
const WEEK_REST = 12; // tiredness that goes away between two matchdays

const mean = (g: Grades) => (g.offence + g.defence + g.teamwork + g.discipline) / 4;
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Single round robin of five clubs; SCR's free round is played along with matchday 3. */
function schedule(): Fixture[] {
  const rounds: [number, ClubId, ClubId][] = [
    [1, 'SCR', 'NOR'], [1, 'TAL', 'STE'],
    [2, 'TAL', 'SCR'], [2, 'NOR', 'MOR'],
    [3, 'SCR', 'STE'], [3, 'TAL', 'MOR'], [3, 'NOR', 'TAL'], [3, 'STE', 'MOR'],
    [4, 'MOR', 'SCR'], [4, 'NOR', 'STE'],
  ];
  return rounds.map(([matchday, home, away], i) => ({ id: `m${i + 1}`, matchday, home, away }));
}

export function newCareer(mode: Career['mode'], seed: number, choice: PlayerChoice): Career {
  const christopher: SquadPlayer = {
    ...member(PLAYER_ID, 'Christopher', choice.number, 58),
    handedness: choice.handedness,
    position: choice.position,
    wage: 800,
  };
  const squad = [christopher, ...SCR_PLAYERS.map((p) => ({ ...p, skills: { ...p.skills }, number: p.number === choice.number ? p.number + 1 : p.number }))];
  // Christopher takes his position on line 1; the others fill the remaining slots in order.
  const lineup: string[] = Array(6).fill('');
  lineup[SLOTS.indexOf(choice.position)] = PLAYER_ID;
  const free = SCR_PLAYERS.filter((p) => p.position !== 'G');
  for (let slot = 0; slot < 6; slot++) {
    if (lineup[slot]) continue;
    const next = free.find((p) => p.position === LINE_POSITIONS[slot] && !lineup.includes(p.id)) ?? free.find((p) => !lineup.includes(p.id))!;
    lineup[slot] = next.id;
  }
  return {
    version: 1, mode, seed: seed >>> 0, matchday: 1,
    fixtures: schedule(), squad, lineup, goalie: 'h-g', choice,
    trust: 50, form: 50, fatigue: 10, trained: false, playing: null, reports: [],
    budget: ECONOMY.budget, tactic: 'balanced', signed: null, choices: {},
  };
}

export const christopherOf = (c: Career): SquadPlayer => c.squad.find((p) => p.id === PLAYER_ID)!;

export const nextFixture = (c: Career): Fixture | null =>
  c.fixtures.find((f) => f.matchday === c.matchday && !f.score && (f.home === 'SCR' || f.away === 'SCR')) ?? null;

/** Stable per career and fixture, so quitting a match can never reroll it. */
function fixtureSeed(c: Career, fixtureId: string): number {
  let h = c.seed;
  for (const ch of fixtureId) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h;
}

function clubSquad(id: ClubId): Squad {
  const { players, level } = club(id);
  const at = (i: number): Member => member(`${id}-${i + 1}`, players[i], 8 + i * 5, level);
  return { lines: [[at(0), at(1), at(2)], [at(3), at(4), at(5)]], goalie: at(6) };
}

/** Form and tired legs change how the skills come across on the ice. */
function onTheDay(c: Career, p: SquadPlayer): Member {
  const affected = c.mode === 'manager' || p.id === PLAYER_ID;
  // A rookie shrugs off some tiredness, so that training pays; the manager's squad does not.
  const tired = c.mode === 'player' ? Math.max(0, c.fatigue - 30) : c.fatigue;
  const bonus = (affected ? (c.form - 50) / 10 - tired / 8 : 0) - handicap(c, p.id);
  const shift = (v: number) => Math.round(clamp(v + bonus, 20, 99));
  const { skating, shooting, passing, defence } = p.skills;
  return {
    id: p.id, name: p.name, number: p.number, handedness: p.handedness,
    skills: { skating: shift(skating), shooting: shift(shooting), passing: shift(passing), defence: shift(defence) },
  };
}

function ownSquad(c: Career): Squad {
  const get = (id: string) => onTheDay(c, c.squad.find((p) => p.id === id)!);
  return {
    lines: [c.lineup.slice(0, 3).map(get), c.lineup.slice(3, 6).map(get)],
    goalie: get(c.goalie),
  };
}

/** The next SCR match. SCR is always team 0 in the engine. */
export function matchConfig(c: Career, periodSeconds = MATCH_MINUTES_DEFAULT): MatchConfig {
  const fixture = nextFixture(c)!;
  const opponent = fixture.home === 'SCR' ? fixture.away : fixture.home;
  return {
    seed: fixtureSeed(c, fixture.id),
    mode: c.mode === 'player' ? 'player' : 'team',
    periodSeconds,
    periods: 3,
    decisive: true,
    squads: [ownSquad(c), clubSquad(opponent)],
    tactics: [c.tactic, 'balanced'],
    player: c.choice,
    // The first line gets the longer shifts, so the place in it is worth fighting for.
    ...(c.mode === 'player' && { shifts: [46, 32] as [number, number], intermission: 5 }),
  };
}

export const startMatch = (c: Career): Career => ({ ...c, playing: nextFixture(c)?.id ?? null });

/** Plays the pending match by simulation (skipped or abandoned). */
export function settle(c: Career, periodSeconds = MATCH_MINUTES_DEFAULT): Career {
  const fixture = nextFixture(c);
  return fixture ? commit(c, fixture.id, simulateMatch(matchConfig(c, periodSeconds))) : c;
}

/** Books a finished match: exactly once, together with the rest of the matchday. */
export function commit(c: Career, fixtureId: string, match: MatchState): Career {
  const fixture = nextFixture(c);
  if (!fixture || fixture.id !== fixtureId || match.phase !== 'final') return c;

  const [us, them] = match.score;
  const atHome = fixture.home === 'SCR';
  const overtime = match.period > match.config.periods;
  const fixtures = c.fixtures.map((f) => {
    if (f.id === fixture.id) return { ...f, score: (atHome ? [us, them] : [them, us]) as [number, number], overtime };
    if (f.matchday !== c.matchday || f.score) return f;
    const other = simulateMatch({
      seed: fixtureSeed(c, f.id), mode: 'team', periodSeconds: match.config.periodSeconds, periods: 3, decisive: true,
      squads: [clubSquad(f.home), clubSquad(f.away)],
    });
    return { ...f, score: [other.score[0], other.score[1]] as [number, number], overtime: other.period > 3 };
  });

  const next: Career = { ...c, fixtures, matchday: c.matchday + 1, trained: false, playing: null };
  const report: Report = { fixtureId, us, them, overtime, feedback: [] };
  const won = us > them;

  if (c.mode === 'player') {
    const stats = playerStats(match.events, PLAYER_ID);
    const g = grades(stats);
    const average = mean(g);
    const rival = rivalOf(c).id;
    if (c.lineup.includes(rival)) report.duel = [round1(average), round1(mean(grades(playerStats(match.events, rival))))];
    report.tasks = tasksFor(c).map((id) => ({ id, done: checkTask(id, match).done }));
    report.grades = g;
    report.feedback = coachFeedback(stats);
    next.trust = Math.round(clamp(c.trust + (average - 6.5) * 4 + trustFrom(report.tasks, report.duel), 0, 100));
    report.trust = next.trust - c.trust;
    next.form = Math.round(clamp(c.form * 0.5 + average * 5, 0, 100));
    next.fatigue = Math.round(clamp(c.fatigue + 10 + Math.min(15, stats.iceTime / 20) - WEEK_REST, 0, 100));
    if (!match.config.autoplay) {
      const log = pointsLog(match.events);
      const before = christopherOf(c).skills;
      const skills = develop(before, log);
      next.squad = c.squad.map((p) => (p.id === PLAYER_ID ? { ...p, skills } : p));
      report.overall = [overallOf(before), overallOf(skills)];
      report.points = totalPoints(log);
      report.pay = matchPay(report.overall[1], report.points, won);
    }
    next.lineup = nextLineup(next);
  } else {
    const wages = c.squad.reduce((sum, p) => sum + p.wage, 0);
    const income = (atHome ? ECONOMY.homeGate : ECONOMY.awayShare) + (won ? ECONOMY.winBonus : 0);
    next.budget = c.budget + income - wages;
    next.trust = Math.round(clamp(c.trust + (won ? 8 : -6), 0, 100));
    next.form = Math.round(clamp(c.form + (won ? 8 : -6), 0, 100));
    next.fatigue = Math.round(clamp(c.fatigue + 14, 0, 100));
    report.feedback = [
      won ? `Sieg. Die Kasse bekommt ${income.toLocaleString('de-DE')} €, die Gehälter kosten ${wages.toLocaleString('de-DE')} €.`
        : `Niederlage. Einnahmen ${income.toLocaleString('de-DE')} €, Gehälter ${wages.toLocaleString('de-DE')} €.`,
    ];
  }
  next.reports = [...c.reports, report];
  return next;
}

const improve = (squad: SquadPlayer[], who: (p: SquadPlayer) => boolean, keys: (keyof Skills)[], by: number) =>
  squad.map((p) => {
    if (!who(p) || !keys.length) return p;
    const skills = { ...p.skills };
    for (const key of keys) skills[key] = Math.min(99, skills[key] + by);
    return { ...p, skills };
  });

/** One training or recovery choice per matchday. */
export function train(c: Career, focus: Focus): Career {
  if (c.trained || c.matchday > SEASON_DAYS) return c;
  if (focus === 'recovery') {
    return { ...c, trained: true, fatigue: Math.max(0, c.fatigue - 35), form: Math.min(100, c.form + 4) };
  }
  const mine = c.mode === 'player';
  return {
    ...c,
    trained: true,
    fatigue: Math.min(100, c.fatigue + (mine ? 10 : 12)),
    squad: improve(c.squad, (p) => !mine || p.id === PLAYER_ID, [focus], mine ? 4 : 1),
  };
}

/** Puts a skater into a lineup slot; whoever stood there takes their old place. */
export function assign(c: Career, slot: number, playerId: string): Career {
  const p = c.squad.find((x) => x.id === playerId);
  if (!p || p.position === 'G' || slot < 0 || slot > 5) return c;
  const lineup = [...c.lineup];
  const from = lineup.indexOf(playerId);
  if (from >= 0) lineup[from] = lineup[slot];
  lineup[slot] = playerId;
  return { ...c, lineup };
}

export function sign(c: Career, agentId: string): { career: Career; problem?: string } {
  const agent = FREE_AGENTS.find((a) => a.id === agentId);
  if (!agent) return { career: c, problem: 'Spieler nicht verfügbar.' };
  if (c.signed) return { career: c, problem: 'Nur eine Verpflichtung pro Saison.' };
  if (c.budget < agent.fee) return { career: c, problem: `Das Budget reicht nicht für ${agent.name}.` };
  const { fee, ...player } = agent;
  return {
    career: { ...c, budget: c.budget - fee, signed: agentId, squad: [...c.squad, { ...player, skills: { ...player.skills } }] },
  };
}

export interface Standing {
  club: ClubId;
  played: number;
  points: number;
  scored: number;
  conceded: number;
}

/** 3 points for a win in regulation, 2 and 1 after overtime. Always derived, never stored. */
export function standings(c: Career): Standing[] {
  const rows = new Map(CLUBS.map((x) => [x.id, { club: x.id, played: 0, points: 0, scored: 0, conceded: 0 }]));
  for (const f of c.fixtures) {
    if (!f.score) continue;
    const [home, away] = [rows.get(f.home)!, rows.get(f.away)!];
    const [h, a] = f.score;
    for (const [row, own, other] of [[home, h, a], [away, a, h]] as const) {
      row.played++;
      row.scored += own;
      row.conceded += other;
      row.points += own > other ? (f.overtime ? 2 : 3) : f.overtime ? 1 : 0;
    }
  }
  return [...rows.values()].sort(
    (a, b) => b.points - a.points || b.scored - b.conceded - (a.scored - a.conceded) || b.scored - a.scored || a.club.localeCompare(b.club),
  );
}
