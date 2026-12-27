import { clamp } from '../sim/vec';
import {
  ROLES, challenger, christopherOf, firstLineup, fixtureSeed, isOwn, lastReportOf, leagueOf, loser, matesOf, playedFinal, placement, schedule, seasonDays, standings, tierShift, winner,
  type Career, type Contract, type Goal, type RoleId, type SeasonRecord,
} from './career';
import { CLUBS, LEAGUE_NAMES, club, type ClubId, type Tier } from './data';
import { chosenOn, remembers, seasonOver, toldScenes } from './chapters';
import { account, cashAfter } from './closing';
import { teamGoal, teamRating } from './office';
import { overallOf } from './overall';
import { contractOf, friends, nextLineup, review, rivalOf } from './story';

/** Between two seasons: who goes up and down, what the clubs offer, what is asked of him and what is remembered. */

const strength = (c: Career, id: ClubId) => {
  const { skills, goalie } = club(id);
  return (overallOf(skills) * 3 + goalie) / 4 + tierShift(c.tiers, id);
};
const chance = (c: Career, word: string) => (fixtureSeed(c, word) % 1000) / 1000;
/** The Overall of the career: Christopher's, or the strength of the manager's team. */
const own = (c: Career) => (c.mode === 'manager' ? teamRating(c) : overallOf(christopherOf(c).skills));

const championOf = (c: Career): ClubId => winner(c.fixtures.find((f) => f.stage === 'final')!);

/** The club that has to defend its place: last of the table or, if the own club was last, the loser of the first playoff match. */
function lastOf(c: Career): ClubId {
  const qualifier = c.fixtures.find((f) => f.stage === 'qualifier');
  return qualifier ? loser(qualifier) : standings(c)[4].club;
}

export interface Move {
  up: ClubId;
  down: ClubId;
}

/**
 * The champion goes up and the last one plays for its place against the champion from below.
 * The own league follows its results; the others are drawn once per career and season, so
 * looking at the summer twice shows the same summer.
 */
export function moves(c: Career): Move[] {
  const tier = c.tiers[c.club];
  const out: Move[] = [];
  const drawn = (t: Tier, word: string, best: boolean) => {
    // League exchanges happen simultaneously; a club cannot be moved a second time.
    const clubs = CLUBS.map((x) => x.id).filter((id) => c.tiers[id] === t && !out.some((m) => m.up === id || m.down === id));
    const luck = (id: ClubId) => strength(c, id) + chance(c, `${word}${c.season}-${id}`) * 9;
    return clubs.sort((a, b) => (best ? luck(b) - luck(a) : luck(a) - luck(b)))[0];
  };
  for (const upper of [1, 2] as const) {
    if (tier === upper + 1) out.push({ up: championOf(c), down: drawn(upper, 'last', false) });
    else if (tier === upper) {
      const down = lastOf(c);
      const up = challenger(c)!;
      const match = c.fixtures.find((f) => f.stage === 'relegation');
      if (match ? winner(match) === up : chance(c, `relegation${c.season}`) < 0.5) out.push({ up, down });
    } else out.push({ up: drawn((upper + 1) as Tier, 'first', true), down: drawn(upper, 'last', false) });
  }
  return out;
}

export function nextTiers(c: Career): Career['tiers'] {
  const tiers = { ...c.tiers };
  for (const { up, down } of moves(c)) [tiers[up], tiers[down]] = [tiers[down], tiers[up]];
  return tiers;
}

/* goals */

const GOAL_PAY = 800;
const GOAL_FACTOR: Record<Tier, number> = { 1: 1.5, 2: 1.2, 3: 1 };
const HALF = (c: Career) => Math.ceil(seasonDays(c) / 2);
const inStage = (c: Career, stage: string) => c.fixtures.some((f) => f.stage === stage && isOwn(c, f));

export function goalText({ id, n }: Goal): string {
  const text: Record<Goal['id'], string> = {
    stay: 'Die Klasse halten', semi: 'Ins Halbfinale kommen', podium: 'Unter die ersten drei', final: 'Ins Finale kommen',
    points: `${n} Tore und Vorlagen`, takeaways: `${n} Scheiben erobern`, duels: `${n} Duelle in der eigenen Mannschaft gewinnen`,
    clean: n === 1 ? 'Höchstens eine Strafe' : `Höchstens ${n} Strafen`, tasks: `${n} Aufgaben des Trainers erfüllen`,
    cash: `Mit mindestens ${n.toLocaleString('de-DE')} € in die Abrechnung gehen`, young: `In ${n} Spielen ein Talent bis 21 aufstellen`,
  };
  return text[id];
}

export interface Aim {
  text: string;
  done: boolean;
  count?: string; // how far he is
}

/** The goals of the season as they stand. What can still go wrong is only done once the season is over. */
export function aims(c: Career): Aim[] {
  const r = review(c);
  const over = seasonOver(c);
  const end = placement(c);
  return c.goals.map((g) => {
    const reached = { points: r.goals + r.assists, takeaways: r.takeaways, duels: r.duels[0], tasks: r.tasks[0], clean: r.penalties };
    const text = goalText(g);
    if (g.id === 'stay') return { text, done: over && !end!.relegated };
    if (g.id === 'semi') return { text, done: inStage(c, 'semi') };
    if (g.id === 'podium') return { text, done: over && end!.place <= 3 };
    if (g.id === 'final') return { text, done: inStage(c, 'final') };
    if (g.id === 'cash') return { text, done: over && c.budget >= g.n };
    if (g.id === 'young') return { text, count: `${c.office?.young ?? 0}/${g.n}`, done: (c.office?.young ?? 0) >= g.n };
    const count = `${reached[g.id]}/${g.n}`;
    return { text, count, done: g.id === 'clean' ? over && r.penalties <= g.n : reached[g.id] >= g.n };
  });
}

/** Paid once at the end, and only if he played at least half of the season himself. */
export function goalMoney(c: Career): number {
  if (!seasonOver(c) || !c.goals.length || review(c).played < HALF(c)) return 0;
  const done = aims(c).filter((a) => a.done).length;
  const all = done === c.goals.length ? 1 : 0;
  return Math.round(((done + all) * GOAL_PAY * GOAL_FACTOR[c.tiers[c.club]] * (remembers(c, 'kapitaen') ? 1.25 : 1)) / 10) * 10;
}

/** One goal for the team, one for his position and one for the character. */
function goalsFor(c: Career): Goal[] {
  const scale = (n: number) => Math.max(1, Math.round((n * seasonDays(c)) / 6));
  const { position } = c.choice;
  const personal: Goal = position === 'D' ? { id: 'takeaways', n: scale(6) } : chance(c, `goal${c.season}`) < 0.6 ? { id: 'points', n: scale(position === 'C' ? 6 : 5) } : { id: 'takeaways', n: scale(16) };
  const character: Goal[] = [{ id: 'duels', n: scale(3) }, { id: 'clean', n: scale(2) }, { id: 'tasks', n: scale(10) }];
  return [{ id: teamGoal(c), n: 0 }, personal, character[fixtureSeed(c, `character${c.season}`) % character.length]];
}

/* looking back */

const partOf = (c: Career, id: string) => c.fixtures.find((f) => f.id === id)!;

/** What stays in the memory of a season, at most five things. */
function moments(c: Career): string[] {
  const list: string[] = [];
  const foeOf = (id: string) => {
    const f = partOf(c, id);
    return club(f.home === c.club ? f.away : f.home).name;
  };
  const last = lastReportOf(c);
  const end = placement(c)!;
  if (last) {
    const won = last.us > last.them;
    const stage = partOf(c, last.fixtureId).stage;
    if (stage === 'final') list.push(won ? `Finale gegen ${foeOf(last.fixtureId)} gewonnen, ${last.us}:${last.them}` : `Finale gegen ${foeOf(last.fixtureId)} verloren, ${last.us}:${last.them}`);
    if (stage === 'relegation') list.push(end.relegated ? `Relegation gegen ${foeOf(last.fixtureId)} verloren` : `Klasse gehalten gegen ${foeOf(last.fixtureId)}`);
  }
  for (let day = 1; day <= seasonDays(c); day++) {
    const made = c.season > 1 ? chosenOn(c, day) : null;
    if (made?.option.moment) list.push(made.option.moment({ ...c, matchday: day, fixtures: c.fixtures.map((f) => (f.matchday === day ? { ...f, score: undefined } : f)) }));
  }
  const hat = c.reports.find((r) => (r.stats?.goals ?? 0) >= 3);
  if (hat) list.push(`${hat.stats!.goals} Tore gegen ${foeOf(hat.fixtureId)}`);
  const big = [...c.reports].sort((a, b) => b.us - b.them - (a.us - a.them))[0];
  if (big && big.us - big.them >= 3) list.push(`Höchster Sieg: ${big.us}:${big.them} gegen ${foeOf(big.fixtureId)}`);
  const late = c.reports.find((r) => r.overtime && r.us > r.them && r !== last);
  if (late) list.push(`Sieg nach Verlängerung gegen ${foeOf(late.fixtureId)}`);
  if (c.office) {
    const came = c.squad.filter((p) => c.office!.signed.includes(p.id)).map((p) => p.name);
    if (came.length) list.push(`Verpflichtet: ${came.slice(0, 3).join(', ')}`);
    const boy = c.squad.find((p) => p.id === c.office!.youth);
    if (boy) list.push(`${boy.name} kommt aus dem Nachwuchs`);
  }
  return list.slice(0, 5);
}

/** The finished season in a few numbers. */
export function recordOf(c: Career): SeasonRecord {
  const r = review(c);
  const end = placement(c)!;
  const tier = c.tiers[c.club];
  const passes = (key: 'passes' | 'passesCompleted') => c.reports.reduce((n, x) => n + (x.stats?.[key] ?? 0), 0);
  return {
    season: c.season, club: c.club, tier, long: c.long, place: end.place,
    move: nextTiers(c)[c.club] < tier ? 'up' : end.relegated ? 'down' : 'stay',
    champion: championOf(c), role: c.contract.role, overall: [c.start, own(c)], trust: c.trust,
    matches: c.reports.length, played: r.played, wins: c.reports.filter((x) => x.us > x.them).length,
    goals: r.goals, assists: r.assists, takeaways: r.takeaways, penalties: r.penalties,
    passes: [passes('passesCompleted'), passes('passes')], tasks: r.tasks, duels: r.duels,
    aims: [aims(c).filter((a) => a.done).length, c.goals.length],
    awards: c.awards, moments: moments(c), scenes: c.season > 1 && c.mode === 'player' ? toldScenes(c) : [],
    ...(c.office && { cash: cashAfter(c), books: account(c) }),
  };
}

/** Every season so far, the finished current one included. */
export const seasonsOf = (c: Career): SeasonRecord[] => (seasonOver(c) ? [...c.history, recordOf(c)] : c.history);

const halfPlayed = (h: SeasonRecord) => h.played * 2 >= h.matches;

/** Awards for what a career adds up to. Read again at any time, paid once by the profile. */
export function careerAwards(c: Career): string[] {
  const top = playedFinal(c);
  return [
    ...(top ? ['champion'] : []),
    ...(top && c.tiers[c.club] === 1 ? ['summit'] : []),
    ...(seasonsOf(c).filter(halfPlayed).length >= 3 ? ['veteran'] : []),
  ];
}

export interface Totals {
  seasons: number;
  matches: number;
  goals: number;
  assists: number;
  titles: number;
  clubs: number;
  bestPoints: { season: number; points: number } | null;
  bestPlace: { season: number; place: number; tier: Tier } | null;
}

/** Career records. Only what he played himself counts for him; places belong to the team. */
export function totals(list: SeasonRecord[]): Totals {
  const sum = (key: 'played' | 'goals' | 'assists') => list.reduce((n, h) => n + h[key], 0);
  const byPoints = [...list].filter((h) => h.played).sort((a, b) => b.goals + b.assists - a.goals - a.assists)[0];
  const byPlace = [...list].sort((a, b) => a.tier - b.tier || a.place - b.place)[0];
  return {
    seasons: list.length, matches: sum('played'), goals: sum('goals'), assists: sum('assists'),
    titles: list.filter((h) => h.place === 1).length, clubs: new Set(list.map((h) => h.club)).size,
    bestPoints: byPoints ? { season: byPoints.season, points: byPoints.goals + byPoints.assists } : null,
    bestPlace: byPlace ? { season: byPlace.season, place: byPlace.place, tier: byPlace.tier } : null,
  };
}

/* offers */

export interface Offer {
  kind: 'own' | 'home' | 'up' | 'first' | 'loan';
  club: ClubId;
  tier: Tier; // where the club plays next season
  contract: Contract;
  says: string;
}

const ROLE_PAY: Record<RoleId, number> = { starter: 1.2, rotation: 1, challenger: 0.85 };
const TIER_PAY: Record<Tier, number> = { 1: 1.25, 2: 1, 3: 0.85 };
/** Overall that a club of a league looks for. */
const WANTED: Record<Tier, number> = { 1: 74, 2: 64, 3: 0 };

const better = (a: RoleId, b: RoleId) => (ROLES.indexOf(a) <= ROLES.indexOf(b) ? a : b);
const stepUp = (r: RoleId): RoleId => ROLES[Math.max(0, ROLES.indexOf(r) - 1)];

/**
 * What lies on the table in summer. The own club always makes an offer, whatever the season was like,
 * so a career never ends against his will. Nothing is drawn at random when the page is opened again.
 */
export function offersOf(c: Career): Offer[] {
  if (c.mode !== 'player' || !seasonOver(c)) return [];
  const tiers = nextTiers(c);
  const level = own(c);
  const trusted = contractOf(c);
  const earned: RoleId = trusted === 'starter' ? 'starter' : trusted === 'contract' ? 'rotation' : 'challenger';
  const list: Offer[] = [];
  const add = (kind: Offer['kind'], id: ClubId, role: RoleId, years: number, says: string, extra: Partial<Contract> = {}) => {
    if (list.some((o) => o.club === id)) return;
    const tier = tiers[id];
    list.push({ kind, club: id, tier, says, contract: { role, years, pay: Math.round(ROLE_PAY[role] * TIER_PAY[tier] * 100) / 100, ...extra } });
  };
  const draw = (kind: string, fits: (id: ClubId) => boolean) => {
    const clubs = CLUBS.map((x) => x.id).filter((id) => id !== c.club && id !== 'SCR' && fits(id));
    return clubs.length ? clubs[fixtureSeed(c, `offer${c.season}-${kind}`) % clubs.length] : null;
  };

  const running = c.contract.years - 1;
  if (running > 0) add('own', c.club, better(c.contract.role, earned), running, 'Dein Vertrag läuft weiter. Es bleibt, wie es war, oder es wird besser.');
  else {
    const role = remembers(c, 'treu') ? stepUp(earned) : earned;
    add('own', c.club, role, role === 'starter' ? 2 : 1,
      remembers(c, 'treu') ? 'Du hast im Winter aufgelegt. Das haben hier alle gehört.'
      : { starter: 'Wir bauen die erste Reihe um dich herum.', rotation: 'Bleib. Den Platz bekommt, wer besser trainiert.', challenger: 'Du kannst bleiben und kämpfen. Versprechen können wir nichts.' }[role]);
  }

  const tier = tiers[c.club];
  if (trusted === 'loan') {
    const id = c.season === 1 ? 'MOR' : draw('loan', (x) => tiers[x] >= tier);
    if (id) add('loan', id, 'starter', 1, 'Eine Saison Eiszeit in der ersten Reihe. Danach steht dir der Weg zurück offen.', c.club === 'SCR' ? { loan: true } : {});
  }
  if (c.club !== 'SCR') {
    add('home', 'SCR', level >= WANTED[tiers.SCR] + 4 ? 'starter' : 'rotation', 1, c.contract.loan ? 'Die Leihe ist vorbei. Dein Haken ist noch frei.' : 'Garmisch ruft an. Carsten hat die Nummer weitergegeben, sagt er.');
  }
  const heard = remembers(c, 'berater');
  const above = Math.max(1, tier - 1) as Tier;
  if (level >= WANTED[above] - (heard ? 6 : 0)) {
    const id = draw('up', (x) => tiers[x] === above);
    const role: RoleId = level >= WANTED[above] + 10 ? 'rotation' : 'challenger';
    if (id) add('up', id, heard ? stepUp(role) : role, heard ? 2 : 1, heard ? 'Wir haben im Winter gesprochen. Jetzt steht es auf Papier.' : tier === above ? 'Wir wollen den Titel. Dafür brauchen wir dich, auch wenn du von hinten kommst.' : 'Eine Liga höher. Du fängst hinten an, aber du fängst an.');
  }
  if (list.length < 4) {
    const id = draw('first', (x) => tiers[x] === tier || (tiers[x] === tier + 1 && level < WANTED[tier]));
    if (id) add('first', id, 'starter', 1, 'Bei uns spielst du oben, vom ersten Tag an.');
  }
  return list.slice(0, 4);
}

/** Overall the rival brings along: he has not been asleep either. */
function strongerRival(c: Career): Career {
  const rival = rivalOf(c);
  const level = overallOf(rival.skills);
  const by = Math.round(clamp((own(c) - level) / 2, 0, 90 - level));
  if (!by) return c;
  const { skating, shooting, passing, defence } = rival.skills;
  const skills = { skating: skating + by, shooting: shooting + by, passing: passing + by, defence: defence + by };
  return { ...c, squad: c.squad.map((p) => (p.id === rival.id ? { ...p, skills } : p)) };
}

/**
 * Signs one of the offers and opens the next season, all in one step: the save holds either the old
 * season or the new one, never something in between. Anything else than a valid offer changes nothing.
 */
export function nextSeason(c: Career, id: ClubId, long: boolean): Career {
  const offer = offersOf(c).find((o) => o.club === id);
  if (!offer) return c;
  const season = c.season + 1;
  const stays = id === c.club;
  const tiers = nextTiers(c);
  const me = christopherOf(c);
  const keep = c.memory.filter((m) => !/^(berater|treu)@/.test(m) && (stays || !m.startsWith('kapitaen@')));
  const captain = keep.some((m) => m.startsWith('kapitaen@'));
  const trust = stays
    ? 50 + (c.trust - 50) / 2 + (remembers(c, 'treu') ? 5 : 0) + (captain ? 5 : 0)
    : { starter: 60, rotation: 50, challenger: 45 }[offer.contract.role];
  const squad = [me, ...matesOf(id, c.choice, tierShift(tiers, id))];
  const clubs = leagueOf({ tiers, club: id }).filter((x) => x !== id);
  // Other opponents first every year, but the same ones whenever this summer is played again.
  const from = fixtureSeed(c, `order${season}`) % clubs.length;
  const base: Career = {
    ...c, season, long, club: id, tiers, contract: offer.contract,
    history: [...c.history, recordOf(c)], memory: keep, awards: [], decisions: {}, reports: [], goals: [],
    fixtures: schedule([id, ...clubs.slice(from), ...clubs.slice(0, from)], season, long),
    squad, lineup: firstLineup(squad, c.choice.position), goalie: squad.find((p) => p.position === 'G')!.id,
    matchday: 1, trust: Math.round(clamp(trust, 0, 100)), form: 50, fatigue: 10, sore: 0, trained: false, playing: null, signed: null,
    start: own(c), bond: !stays ? 0 : c.season === 1 ? (friends(c) ? 2 : 0) : c.bond,
  };
  const next = strongerRival(base);
  return { ...next, goals: goalsFor(next), lineup: nextLineup(next) };
}

export const leagueName = (c: Career) => LEAGUE_NAMES[c.tiers[c.club]];
