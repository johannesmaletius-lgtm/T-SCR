import { GOAL_IDS, ROLES, STAGES, isOwn, placement, seasonDays, upgrade, type Career } from './career';
import { CLUBS, IDENTITIES } from './data';
import { KINDS, equip } from './office';
import { TASK_IDS } from './tasks';
import { DIFFICULTIES } from './difficulty';

export type Store = Pick<Storage, 'getItem' | 'setItem'>;
export type Loaded = { career: Career | null; problem?: string };

const key = (mode: Career['mode']) => `t-scr.career.${mode}.v1`;

export const serialize = (c: Career) => JSON.stringify(c);

const isNumber = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
// Names end up in the page, so a file may not bring markup with it.
const isText = (v: unknown) => typeof v === 'string' && v.length < 200 && !/[<>&"]/.test(v);
const isList = (v: unknown, test: (item: any) => boolean, most = 100) => Array.isArray(v) && v.length < most && v.every(test);
const isPair = (v: unknown) => isList(v, isNumber) && (v as unknown[]).length === 2;
const isCount = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;
const isTier = (v: unknown) => v === 1 || v === 2 || v === 3;

function valid(c: any): c is Career {
  const clubs = new Set<string>(CLUBS.map((x) => x.id));
  const person = (p: any) =>
    isText(p?.id) && isText(p.name) && isNumber(p.number) && isNumber(p.wage) &&
    ['C', 'W', 'D', 'G'].includes(p.position) && ['L', 'R'].includes(p.handedness) &&
    ['skating', 'shooting', 'passing', 'defence'].every((k) => isNumber(p.skills?.[k])) &&
    [p.age, p.deal, p.top, p.load].every((v) => v === undefined || (isNumber(v) && v >= 0 && v <= 100));
  const fixture = (f: any) =>
    isText(f?.id) && isNumber(f.matchday) && clubs.has(f.home) && clubs.has(f.away) &&
    (f.stage === undefined || STAGES.includes(f.stage)) &&
    (f.score === undefined || (isList(f.score, isNumber) && f.score.length === 2));
  const report = (r: any) =>
    isText(r?.fixtureId) && isNumber(r.us) && isNumber(r.them) && isList(r.feedback, isText) &&
    (r.grades === undefined || ['offence', 'defence', 'teamwork', 'discipline'].every((k) => isNumber(r.grades[k]))) &&
    (r.stats === undefined || (r.stats && Object.values(r.stats).every(isNumber))) &&
    (r.tasks === undefined || isList(r.tasks, (t) => TASK_IDS.includes(t?.id) && typeof t.done === 'boolean')) &&
    (r.duel === undefined || (isList(r.duel, isNumber) && r.duel.length === 2)) &&
    (r.overall === undefined || (isList(r.overall, isNumber) && r.overall.length === 2)) &&
    (r.auto === undefined || typeof r.auto === 'boolean') &&
    [r.trust, r.points, r.pay].every((v) => v === undefined || isNumber(v));

  const contract = (k: any) => ROLES.includes(k?.role) && isCount(k.years) && k.years >= 1 && isNumber(k.pay) && k.pay > 0 && k.pay <= 5 && (k.loan === undefined || typeof k.loan === 'boolean');
  const goal = (g: any) => GOAL_IDS.includes(g?.id) && isCount(g.n);
  const season = (h: any) =>
    isCount(h?.season) && clubs.has(h.club) && clubs.has(h.champion) && isTier(h.tier) && typeof h.long === 'boolean' && ['up', 'down', 'stay'].includes(h.move) && ROLES.includes(h.role) &&
    ['place', 'trust', 'matches', 'played', 'wins', 'goals', 'assists', 'takeaways', 'penalties'].every((k) => isCount(h[k])) &&
    [h.overall, h.passes, h.tasks, h.duels, h.aims].every(isPair) && [h.awards, h.moments, h.scenes].every((l) => isList(l, isText)) &&
    (h.cash === undefined || isNumber(h.cash)) && (h.books === undefined || (h.books && Object.entries(h.books).every(([k, v]) => KINDS.includes(k as any) && isNumber(v))));
  const office = (o: any) =>
    isNumber(o?.opening) && isList(o.books, (b) => isText(b?.id) && KINDS.includes(b.kind) && isNumber(b.amount), 400) && new Set(o.books.map((b: any) => b.id)).size === o.books.length &&
    isList(o.signed, isText) && o.scouted && typeof o.scouted === 'object' && Object.values(o.scouted).every((n) => isCount(n) && (n as number) <= 2) &&
    [o.youth, o.mentee].every((v) => v === null || isText(v)) && isCount(o.young) && Object.hasOwn(IDENTITIES, o.style) && (o.frozen === undefined || typeof o.frozen === 'boolean');

  if (c?.version !== 4 || !['player', 'manager'].includes(c.mode)) return false;
  if (!['seed', 'matchday', 'trust', 'form', 'fatigue', 'budget'].every((k) => isNumber(c[k]))) return false;
  if (!['defensive', 'balanced', 'offensive'].includes(c.tactic)) return false;
  if (!['C', 'W', 'D'].includes(c.choice?.position) || !['L', 'R'].includes(c.choice.handedness) || !isNumber(c.choice.number)) return false;
  if (!isList(c.squad, person) || !isList(c.fixtures, fixture) || !isList(c.reports, report)) return false;
  if (!c.decisions || typeof c.decisions !== 'object' || !isList(Object.values(c.decisions), isText)) return false;
  if (typeof c.trained !== 'boolean') return false;
  if (!(c.playing === null || isText(c.playing)) || !(c.signed === null || isText(c.signed))) return false;
  if (c.playingSettings !== undefined && (!c.playing || !c.playingSettings || !Number.isInteger(c.playingSettings.periodSeconds) || c.playingSettings.periodSeconds < 1 || c.playingSettings.periodSeconds > 240 || !DIFFICULTIES.includes(c.playingSettings.difficulty))) return false;

  if (!isCount(c.season) || c.season < 1 || typeof c.long !== 'boolean' || (c.format !== undefined && c.format !== 5) || !clubs.has(c.club) || !contract(c.contract)) return false;
  if (!isNumber(c.start) || !isNumber(c.bond) || Math.abs(c.bond) > 3 || !isCount(c.sore)) return false;
  if (!isList(c.goals, goal) || !isList(c.memory, isText, 1000) || !isList(c.awards, isText)) return false;
  // One record for every season before this one, in order.
  if (!isList(c.history, season, 1000) || c.history.length !== c.season - 1 || !c.history.every((h: any, i: number) => h.season === i + 1)) return false;
  if (!c.tiers || [1, 2, 3].some((t) => CLUBS.filter((x) => c.tiers[x.id] === t).length !== 5)) return false;

  // While the season runs there has to be a match to play; after it there has to be a result.
  const open = c.fixtures.some((f: any) => f.matchday === c.matchday && !f.score && isOwn(c, f));
  if (!open && (c.matchday !== seasonDays(c) + 1 || !placement(c))) return false;

  if ((c.mode === 'manager') !== (c.office !== undefined) || (c.office && !office(c.office))) return false;
  if (c.office && Math.abs(c.budget - c.office.books.reduce((sum: number, entry: { amount: number }) => sum + entry.amount, c.office.opening)) > 1e-6) return false;
  if (c.office && !c.squad.every((p: any) => [p.age, p.top, p.load].every(isNumber) && isCount(p.deal) && p.deal >= 1 && p.deal <= 3)) return false;

  const slots = c.mode === 'manager' && c.format === 5 ? 10 : 6;
  const role = new Map<string, string>(c.squad.map((p: any) => [p.id, p.position]));
  if (!Array.isArray(c.lineup) || c.lineup.length !== slots || new Set(c.lineup).size !== slots || role.size !== c.squad.length) return false;
  if (!c.lineup.every((id: string) => role.has(id) && role.get(id) !== 'G')) return false;
  if (role.get(c.goalie) !== 'G') return false;
  return c.mode !== 'player' || c.lineup.includes('h-christopher');
}

export function parseSave(text: string): Loaded {
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    return { career: null, problem: 'Das ist keine lesbare Speicherdatei.' };
  }
  try {
    if ([1, 2, 3].includes(data?.version)) data = upgrade(data);
    // Manager saves from before the desk get one; nothing they had is lost.
    if (data?.version === 4 && data.mode === 'manager') data = equip(data);
    if (valid(data)) return { career: data };
  } catch {
    // damaged in a way the upgrade could not read: same answer as below
  }
  return { career: null, problem: 'Die Datei ist kein gültiger T-SCR-Spielstand.' };
}

export function loadCareer(store: Store, mode: Career['mode']): Loaded {
  let text: string | null;
  try {
    text = store.getItem(key(mode));
  } catch {
    return { career: null };
  }
  if (text === null) return { career: null };
  const loaded = parseSave(text);
  return loaded.career && loaded.career.mode !== mode ? { career: null, problem: 'Falscher Spielstand-Typ.' } : loaded;
}

/** False when the browser will not keep it (private window, full storage). */
export function storeCareer(store: Store, c: Career): boolean {
  try {
    store.setItem(key(c.mode), serialize(c));
    return true;
  } catch {
    return false;
  }
}
