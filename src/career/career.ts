import { coachFeedback, grades, playerStats, type Grades, type PlayerStats } from '../sim/report';
import type { MatchConfig } from '../sim/match';
import { member, SLOTS } from '../sim/roster';
import { simulateMatch } from '../sim/simulate';
import { PLAYER_ID } from '../sim/state';
import type { MatchState, Member, PlayerChoice, Skills, Squad, Tactic } from '../sim/types';
import { clamp } from '../sim/vec';
import { ECONOMY, FREE_AGENTS, LEAGUE, LINE_POSITIONS, SCR_PLAYERS, club, type ClubId, type SquadPlayer } from './data';
import { handicap, nextLineup, rivalOf, tasksFor, trustFrom } from './story';
import { develop, matchPay, overallOf, pointsLog, totalPoints } from './overall';
import { checkTask, type TaskId } from './tasks';
import { withDifficulty, type Difficulty } from './difficulty';

/** Everything after the regular season; a league match has no stage. */
export type Stage = 'qualifier' | 'semi' | 'third' | 'relegation' | 'final';

export interface Fixture {
  id: string;
  matchday: number; // 1..6
  stage?: Stage;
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
  auto?: boolean; // Christopher left; the CPU finished it for the team, so nothing below is set
  grades?: Grades;
  feedback: string[];
  stats?: PlayerStats; // player career
  tasks?: { id: TaskId; done: boolean }[];
  duel?: [number, number]; // average grade: Christopher, rival
  trust?: number; // change through this match
  overall?: [number, number]; // before and after
  points?: number;
  pay?: number;
}

export interface Career {
  version: 3;
  mode: 'player' | 'manager';
  seed: number;
  matchday: number; // 7 once the season is over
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
  playingSettings?: { periodSeconds: number; difficulty: Difficulty }; // frozen when the current fixture starts
  reports: Report[];
  budget: number;
  tactic: Tactic;
  signed: string | null;
  decisions: Record<string, string>; // scene id -> chosen option
}

export const LEAGUE_DAYS = 4;
export const SEASON_DAYS = 6;
const PERIOD_DEFAULT = 180;
const WEEK_REST = 12; // tiredness that goes away between two matchdays

const mean = (g: Grades) => (g.offence + g.defence + g.teamwork + g.discipline) / 4;
const round1 = (v: number) => Math.round(v * 10) / 10;

export const STAGE_NAMES: Record<Stage, string> = {
  qualifier: 'Zwischenrunde', semi: 'Halbfinale', third: 'Spiel um Platz 3', relegation: 'Relegation', final: 'Finale',
};

/** How the hall fills up over the season; away halls are smaller. */
export function attendance(f: Fixture): number {
  if (f.stage === 'final') return 1;
  if (f.stage) return 0.85;
  return f.home === 'SCR' ? 0.55 + f.matchday * 0.05 : 0.42;
}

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
    version: 3, mode, seed: seed >>> 0, matchday: 1,
    fixtures: schedule(), squad, lineup, goalie: 'h-g', choice,
    trust: 50, form: 50, fatigue: 10, trained: false, playing: null, reports: [],
    budget: ECONOMY.budget, tactic: 'balanced', signed: null, decisions: {},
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
  const { players, skills, goalie } = club(id);
  const at = (i: number): Member => ({ ...member(`${id}-${i + 1}`, players[i], 8 + i * 5), skills: { ...skills } });
  return { lines: [[at(0), at(1), at(2)], [at(3), at(4), at(5)]], goalie: member(`${id}-7`, players[6], 35, goalie) };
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

export const opponentOf = (c: Career): ClubId => {
  const f = nextFixture(c)!;
  return f.home === 'SCR' ? f.away : f.home;
};

/** The next SCR match. SCR is always team 0 in the engine. */
export function matchConfig(c: Career, periodSeconds = PERIOD_DEFAULT): MatchConfig {
  const fixture = nextFixture(c)!;
  const opponent = club(opponentOf(c));
  return {
    seed: fixtureSeed(c, fixture.id),
    mode: c.mode === 'player' ? 'player' : 'team',
    periodSeconds,
    periods: 3,
    decisive: true,
    squads: [ownSquad(c), clubSquad(opponent.id)],
    tactics: [c.tactic, opponent.tactic],
    styles: [club('SCR').style, opponent.style],
    player: c.choice,
    // The first line gets the longer shifts, so the place in it is worth fighting for.
    ...(c.mode === 'player' && { shifts: [46, 32] as [number, number] }),
  };
}

/** A single match with full team control against one of the league clubs. */
export function quickMatch(seed: number, choice: PlayerChoice, periodSeconds: number): { config: MatchConfig; opponent: ClubId } {
  const c = { ...newCareer('manager', seed, choice), matchday: 1 + (seed % LEAGUE_DAYS) };
  return { config: { ...matchConfig(c, periodSeconds), decisive: false }, opponent: opponentOf(c) };
}

export function startMatch(c: Career, settings?: NonNullable<Career['playingSettings']>): Career {
  const playing = nextFixture(c)?.id ?? null;
  const { playingSettings: _, ...previous } = c;
  return { ...previous, playing, ...(playing && settings ? { playingSettings: { ...settings } } : {}) };
}

/** Plays the pending match by simulation (skipped or abandoned). */
export function settle(c: Career, periodSeconds = PERIOD_DEFAULT, difficulty: Difficulty = 'normal'): Career {
  const fixture = nextFixture(c);
  if (!fixture) return c;
  // Use the difficulty and duration at puck drop. Legacy in-flight games had no difficulty recorded.
  const effective = c.playing ? c.playingSettings ?? { periodSeconds, difficulty: 'normal' as const } : { periodSeconds, difficulty };
  return commit(c, fixture.id, simulateMatch(withDifficulty(matchConfig(c, effective.periodSeconds), effective.difficulty)));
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
      tactics: [club(f.home).tactic, club(f.away).tactic],
      styles: [club(f.home).style, club(f.away).style],
    });
    return { ...f, score: [other.score[0], other.score[1]] as [number, number], overtime: other.period > 3 };
  });

  const { playingSettings: _, ...previous } = c;
  const next: Career = { ...previous, fixtures, matchday: c.matchday + 1, trained: false, playing: null };
  const report: Report = { fixtureId, us, them, overtime, feedback: [] };
  const won = us > them;

  if (c.mode === 'player' && match.config.autoplay) {
    // The result stands for the team. What the CPU did with Christopher is not his: no statistics,
    // tasks, duel or pay, and his trust, form, energy and skills stay as they were.
    report.auto = true;
    report.feedback = ['Das Ergebnis zählt für die Mannschaft. Deine eigenen Werte bleiben, wie sie waren.'];
    next.lineup = nextLineup(next);
  } else if (c.mode === 'player') {
    const stats = playerStats(match.events, PLAYER_ID);
    const g = grades(stats);
    const average = mean(g);
    const rival = rivalOf(c).id;
    if (c.lineup.includes(rival)) report.duel = [round1(average), round1(mean(grades(playerStats(match.events, rival))))];
    report.grades = g;
    report.stats = stats;
    report.tasks = tasksFor(c).map((id) => ({ id, done: checkTask(id, match).done }));
    report.feedback = coachFeedback(stats);
    next.trust = Math.round(clamp(c.trust + clamp((average - 7.4) * 5, -8, 5) + trustFrom(report.tasks, report.duel), 0, 100));
    report.trust = next.trust - c.trust;
    next.form = Math.round(clamp(c.form * 0.5 + average * 5, 0, 100));
    next.fatigue = Math.round(clamp(c.fatigue + 10 + Math.min(15, stats.iceTime / 20) - WEEK_REST, 0, 100));
    const log = pointsLog(match.events);
    const before = christopherOf(c).skills;
    const skills = develop(before, log);
    next.squad = c.squad.map((p) => (p.id === PLAYER_ID ? { ...p, skills } : p));
    report.overall = [overallOf(before), overallOf(skills)];
    report.points = totalPoints(log);
    report.pay = matchPay(report.overall[1], report.points, won, match.config.pay);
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
  return advance(next);
}

const winner = (f: Fixture): ClubId => (f.score![0] > f.score![1] ? f.home : f.away);
const loser = (f: Fixture): ClubId => (f.score![0] > f.score![1] ? f.away : f.home);

/**
 * Draws the next playoff round once the previous one is complete. The first four play semi-finals.
 * If SCR is last, it plays the fourth instead and the leader waits in the final; whoever loses
 * that match defends the place in the league against a club from below.
 */
export function advance(c: Career): Career {
  if (c.matchday <= LEAGUE_DAYS || c.matchday > SEASON_DAYS || c.fixtures.some((f) => f.matchday === c.matchday)) return c;
  const table = standings(c).map((r) => r.club);
  const last = table[4] === 'SCR';
  const drawn: [Stage, ClubId, ClubId][] = [];
  if (c.matchday === 5) {
    if (last) drawn.push(['qualifier', table[3], 'SCR'], ['semi', table[1], table[2]]);
    else drawn.push(['semi', table[0], table[3]], ['semi', table[1], table[2]]);
  } else {
    const semis = c.fixtures.filter((f) => f.stage === 'semi');
    const qualifier = c.fixtures.find((f) => f.stage === 'qualifier');
    const seeded = (a: ClubId, b: ClubId): [ClubId, ClubId] => (b === 'SCR' || (a !== 'SCR' && table.indexOf(b) < table.indexOf(a)) ? [b, a] : [a, b]);
    if (qualifier) {
      drawn.push(['final', ...seeded(table[0], winner(semis[0]))], ['third', ...seeded(winner(qualifier), loser(semis[0]))]);
      if (loser(qualifier) === 'SCR') drawn.push(['relegation', 'SCR', 'WIN']);
    } else {
      drawn.push(['final', ...seeded(winner(semis[0]), winner(semis[1]))], ['third', ...seeded(loser(semis[0]), loser(semis[1]))]);
    }
  }
  const fixtures = drawn.map(([stage, home, away], i): Fixture => ({ id: `p${c.matchday}-${i + 1}`, matchday: c.matchday, stage, home, away }));
  return { ...c, fixtures: [...c.fixtures, ...fixtures] };
}

const lastMatch = (c: Career) => c.fixtures.find((f) => f.matchday === SEASON_DAYS && f.score && (f.home === 'SCR' || f.away === 'SCR'));

/** Report of the match that decided the season. */
export const lastReportOf = (c: Career): Report | undefined => c.reports.find((r) => r.fixtureId === lastMatch(c)?.id);

/** Christopher won the final on the ice. Saves from before `auto` carry an Overall only for matches he played. */
export const playedFinal = (c: Career): boolean => placement(c)?.place === 1 && !!lastReportOf(c)?.overall;

/** Where SCR ended up, once the season is over. */
export function placement(c: Career): { place: number; relegated: boolean } | null {
  const last = lastMatch(c);
  if (!last) return null;
  const won = winner(last) === 'SCR';
  if (last.stage === 'final') return { place: won ? 1 : 2, relegated: false };
  if (last.stage === 'third') return { place: won ? 3 : 4, relegated: false };
  return { place: 5, relegated: !won };
}

/** Careers from before the playoffs (1, with or without `choices`) or the rival (2) go on where they stopped. */
export function upgrade(old: any): Career {
  const { choices, strain: _, ...rest } = old;
  const decisions = old.decisions ?? Object.fromEntries(Object.entries(choices ?? {}).map(([day, id]) => [`day${day}`, id]));
  // Version 2 kept the wording of a task instead of its name.
  const reports = old.reports.map((r: any) => (r.tasks?.some((t: any) => !t.id) ? { ...r, tasks: undefined } : r));
  return advance({ ...rest, version: 3, decisions, reports });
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

/** Regular season only. 3 points for a win in regulation, 2 and 1 after overtime. Always derived, never stored. */
export function standings(c: Career): Standing[] {
  const rows = new Map(LEAGUE.map((x) => [x.id, { club: x.id, played: 0, points: 0, scored: 0, conceded: 0 }]));
  for (const f of c.fixtures) {
    if (!f.score || f.stage) continue;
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
