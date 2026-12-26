import { defaultBindings, loadBindings, type Bindings } from '../input/bindings';
import type { PlayerChoice } from '../sim/types';
import { DEFAULT_SKIN, skinId } from '../cosmetics/skins';

export interface Settings {
  player: PlayerChoice;
  skin: string; // cosmetic only, independent from a career save
  minutes: number; // per period
  highQuality: boolean;
  puckHalo: boolean;
  sound: boolean;
  skipBench: boolean; // wind time on the bench forward
  bindings: Bindings;
}

const KEY = 't-scr.settings.v1';

export function loadSettings(): Settings {
  const settings: Settings = {
    player: { position: 'W', number: 19, handedness: 'L' },
    skin: DEFAULT_SKIN,
    minutes: 2,
    highQuality: true,
    puckHalo: true,
    sound: true,
    skipBench: true,
    bindings: defaultBindings(),
  };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (saved) {
      settings.skin = skinId(saved.skin);
      const p = saved.player ?? {};
      if (['C', 'W', 'D'].includes(p.position)) settings.player.position = p.position;
      if (['L', 'R'].includes(p.handedness)) settings.player.handedness = p.handedness;
      if (Number.isInteger(p.number) && p.number >= 1 && p.number <= 99) settings.player.number = p.number;
      if ([1, 2, 3].includes(saved.minutes)) settings.minutes = saved.minutes;
      settings.highQuality = saved.highQuality !== false;
      settings.puckHalo = saved.puckHalo !== false;
      settings.sound = saved.sound !== false;
      settings.skipBench = saved.skipBench !== false;
      settings.bindings = loadBindings(JSON.stringify(saved.bindings ?? null));
    }
  } catch {
    // no storage (private window): defaults for this visit
  }
  return settings;
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // ignore: settings then last for this visit only
  }
}
