import { SEASON_DAYS, upgrade, type Career } from './career';
import { CLUBS } from './data';
import { TASK_IDS } from './tasks';
import { DIFFICULTIES } from './difficulty';

export type Store = Pick<Storage, 'getItem' | 'setItem'>;
export type Loaded = { career: Career | null; problem?: string };

const key = (mode: Career['mode']) => `t-scr.career.${mode}.v1`;

export const serialize = (c: Career) => JSON.stringify(c);

const isNumber = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
// Names end up in the page, so a file may not bring markup with it.
const isText = (v: unknown) => typeof v === 'string' && v.length < 200 && !/[<>&"]/.test(v);
const isList = (v: unknown, test: (item: any) => boolean) => Array.isArray(v) && v.length < 100 && v.every(test);

function valid(c: any): c is Career {
  const clubs = new Set<string>(CLUBS.map((x) => x.id));
  const person = (p: any) =>
    isText(p?.id) && isText(p.name) && isNumber(p.number) && isNumber(p.wage) &&
    ['C', 'W', 'D', 'G'].includes(p.position) && ['L', 'R'].includes(p.handedness) &&
    ['skating', 'shooting', 'passing', 'defence'].every((k) => isNumber(p.skills?.[k]));
  const fixture = (f: any) =>
    isText(f?.id) && isNumber(f.matchday) && clubs.has(f.home) && clubs.has(f.away) &&
    (f.stage === undefined || ['qualifier', 'semi', 'third', 'relegation', 'final'].includes(f.stage)) &&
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

  if (c?.version !== 3 || !['player', 'manager'].includes(c.mode)) return false;
  if (!['seed', 'matchday', 'trust', 'form', 'fatigue', 'budget'].every((k) => isNumber(c[k]))) return false;
  if (!['defensive', 'balanced', 'offensive'].includes(c.tactic)) return false;
  if (!['C', 'W', 'D'].includes(c.choice?.position) || !['L', 'R'].includes(c.choice.handedness) || !isNumber(c.choice.number)) return false;
  if (!isList(c.squad, person) || !isList(c.fixtures, fixture) || !isList(c.reports, report)) return false;
  if (!c.decisions || typeof c.decisions !== 'object' || !isList(Object.values(c.decisions), isText)) return false;
  if (typeof c.trained !== 'boolean') return false;
  if (!(c.playing === null || isText(c.playing)) || !(c.signed === null || isText(c.signed))) return false;
  if (c.playingSettings !== undefined && (!c.playing || !c.playingSettings || !Number.isInteger(c.playingSettings.periodSeconds) || c.playingSettings.periodSeconds < 1 || c.playingSettings.periodSeconds > 240 || !DIFFICULTIES.includes(c.playingSettings.difficulty))) return false;

  // While the season runs there has to be a match to play.
  const open = c.fixtures.some((f: any) => f.matchday === c.matchday && !f.score && (f.home === 'SCR' || f.away === 'SCR'));
  if (!open && c.matchday !== SEASON_DAYS + 1) return false;

  const role = new Map<string, string>(c.squad.map((p: any) => [p.id, p.position]));
  if (!Array.isArray(c.lineup) || c.lineup.length !== 6 || new Set(c.lineup).size !== 6) return false;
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
    if (data?.version === 1 || data?.version === 2) data = upgrade(data);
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
