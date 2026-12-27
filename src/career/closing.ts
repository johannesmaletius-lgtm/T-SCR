import { clamp } from '../sim/vec';
import type { Role, Skills } from '../sim/types';
import { fixtureSeed, placement, schedule, type Career } from './career';
import { seasonOver } from './chapters';
import { CLUBS, SURNAMES, type SquadPlayer, type Tier } from './data';
import { KINDS, YEARS, YOUTH_WAGE, book, incomeOf, needs, officeGoals, rating, rotate, teamRating, wageFor, wageOf, type Booking, type Kind, type Step } from './office';
import { aims, nextTiers, recordOf } from './seasons';

/** The manager's summer: the books are closed, contracts end, boys grow up, and the next season starts. */

const PRIZE = [30_000, 22_000, 16_000, 12_000, 10_000];
const PRIZE_LEAGUE: Record<Tier, number> = { 1: 1.4, 2: 1, 3: 0.8 };
const GOAL = 5_000;
const FALL = 15_000;
/** Nobody starts a season with less: the board pays the difference, and does not forget it. */
export const FLOOR = 20_000;
const LAST_AGE = 36; // after a season at this age a contract is not renewed

/** What is settled once the season is over. Always derived, booked together with the step into the next season. */
export function settlement(c: Career): Booking[] {
  if (c.mode !== 'manager' || !seasonOver(c)) return [];
  const tier = c.tiers[c.club];
  const done = aims(c).filter((a) => a.done).length;
  const list: Booking[] = [
    { id: 'prize', kind: 'prize', amount: Math.round(PRIZE[placement(c)!.place - 1] * PRIZE_LEAGUE[tier]) },
    { id: 'goals', kind: 'goals', amount: done * GOAL },
    { id: 'grant', kind: 'grant', amount: c.trust * 100 },
    { id: 'fall', kind: 'fall', amount: nextTiers(c)[c.club] > tier ? FALL : 0 },
  ];
  const cash = list.reduce((sum, b) => sum + b.amount, c.budget);
  return [...list, { id: 'cover', kind: 'cover' as const, amount: Math.max(0, FLOOR - cash) }].filter((b) => b.amount);
}

export const cashAfter = (c: Career) => settlement(c).reduce((sum, b) => sum + b.amount, c.budget);

/** The books of the season by kind, the settlement included once the season is over. */
export function account(c: Career): Partial<Record<Kind, number>> {
  const sums: Partial<Record<Kind, number>> = {};
  for (const b of [...(c.office?.books ?? []), ...settlement(c)]) sums[b.kind] = (sums[b.kind] ?? 0) + b.amount;
  return Object.fromEntries(KINDS.filter((k) => sums[k]).map((k) => [k, sums[k]]));
}

/* contracts that end */

/** Contracts that end this summer; whoever is too old stops playing. */
export const expiring = (c: Career) => c.squad.filter((p) => (p.deal ?? 1) <= 1);
export const retires = (p: SquadPlayer) => (p.age ?? 0) >= LAST_AGE;

/** What a player wants for staying: paid for what he can do now, and a little more in a higher league. */
export function demand(c: Career, p: SquadPlayer, years: number) {
  const change = c.tiers[c.club] - nextTiers(c)[c.club];
  const wage = wageFor(wageOf(rating(p)) * (1 + change * 0.1), years);
  return { wage, bonus: wage * 2 };
}

/** Player id -> years; 0 or nothing lets him go. */
export type Renewals = Record<string, number>;

/** The part of the wages that prizes and grants can carry on top of what a match brings. */
const FRAME = 1.2;

/** A sensible start for the page: the best stay for two years, as long as a season can pay them and somebody else is left for their position. */
export function proposal(c: Career): Renewals {
  const wanted = needs(c);
  const out: Renewals = {};
  const count: Record<Role, number> = { C: 0, W: 0, D: 0, G: 0 };
  for (const p of c.squad) if ((p.deal ?? 1) > 1) count[p.position]++;
  for (const p of expiring(c).filter((x) => !retires(x)).sort((a, b) => rating(b) - rating(a))) {
    const { after, wages, income } = plan(c, { ...out, [p.id]: 2 });
    const needed = count[p.position] < wanted[p.position];
    out[p.id] = after >= 0 && (needed || wages <= income * FRAME) ? 2 : 0;
    if (out[p.id]) count[p.position]++;
  }
  return out;
}

/** What the chosen renewals cost, before anything is signed. */
export function plan(c: Career, renewals: Renewals) {
  const cash = cashAfter(c);
  const signed = expiring(c).filter((p) => !retires(p) && YEARS.some((y) => y === renewals[p.id]));
  const bonus = signed.reduce((sum, p) => sum + demand(c, p, renewals[p.id]).bonus, 0);
  const stay = c.squad.filter((p) => (p.deal ?? 1) > 1);
  const keep = [...stay, ...signed];
  const wanted = needs(c);
  // Free second-team replacements still have wages; the summer preview must include them.
  const missing = (Object.keys(wanted) as Role[]).reduce((sum, role) => sum + Math.max(0, wanted[role] - keep.filter(p => p.position === role).length), 0);
  const wages = signed.reduce((sum, p) => sum + demand(c, p, renewals[p.id]).wage, 0) + stay.reduce((sum, p) => sum + p.wage, 0) + missing * YOUTH_WAGE;
  return { cash, bonus, wages, income: incomeOf(c, nextTiers(c)[c.club]), after: cash - bonus, squad: keep.length + missing, problem: bonus > cash ? 'So viel Handgeld ist nicht in der Kasse.' : undefined };
}

/** A year older: the young get better, the old slower. */
function older(p: SquadPlayer): SquadPlayer {
  const age = (p.age ?? 26) + 1;
  const by = age <= 23 ? Math.min(1.5, Math.max(0, (p.top ?? 99) - rating(p))) : age >= 35 ? -3 : age >= 32 ? -1.5 : 0;
  const v = (x: number) => clamp(x + by, 20, 99);
  const skills: Skills = { skating: v(p.skills.skating), shooting: v(p.skills.shooting), passing: v(p.skills.passing), defence: v(p.skills.defence) };
  return { ...p, age, skills, load: 10, top: by < 0 ? Math.max(rating({ skills }), (p.top ?? 99) + by) : p.top };
}

/** Whoever is missing comes from the club's own second team, so both lines can always be filled. */
function fillUp(c: Career): Career {
  const squad = [...c.squad];
  const wanted = needs(c);
  let n = 0;
  for (const role of Object.keys(wanted) as Role[]) {
    while (squad.filter((p) => p.position === role).length < wanted[role]) {
      n++;
      const level = 53 - c.tiers[c.club] * 2;
      let number = 41 + n;
      while (squad.some((p) => p.number === number)) number++;
      squad.push({
        id: `x${c.season}-${n}`, name: `${'BDFHKMRT'[n % 8]}. ${SURNAMES[(fixtureSeed(c, 'names') + c.season * 11 + 20 + n) % SURNAMES.length]}`, number, handedness: n % 3 ? 'L' : 'R',
        skills: { skating: level, shooting: level, passing: level, defence: level }, position: role, wage: YOUTH_WAGE, age: 19, deal: 1, top: level + 10, load: 10,
      });
    }
  }
  return { ...c, squad };
}

/**
 * Closes the books and opens the next season in one step: the save holds either the old season or the
 * new one. A plan that cannot be paid changes nothing; letting everybody go is always possible.
 */
export function nextOffice(c: Career, renewals: Renewals, long: boolean): Step {
  if (c.mode !== 'manager' || !c.office || !seasonOver(c)) return { career: c, problem: 'Die Saison läuft noch.' };
  const { after, problem } = plan(c, renewals);
  if (problem) return { career: c, problem };
  const signed = expiring(c).filter((p) => !retires(p) && YEARS.some((y) => y === renewals[p.id]));
  const squad = c.squad.flatMap((p): SquadPlayer[] => {
    if (signed.includes(p)) return [older({ ...p, wage: demand(c, p, renewals[p.id]).wage, deal: renewals[p.id] })];
    return (p.deal ?? 1) > 1 ? [older({ ...p, deal: p.deal! - 1 })] : [];
  });
  const season = c.season + 1;
  const tiers = nextTiers(c);
  const clubs = CLUBS.map((x) => x.id).filter((id) => tiers[id] === tiers[c.club] && id !== c.club);
  const from = fixtureSeed(c, `order${season}`) % clubs.length;
  const covered = settlement(c).some((b) => b.kind === 'cover');
  const goals = aims(c);
  const done = goals.filter((a) => a.done).length;
  const here = new Set(squad.map((p) => p.id));
  const opening = cashAfter(c);
  let next: Career = {
    ...c, season, long, tiers, squad, history: [...c.history, recordOf(c)], awards: [], decisions: {}, reports: [], goals: [],
    fixtures: schedule([c.club, ...clubs.slice(from), ...clubs.slice(0, from)], season, long),
    matchday: 1, form: 50, fatigue: 10, trained: false, playing: null, signed: null, budget: opening,
    trust: Math.round(clamp(50 + (c.trust - 50) / 2 + done * 5 - (goals.length - done) * 3 - (covered ? 10 : 0), 10, 100)),
    office: {
      ...c.office, opening, books: [], signed: [], youth: null, young: 0, frozen: covered, mentee: c.office.mentee && here.has(c.office.mentee) ? c.office.mentee : null,
      // Reports about people who are gone are thrown away.
      scouted: Object.fromEntries(Object.entries(c.office.scouted).filter(([id]) => here.has(id))),
    },
  };
  next = fillUp(next);
  for (const p of signed) next = book(next, `bonus-${p.id}`, 'bonus', -demand(c, p, renewals[p.id]).bonus);
  if (next.budget !== after) throw new Error('the plan and the books disagree');
  next = rotate(next);
  return { career: { ...next, start: teamRating(next), goals: officeGoals(next) } };
}

