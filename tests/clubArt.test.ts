import { describe, expect, it } from 'vitest';
import { CLUBS } from '../src/career/data';
import { clubMark } from '../src/ui/clubMark';

describe('fictional club artwork', () => {
  it('only fictional clubs get a unique decorative club mark', () => {
    expect(clubMark('SCR')).toBe('');
    const marks = CLUBS.filter(c => c.id !== 'SCR').map(c => clubMark(c.id));
    expect(marks).toHaveLength(14);
    expect(new Set(marks).size).toBe(14);
    for (const mark of marks) expect(mark).toMatch(/class="club-mark".+alt="".+aria-hidden="true"/);
  });
});
