import { describe, expect, it } from 'vitest';
import { GOALIE_CLIPS, MATERIAL_SLOTS, SKATER_CLIPS, checkModel, pickClip } from '../src/render/modelContract';

const good = { height: 1.85, triangles: 20808, meshes: 7, materials: [...MATERIAL_SLOTS], clips: [...SKATER_CLIPS] };

describe('model contract', () => {
  it('accepts a skater that follows it', () => {
    expect(checkModel('skater', good)).toEqual([]);
  });

  it('names what is missing or out of budget', () => {
    const problems = checkModel('skater', { height: 0.02, triangles: 90000, meshes: 64, materials: ['jersey'], clips: ['idle'] }).join(' | ');
    expect(problems).toContain('height');
    expect(problems).toContain('triangles');
    expect(problems).toContain('meshes');
    expect(problems).toContain('number');
    expect(problems).toContain('glide');
  });

  it('expects the goalie clips from a goalie', () => {
    expect(checkModel('goalie', { ...good, clips: [...GOALIE_CLIPS] })).toEqual([]);
    expect(checkModel('goalie', good).join()).toContain('butterfly');
  });

  it('falls back to a related clip while animations are incomplete', () => {
    expect(pickClip('push', ['idle', 'push'])).toBe('push');
    expect(pickClip('turnLeft', ['idle', 'glide'])).toBe('glide');
    expect(pickClip('shoot', ['idle'])).toBe('idle');
    expect(pickClip('push', [])).toBeNull();
  });
});
