import { describe, expect, it } from 'vitest';
import { commit, matchConfig, newCareer, nextFixture, settle, startMatch, type Career } from '../src/career/career';
import { withDifficulty, type Difficulty } from '../src/career/difficulty';
import { parseSave, serialize } from '../src/career/save';
import { simulateMatch } from '../src/sim/simulate';
const SHORT = 20;
const fresh = (mode: Career['mode'], seed = 11) => newCareer(mode, seed, { position:'W', number:19, handedness:'L' });
const expected = (c: Career, seconds: number, difficulty: Difficulty) => commit(c, nextFixture(c)!.id, simulateMatch(withDifficulty(matchConfig(c, seconds), difficulty)));
const scores = (c: Career) => [c.reports[0].us, c.reports[0].them];
describe('settlement uses match difficulty', () => {
  it('uses the selected level for manager simulation and really changes results', () => {
    let differing = 0;
    for (const seed of [11,23,37,59,71]) {
      const c = fresh('manager', seed);
      const easy = settle(c, SHORT, 'leicht');
      const hard = settle(c, SHORT, 'schwer');
      expect(easy).toEqual(expected(c, SHORT, 'leicht'));
      expect(hard).toEqual(expected(c, SHORT, 'schwer'));
      if (String(scores(easy)) !== String(scores(hard))) differing++;
    }
    expect(differing).toBeGreaterThan(0);
  });
  it.each(['player','manager'] as const)('freezes pending settings even across save/reload (%s)', mode => {
    const starting = startMatch(fresh(mode), { periodSeconds: SHORT, difficulty:'schwer' });
    const reloaded = parseSave(serialize(starting)).career!;
    expect(reloaded.playingSettings).toEqual({periodSeconds:SHORT,difficulty:'schwer'});
    const after = settle(reloaded, SHORT+10, 'leicht');
    expect(after).toEqual(expected(reloaded, SHORT, 'schwer'));
    expect(after.playing).toBeNull();
    expect(after.playingSettings).toBeUndefined();
    if (mode === 'player') expect(after.reports[0]).toMatchObject({auto:true});
    else expect(after.reports[0].auto).toBeUndefined();
  });
  it('gives legacy pending matches the historical normal default', () => {
    const legacy = startMatch(fresh('player'));
    const loaded = parseSave(serialize(legacy)).career!;
    expect(settle(loaded, SHORT,'schwer')).toEqual(expected(loaded,SHORT,'normal'));
  });
  it('rejects malformed or out-of-range pending settings, without changing old saves', () => {
    const c = startMatch(fresh('player'), {periodSeconds:SHORT,difficulty:'schwer'});
    for (const playingSettings of [null,{periodSeconds:0,difficulty:'normal'},{periodSeconds:999,difficulty:'normal'},{periodSeconds:SHORT,difficulty:'SUPER'}]) {
      expect(parseSave(JSON.stringify({...c,playingSettings})).career).toBeNull();
    }
    expect(parseSave(JSON.stringify({...c,playing:null})).career).toBeNull();
  });
});
