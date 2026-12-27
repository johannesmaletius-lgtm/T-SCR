import type { Career } from './career';
import { AWARDS, type Award } from './awards';
import type { Store } from './save';
import { SKINS, skinOf } from './skins';

/** Money and skins outlive a career, so they are kept apart from it. */
export interface Profile {
  version: 1;
  money: number;
  owned: string[];
  worn: string;
  best: number; // highest Overall of any career
  awards: string[]; // paid out already
  paid: Record<string, number>; // career -> last step that was paid, so an old save file earns nothing twice
}

const KEY = 't-scr.profile.v1';
const CAREERS = 500; // remembered in `paid`

export const newProfile = (): Profile => ({ version: 1, money: 0, owned: SKINS.filter((s) => !s.price).map((s) => s.id), worn: SKINS[0].id, best: 0, awards: [], paid: {} });

export function parseProfile(text: string | null): Profile {
  const profile = newProfile();
  try {
    const saved = JSON.parse(text ?? 'null');
    if (saved?.version !== 1) return profile;
    const amount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
    profile.money = Math.floor(amount(saved.money));
    profile.best = Math.min(99, amount(saved.best));
    if (Array.isArray(saved.owned)) profile.owned = SKINS.filter((s) => !s.price || saved.owned.includes(s.id)).map((s) => s.id);
    if (Array.isArray(saved.awards)) profile.awards = AWARDS.filter((a) => saved.awards.includes(a.id)).map((a) => a.id);
    if (saved.paid && typeof saved.paid === 'object') {
      profile.paid = Object.fromEntries(Object.entries(saved.paid).filter(([k, v]) => /^\d+$/.test(k) && amount(v)).slice(-CAREERS)) as Profile['paid'];
    }
    if (profile.owned.includes(saved.worn)) profile.worn = saved.worn;
  } catch {
    // unreadable: start with an empty wallet
  }
  return profile;
}

export function loadProfile(store: Store): Profile {
  try {
    return parseProfile(store.getItem(KEY));
  } catch {
    return newProfile();
  }
}

export function storeProfile(store: Store, p: Profile): boolean {
  try {
    store.setItem(KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

export const earn = (p: Profile, money: number, overall: number): Profile => ({
  ...p, money: p.money + money, best: Math.max(p.best, overall),
});

/** Steps of a career in order: every match and, after the last one, the goals of the season. */
export const payStep = (season: number, match: number | 'goals') => season * 100 + (match === 'goals' ? 99 : match);

/** Pays one step of a career once, even if the same step comes back with an older save file. */
export function payOnce(p: Profile, career: number, step: number, money: number, overall: number): Profile {
  if ((p.paid[career] ?? 0) >= step) return p;
  return { ...earn(p, money, overall), paid: { ...p.paid, [career]: step } };
}

/** Anchor the known career position without crediting its old match reports again. */
export function rememberCareer(p: Profile, c: Pick<Career, 'mode' | 'seed' | 'season' | 'reports'>): Profile {
  if (c.mode !== 'player') return p;
  const step = c.reports.length ? payStep(c.season, c.reports.length) : c.season > 1 ? payStep(c.season - 1, 'goals') : 0;
  return step ? payOnce(p, c.seed, step, 0, 0) : p;
}

/** Pays the awards that are new. Known or unknown ones change nothing. */
export function grant(p: Profile, ids: string[]): { profile: Profile; fresh: Award[] } {
  const fresh = AWARDS.filter((a) => ids.includes(a.id) && !p.awards.includes(a.id));
  if (!fresh.length) return { profile: p, fresh };
  const awards = AWARDS.filter((a) => p.awards.includes(a.id) || fresh.includes(a)).map((a) => a.id);
  return { profile: { ...p, awards, money: p.money + fresh.reduce((sum, a) => sum + a.money, 0) }, fresh };
}

/** Buying puts the skin on at once. Too expensive or already owned: nothing changes. */
export function buy(p: Profile, id: string): Profile {
  const skin = SKINS.find((s) => s.id === id);
  if (!skin || p.owned.includes(id) || p.money < skin.price) return p;
  return { ...p, money: p.money - skin.price, owned: [...p.owned, id], worn: id };
}

export const wear = (p: Profile, id: string): Profile => (p.owned.includes(id) ? { ...p, worn: skinOf(id).id } : p);
