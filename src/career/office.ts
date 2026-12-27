import { clamp } from '../sim/vec';
import type { Identity, Position, Role, Skills } from '../sim/types';
import { fixtureSeed, leagueDays, nextFixture, seasonDays, type Career, type Goal } from './career';
import { ECONOMY, FREE_AGENTS, SLOT_POSITIONS, SURNAMES, club, type Agent, type SquadPlayer, type Tier } from './data';

/**
 * The manager's desk: books, contracts, transfers, scouting, youth and rotation. Pure functions; everything that
 * is drawn follows from the seed of the career, so opening a page twice shows the same people and prices.
 */

export const KINDS = ['gate', 'win', 'wages', 'fee', 'sale', 'scout', 'bonus', 'prize', 'goals', 'grant', 'fall', 'cover'] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_NAMES: Record<Kind, string> = {
  gate: 'Zuschauer', win: 'Siegprämien', wages: 'Gehälter', fee: 'Ablösen', sale: 'Verkäufe', scout: 'Scouting', bonus: 'Handgelder',
  prize: 'Platzprämie', goals: 'Saisonziele', grant: 'Zuschuss des Vorstands', fall: 'Abstiegshilfe', cover: 'Ausgleich durch den Vorstand',
};

export interface Booking {
  id: string; // what it was for; the same thing is never booked twice in a season
  kind: Kind;
  amount: number;
}

export interface Office {
  opening: number; // money when the books were opened; opening + bookings = budget
  books: Booking[];
  signed: string[]; // came this season, so they are off the market and not for sale
  scouted: Record<string, number>; // reports per person, 0..2
  youth: string | null; // promoted this season
  mentee: string | null; // gets the extra sessions
  young: number; // matches of this season with a talent in the lineup
  style: Identity;
  frozen?: boolean; // the board paid last summer: nobody is bought this season
}

export interface Step {
  career: Career;
  problem?: string;
}
const refuse = (career: Career, problem: string): Step => ({ career, problem });

export const SCOUT_FEE = 1_500;
export const TALENT_AGE = 21; // up to here a player counts as a talent
export const YOUTH_WAGE = 400;
const GROWS_UNTIL = 23;
const FRESH = 10;
const STRANGE = 8; // skill points a skater loses out of position

export const rating = (p: { skills: Skills }) => (p.skills.skating + p.skills.shooting + p.skills.passing + p.skills.defence) / 4;
const raise = (s: Skills, by: number): Skills => ({ skating: s.skating + by, shooting: s.shooting + by, passing: s.passing + by, defence: s.defence + by });
const roll = (c: Career, word: string) => (fixtureSeed(c, word) % 1009) / 1009;
const step = (v: number, by: number) => Math.round(v / by) * by;
const euro = (v: number) => `${v.toLocaleString('de-DE')} €`;

export const wageOf = (level: number) => Math.max(YOUTH_WAGE, step(1200 * Math.exp((level - 60) * 0.067), 50));
export const valueOf = (level: number, age: number) =>
  step(30_000 * Math.exp((level - 68) * 0.11) * (age <= 22 ? 1.3 : age >= 34 ? 0.35 : age >= 31 ? 0.6 : 1), 500);

export const wageBill = (c: Career) => c.squad.reduce((sum, p) => sum + p.wage, 0);
export const matchesLeft = (c: Career) => Math.max(0, seasonDays(c) - c.matchday + 1);

/** Changes the budget and writes down why, once. */
export function book(c: Career, id: string, kind: Kind, amount: number): Career {
  if (!c.office || !amount || c.office.books.some((b) => b.id === id)) return c;
  return { ...c, budget: c.budget + amount, office: { ...c.office, books: [...c.office.books, { id, kind, amount }] } };
}

/* the people */

/** Age, contract and room to grow of everybody who was there before the desk was. */
const KNOWN: Record<string, [age: number, deal: number, top: number]> = {
  'h-christopher': [18, 3, 80], 'h-2': [29, 2, 65], 'h-3': [25, 1, 65], 'h-4': [32, 1, 62], 'h-5': [23, 2, 66], 'h-6': [27, 2, 61],
  'h-7': [30, 1, 59], 'h-8': [20, 3, 70], 'h-g': [31, 2, 63], 'f-1': [27, 2, 72], 'f-2': [30, 2, 69], 'f-3': [25, 2, 76],
  'SCR-d1': [26, 2, 63], 'SCR-d2': [28, 1, 62], 'SCR-d3': [22, 2, 67], 'SCR-d4': [33, 1, 60],
};
const known = (p: SquadPlayer) => {
  const [age, deal, top] = KNOWN[p.id] ?? [26, 2, rating(p) + 3];
  return { age, deal, top: Math.max(top, rating(p)) };
};

/** How many of each position a squad needs, so that both lines can always be filled. */
export const needs = (c: Pick<Career, 'format'>): Record<Role, number> => (c.format === 5 ? { C: 2, W: 4, D: 4, G: 1 } : { C: 2, W: 2, D: 2, G: 1 });
export const squadLimit = (c: Pick<Career, 'format'>) => (c.format === 5 ? 17 : 13);
export const lineOfSlot = (slot: number): 1 | 2 => (slot < 3 || slot === 6 || slot === 7 ? 1 : 2);

const freeNumber = (squad: SquadPlayer[], wish: number) => {
  let number = wish;
  while (squad.some((p) => p.number === number)) number = (number % 98) + 1;
  return number;
};

/** The club gets a desk: new careers at once, saves from before when they are loaded. */
export function equip(c: Career): Career {
  if (c.mode !== 'manager' || c.office) return c;
  const squad: SquadPlayer[] = c.squad.map((p) => ({ ...p, ...known(p), load: c.fatigue }));
  const lineup = [...c.lineup];
  if (c.format === 5) {
    // The second winger and defender of both lines used to be provided by the club.
    const { depth, skills } = club('SCR');
    depth.forEach((name, i) => {
      const p = { id: `SCR-d${i + 1}`, name, number: freeNumber(squad, 61 + i), handedness: 'L' as const, skills: { ...skills }, position: SLOT_POSITIONS[6 + i], wage: 600 };
      squad.push({ ...p, handedness: p.number % 3 === 0 ? 'R' : 'L', ...known(p), load: c.fatigue });
      lineup.push(p.id);
    });
  }
  const next: Career = {
    ...c, squad, lineup,
    office: { opening: c.budget, books: [], signed: c.signed ? [c.signed] : [], scouted: {}, youth: null, mentee: null, young: 0, style: club('SCR').identity },
  };
  return { ...next, start: teamRating(next), goals: officeGoals(next) };
}

const TRAITS = ['skating', 'shooting', 'passing', 'defence'] as const;

/** Somebody the career has not met yet; the id decides who it is. */
function person(c: Career, id: string, index: number, position: Role, level: number, age: number, top: number): SquadPlayer {
  const skills = raise({ skating: 0, shooting: 0, passing: 0, defence: 0 }, level);
  if (position !== 'G') {
    const best = TRAITS[fixtureSeed(c, `${id}-trait`) % 4];
    for (const key of TRAITS) skills[key] += key === best ? 6 : -2;
  }
  const surname = SURNAMES[(fixtureSeed(c, 'names') + c.season * 11 + index) % SURNAMES.length];
  return {
    id, name: `${'ABCDEFGHJKLMNPRSTVW'[fixtureSeed(c, `${id}-initial`) % 19]}. ${surname}`,
    number: 31 + (fixtureSeed(c, `${id}-number`) % 60), handedness: fixtureSeed(c, `${id}-hand`) % 3 ? 'L' : 'R',
    skills, position, wage: YOUTH_WAGE, age, deal: 2, top: Math.max(level, top), load: FRESH,
  };
}

const LEVEL: Record<Tier, number> = { 1: 69, 2: 62, 3: 56 };

/** Who can be signed this season. What they ask for follows their name, not always what they can do. */
export function marketOf(c: Career): Agent[] {
  if (!c.office) return [];
  const first: Agent[] = c.season === 1 ? FREE_AGENTS.map((a) => ({ ...a, skills: { ...a.skills }, ...known(a), load: FRESH })) : [];
  const wanted: Role[] = [...(c.season === 1 ? [] : (['C', 'W', 'D'] as const)), 'W', 'D', 'G', ...(c.format === 5 ? (['W', 'D'] as const) : [])];
  const others = wanted.map((position, i): Agent => {
    const id = `a${c.season}-${i + 1}`;
    const level = Math.round(LEVEL[c.tiers[c.club]] - 6 + roll(c, `${id}-level`) * 15);
    const age = 19 + Math.floor(roll(c, `${id}-age`) * 16);
    const top = age <= GROWS_UNTIL ? level + 4 + Math.round(roll(c, `${id}-top`) * 12) : age < 31 ? level + 3 : level;
    const name = level + Math.round(roll(c, `${id}-name`) * 10 - 5);
    return { ...person(c, id, i, position, level, age, Math.min(88, top)), wage: wageOf(name), fee: valueOf(name, age) };
  });
  return [...first, ...others].filter((a) => !c.office!.signed.includes(a.id) && !c.squad.some((p) => p.id === a.id));
}

/** Two boys from the own youth; one of them may come up every season. */
export function youthOf(c: Career): SquadPlayer[] {
  if (!c.office || c.office.youth) return [];
  return [1, 2].map((i) => {
    const id = `y${c.season}-${i}`;
    const position = (['W', 'D', 'C', 'W', 'D', 'C', 'G'] as const)[(fixtureSeed(c, `${id}-place`) + i) % 7];
    return { ...person(c, id, 8 + i, position, 48 + Math.round(roll(c, `${id}-level`) * 7), 17 + (fixtureSeed(c, `${id}-age`) % 2), 62 + Math.round(roll(c, `${id}-top`) * 22)), deal: 3 };
  });
}

/** Somebody on the market, in the youth or in the own squad. */
export const find = (c: Career, id: string): SquadPlayer | Agent | undefined => [...c.squad, ...marketOf(c), ...youthOf(c)].find((p) => p.id === id);

/* scouting */

const SPAN = [7, 3, 0.5];
const mine = (c: Career, id: string) => c.squad.some((p) => p.id === id);
export const reportsOn = (c: Career, id: string) => c.office?.scouted[id] ?? 0;

/** What the scout believes: the truth is always inside, but not in the middle. Every report narrows it. */
export function range(c: Career, p: SquadPlayer, what: 'now' | 'top'): [number, number] {
  const truth = what === 'now' ? rating(p) : (p.top ?? rating(p));
  if (what === 'now' && mine(c, p.id)) return [Math.round(truth), Math.round(truth)];
  let [low, high] = [20, 99];
  for (let n = 0; n <= Math.max(reportsOn(c, p.id), mine(c, p.id) ? 1 : 0); n++) {
    const guess = truth + (roll(c, `${p.id}-${what}${n}`) - 0.5) * SPAN[n];
    [low, high] = [Math.max(low, Math.floor(guess - SPAN[n])), Math.min(high, Math.ceil(guess + SPAN[n]))];
  }
  return [low, high];
}

/** His best side, once somebody has watched him. */
export const traitOf = (c: Career, p: SquadPlayer): keyof Skills | null =>
  p.position === 'G' || (!mine(c, p.id) && !reportsOn(c, p.id)) ? null : [...TRAITS].sort((a, b) => p.skills[b] - p.skills[a])[0];

export function scout(c: Career, id: string): Step {
  const seen = reportsOn(c, id);
  if (!c.office || c.playing || mine(c, id) || !find(c, id)) return refuse(c, 'Hier gibt es nichts zu beobachten.');
  if (seen >= 2) return refuse(c, 'Mehr ist von der Tribüne aus nicht zu sehen.');
  if (c.budget < SCOUT_FEE) return refuse(c, 'Das Geld reicht nicht für die Fahrt des Scouts.');
  const next = book(c, `scout-${id}-${seen + 1}`, 'scout', -SCOUT_FEE);
  return { career: { ...next, office: { ...next.office!, scouted: { ...next.office!.scouted, [id]: seen + 1 } } } };
}

/* contracts and transfers */

export const YEARS = [1, 2, 3] as const;
/** Whoever signs for longer takes a little less, and stays on the books for longer. */
const LENGTH: Record<number, number> = { 1: 1.1, 2: 1, 3: 0.94 };
export const wageFor = (wage: number, years: number) => Math.max(YOUTH_WAGE, step(wage * (LENGTH[years] ?? 1), 50));

/** The market closes with the last match of the regular season. */
export const marketOpen = (c: Career) => c.matchday <= leagueDays(c) && !c.playing;

/** What a signature would mean, before anybody signs. */
export function offerFor(c: Career, id: string, years: number) {
  const agent = marketOf(c).find((a) => a.id === id);
  if (!agent) return null;
  const wage = wageFor(agent.wage, years);
  const problem = !marketOpen(c) ? 'Der Transfermarkt ist bis zum Sommer geschlossen.'
    : c.office!.frozen ? 'Der Vorstand hat im Sommer ausgeglichen. Diese Saison kauft der Verein niemanden.'
    : c.squad.length >= squadLimit(c) ? `Der Kader ist mit ${squadLimit(c)} Spielern voll. Verkauf zuerst jemanden.`
    : c.budget < agent.fee ? `Das Budget reicht nicht für ${agent.name}.` : undefined;
  return { agent, wage, years, fee: agent.fee, untilSummer: wage * matchesLeft(c), after: c.budget - agent.fee, problem };
}

const join = (c: Career, p: SquadPlayer): Career => ({ ...c, squad: [...c.squad, { ...p, number: freeNumber(c.squad, p.number) }] });

export function sign(c: Career, id: string, years = 2): Step {
  const offer = YEARS.some((y) => y === years) ? offerFor(c, id, years) : null;
  if (!offer) return refuse(c, 'Spieler nicht verfügbar.');
  if (offer.problem) return refuse(c, offer.problem);
  const { fee, ...player } = offer.agent;
  const next = book(join(c, { ...player, wage: offer.wage, deal: years }), `fee-${id}`, 'fee', -fee);
  return { career: { ...next, office: { ...next.office!, signed: [...next.office!.signed, id] } } };
}

/** One of the two boys comes up; the club pays nothing but his small wage. */
export function promote(c: Career, id: string): Step {
  const boy = youthOf(c).find((p) => p.id === id);
  if (!boy || c.playing) return refuse(c, 'Dieses Jahr kommt keiner mehr hoch.');
  if (c.squad.length >= squadLimit(c)) return refuse(c, `Der Kader ist mit ${squadLimit(c)} Spielern voll. Verkauf zuerst jemanden.`);
  const next = join(c, boy);
  return { career: { ...next, office: { ...next.office!, youth: id, mentee: next.office!.mentee ?? id } } };
}

/** What another club pays today. Half of what he is worth, less in the last year of a contract. */
export const saleOf = (p: SquadPlayer) => step(valueOf(rating(p), p.age ?? 26) * ((p.deal ?? 1) > 1 ? 0.5 : 0.25), 500);

export function whyNotSell(c: Career, id: string): string | undefined {
  const p = c.squad.find((x) => x.id === id);
  if (!p || !c.office) return 'Spieler nicht im Kader.';
  if (!marketOpen(c)) return 'Der Transfermarkt ist bis zum Sommer geschlossen.';
  if (c.office.signed.includes(id) || c.office.youth === id) return 'Er ist gerade erst gekommen.';
  if (c.squad.filter((x) => x.position === p.position).length <= needs(c)[p.position]) return 'Ohne ihn fehlt jemand auf dieser Position.';
}

export function sell(c: Career, id: string): Step {
  const problem = whyNotSell(c, id);
  if (problem) return refuse(c, problem);
  const p = c.squad.find((x) => x.id === id)!;
  const next = book({ ...c, squad: c.squad.filter((x) => x !== p) }, `sale-${id}`, 'sale', saleOf(p));
  return { career: tidy({ ...next, office: { ...next.office!, mentee: next.office!.mentee === id ? null : next.office!.mentee } }) };
}

/** The one who gets the extra sessions; a second click takes them away again. */
export function mentor(c: Career, id: string): Career {
  const p = c.squad.find((x) => x.id === id);
  if (!c.office || !p || (p.age ?? 99) > GROWS_UNTIL) return c;
  return { ...c, office: { ...c.office, mentee: c.office.mentee === id ? null : id } };
}
export const canGrow = (p: SquadPlayer) => (p.age ?? 99) <= GROWS_UNTIL;

/* the lineup */

/** Skill points that form, tired legs and a strange position add or take on the day. */
export function onForm(c: Career, p: SquadPlayer, slot?: number): number {
  const strange = slot !== undefined && slot >= 0 && p.position !== SLOT_POSITIONS[slot];
  return (c.form - 50) / 10 - (p.load ?? c.fatigue) / 8 - (strange ? STRANGE : 0);
}
export const today = (c: Career, p: SquadPlayer, slot?: number) => Math.round(clamp(rating(p) + onForm(c, p, slot), 20, 99));

/** Fills empty places: first with the right position, then with whoever is left. Nobody plays twice. */
function tidy(c: Career, from: string[] = c.lineup): Career {
  const skaters = c.squad.filter((p) => p.position !== 'G').sort((a, b) => today(c, b) - today(c, a));
  const lineup = from.map((id, i) => (skaters.some((p) => p.id === id) && from.indexOf(id) === i ? id : ''));
  for (const strict of [true, false]) {
    lineup.forEach((id, slot) => {
      if (id) return;
      lineup[slot] = skaters.find((p) => !lineup.includes(p.id) && (!strict || p.position === SLOT_POSITIONS[slot]))?.id ?? '';
    });
  }
  const keepers = c.squad.filter((p) => p.position === 'G').sort((a, b) => today(c, b) - today(c, a));
  const goalie = keepers.some((p) => p.id === c.goalie) ? c.goalie : keepers[0].id;
  return { ...c, lineup, goalie, fatigue: tiredness({ ...c, lineup }) };
}

/** The best legs of today, the better ones in the first line. */
export function rotate(c: Career): Career {
  if (!c.office || c.playing) return c;
  // Slots of the first line come first, so tidy hands them the strongest.
  const next = tidy(c, c.lineup.map(() => ''));
  const lineup = [...next.lineup];
  for (const role of ['W', 'D'] as Position[]) {
    const slots = lineup.map((_, i) => i).filter((i) => SLOT_POSITIONS[i] === role).sort((a, b) => lineOfSlot(a) - lineOfSlot(b) || a - b);
    const order = slots.map((i) => next.lineup[i]).sort((a, b) => today(c, c.squad.find((p) => p.id === b)!) - today(c, c.squad.find((p) => p.id === a)!));
    slots.forEach((slot, i) => (lineup[slot] = order[i]));
  }
  const goalie = c.squad.filter((p) => p.position === 'G').sort((a, b) => today(c, b) - today(c, a))[0].id;
  return { ...next, lineup, goalie };
}

export const chooseGoalie = (c: Career, id: string): Career => (c.squad.some((p) => p.id === id && p.position === 'G') ? { ...c, goalie: id } : c);

export const tiredness = (c: Career) => Math.round(c.lineup.reduce((sum, id) => sum + (c.squad.find((p) => p.id === id)?.load ?? c.fatigue), 0) / c.lineup.length);

/** Strength on paper: three parts skaters, one part goalie. */
export function teamRating(c: Career, how: (p: SquadPlayer, slot?: number) => number = rating): number {
  const at = (id: string) => c.squad.find((p) => p.id === id)!;
  const skaters = c.lineup.reduce((sum, id, slot) => sum + how(at(id), slot), 0) / c.lineup.length;
  return Math.round((skaters * 3 + how(at(c.goalie))) / 4);
}

/* a matchday */

const lift = (p: SquadPlayer, by: number): SquadPlayer => {
  const room = Math.max(0, (p.top ?? 99) - rating(p));
  return by > 0 && room ? { ...p, skills: raise(p.skills, Math.min(by, room)) } : p;
};

/** What spectators pay for one match. */
const gateOf = (c: Career, tier: Tier, atHome: boolean) => Math.round((atHome ? ECONOMY.homeGate : ECONOMY.awayShare) * ECONOMY.league[tier]) + (c.format === 5 ? ECONOMY.full : 0);
/** What a match brings on average, if every second one is won. */
export const incomeOf = (c: Career, tier = c.tiers[c.club]) => step((gateOf(c, tier, true) + gateOf(c, tier, false) + ECONOMY.winBonus) / 2, 100);

/** Load, growth and money after a match. `c` still holds the lineup that played. */
export function afterMatch(c: Career, matchday: number, atHome: boolean, won: boolean): { career: Career; news: string[] } {
  const office = c.office!;
  const playing = new Set([...c.lineup, c.goalie]);
  const pace = 6 / seasonDays(c); // a long season does not make better players than a short one
  const news: string[] = [];
  const squad = c.squad.map((p) => {
    const slot = c.lineup.indexOf(p.id);
    const load = Math.round(clamp((p.load ?? c.fatigue) + (slot >= 0 ? (lineOfSlot(slot) === 1 ? 16 : 12) : p.id === c.goalie ? 6 : -22), 0, 100));
    const grown = canGrow(p) ? lift(p, ((playing.has(p.id) ? 0.5 : 0.15) + (office.mentee === p.id ? 0.5 : 0)) * pace) : p;
    if (Math.floor(rating(grown)) > Math.floor(rating(p))) news.push(`${p.name} wird besser: Stärke ${Math.floor(rating(grown))}.`);
    return { ...grown, load };
  });
  const gate = gateOf(c, c.tiers[c.club], atHome);
  const wages = wageBill(c);
  const young = squad.some((p) => playing.has(p.id) && (p.age ?? 99) <= TALENT_AGE);
  let next: Career = { ...c, squad, office: { ...office, young: office.young + (young ? 1 : 0) } };
  next = book(next, `gate-${matchday}`, 'gate', gate);
  if (won) next = book(next, `win-${matchday}`, 'win', ECONOMY.winBonus);
  next = book(next, `wages-${matchday}`, 'wages', -wages);
  const tired = squad.filter((p) => c.lineup.includes(p.id) && p.load >= 60).map((p) => p.name);
  if (tired.length) news.unshift(tired.length > 2 ? `${tired.length} Spieler sind müde. Gib einigen eine Pause.` : `${tired.join(' und ')} ${tired.length > 1 ? 'sind' : 'ist'} müde. Zeit für die Bank.`);
  const income = gate + (won ? ECONOMY.winBonus : 0);
  return {
    career: { ...next, fatigue: tiredness(next) },
    news: [`${won ? 'Sieg' : 'Niederlage'}. Einnahmen ${euro(income)}, Gehälter ${euro(wages)}.`, ...news],
  };
}

/** One session for everybody. Nobody gets better than he can be. */
export function trainSquad(c: Career, focus: keyof Skills | 'recovery'): Career {
  const squad = c.squad.map((p) => {
    const load = clamp((p.load ?? c.fatigue) + (focus === 'recovery' ? -35 : 9), 0, 100);
    if (focus === 'recovery' || rating(p) >= (p.top ?? 99)) return { ...p, load };
    return { ...p, load, skills: { ...p.skills, [focus]: Math.min(99, p.skills[focus] + 1) } };
  });
  const next: Career = { ...c, trained: true, squad, form: focus === 'recovery' ? Math.min(100, c.form + 4) : c.form };
  return { ...next, fatigue: tiredness(next) };
}

/* what the board asks for */

/** The place a club of this league and this name is expected to reach. */
export function teamGoal(c: Career): Goal['id'] {
  const tier = c.tiers[c.club];
  const home = club(c.club).tier;
  return tier < home ? 'stay' : tier > home ? 'final' : tier === 1 ? 'semi' : tier === 2 ? 'podium' : 'final';
}

export const officeGoals = (c: Career): Goal[] => [{ id: teamGoal(c), n: 0 }, { id: 'cash', n: 20_000 }, { id: 'young', n: Math.round(seasonDays(c) * 0.6) }];

export const opponentRating = (c: Career): number | null => {
  const f = nextFixture(c);
  if (!f) return null;
  const id = f.home === c.club ? f.away : f.home;
  const { skills, goalie } = club(id);
  return Math.round((rating({ skills }) * 3 + goalie) / 4 + (club(id).tier - c.tiers[id]) * 5);
};
