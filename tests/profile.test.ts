import { describe, expect, it } from 'vitest';
import { buy, earn, loadProfile, newProfile, parseProfile, storeProfile, wear } from '../src/career/profile';
import { SKINS } from '../src/career/skins';

const rich = () => earn(newProfile(), 10_000, 61.5);

describe('shop', () => {
  it('has the club kit and ten skins to buy', () => {
    expect(SKINS[0].price).toBe(0);
    expect(SKINS.filter(s=>s.price > 0)).toHaveLength(10);
    expect(SKINS.filter(s=>!s.price)).toHaveLength(11);
    expect(new Set(SKINS.map((s) => s.id)).size).toBe(21);
    expect(new Set(SKINS.map((s) => s.kit.jersey)).size).toBe(21);
  });

  it('takes the money once and puts the skin on', () => {
    const p = buy(rich(), 'zitrone');
    expect(p.money).toBe(10_000 - SKINS.find((s) => s.id === 'zitrone')!.price);
    expect(p.worn).toBe('zitrone');
    expect(buy(p, 'zitrone')).toBe(p);
  });

  it('refuses what is too expensive or unknown', () => {
    const p = rich();
    expect(buy(p, 'gold')).toBe(p);
    expect(buy(p, 'nope')).toBe(p);
    expect(wear(p, 'gold')).toBe(p);
  });

  it('changes between owned skins', () => {
    expect(wear(buy(rich(), 'minze'), 'heim').worn).toBe('heim');
  });
});

describe('profile', () => {
  it('survives a reload', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    const p = buy(rich(), 'minze');
    storeProfile(store, p);
    expect(loadProfile(store)).toEqual(p);
  });

  it('keeps the best Overall', () => {
    expect(earn(rich(), 5, 50).best).toBe(61.5);
  });

  it.each([null, 'x', '{}', '{"version":1,"money":"9","owned":"gold","worn":"gold","best":null}'])('starts empty with %s', (text) => {
    expect(parseProfile(text)).toEqual(newProfile());
  });
});
