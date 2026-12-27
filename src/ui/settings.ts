import { DIFFICULTIES, type Difficulty } from '../career/difficulty';
import { defaultBindings, loadBindings, type Bindings } from '../input/bindings';
import type { Format, PlayerChoice } from '../sim/types';

export interface Settings {
  player: PlayerChoice;
  pace: number; // minutes per period
  format: Format; // of quick matches and of careers that start from now on
  highQuality: boolean;
  puckHalo: boolean;
  sound: boolean;
  skipBench: boolean; // wind time on the bench forward
  difficulty: Difficulty;
  camera: 'tv' | 'ice';
  aimAid: boolean; // pass target, shot power and corner
  bindings: Bindings;
}

const KEY = 't-scr.settings.v1';

export function parseSettings(text: string | null): Settings {
  const settings: Settings = {
    player: { position: 'W', number: 19, handedness: 'L' },
    pace: 3,
    format: 3,
    // Phones start with the lighter picture; the pause menu can change it.
    highQuality: globalThis.matchMedia?.('(pointer: coarse)').matches !== true,
    puckHalo: true,
    sound: true,
    skipBench: true,
    difficulty: 'normal',
    camera: 'tv',
    aimAid: true,
    bindings: defaultBindings(),
  };
  try {
    const saved = JSON.parse(text ?? 'null');
    if (saved) {
      const p = saved.player ?? {};
      if (['C', 'W', 'D'].includes(p.position)) settings.player.position = p.position;
      if (['L', 'R'].includes(p.handedness)) settings.player.handedness = p.handedness;
      if (Number.isInteger(p.number) && p.number >= 1 && p.number <= 99) settings.player.number = p.number;
      if ([1, 2, 3, 4].includes(saved.pace)) settings.pace = saved.pace;
      if (saved.format === 5) settings.format = 5;
      settings.highQuality = saved.highQuality !== false;
      settings.puckHalo = saved.puckHalo !== false;
      settings.sound = saved.sound !== false;
      settings.skipBench = saved.skipBench !== false;
      if (DIFFICULTIES.includes(saved.difficulty)) settings.difficulty = saved.difficulty;
      if (saved.camera === 'ice') settings.camera = 'ice';
      settings.aimAid = saved.aimAid !== false;
      settings.bindings = loadBindings(JSON.stringify(saved.bindings ?? null));
    }
  } catch {
    // unreadable: defaults
  }
  return settings;
}

export function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return parseSettings(null); // no storage (private window): defaults for this visit
  }
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // ignore: settings then last for this visit only
  }
}
