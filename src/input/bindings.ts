export const ACTIONS = ['up', 'down', 'left', 'right', 'pass', 'shoot', 'check', 'sprint', 'switch', 'change', 'skip', 'camera', 'pause'] as const;
export type Action = (typeof ACTIONS)[number];
export type Bindings = Record<Action, string[]>; // KeyboardEvent.code values

export const ACTION_LABELS: Record<Action, string> = {
  up: 'Hoch', down: 'Runter', left: 'Links', right: 'Rechts',
  pass: 'Pass / Anfordern', shoot: 'Schuss (halten)', check: 'Check / Finte', sprint: 'Sprint',
  switch: 'Spieler wechseln', change: 'Reihenwechsel', skip: 'Vorspulen (Bank)', camera: 'Kamera wechseln', pause: 'Pause',
};

export const defaultBindings = (): Bindings => ({
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  pass: ['KeyJ'],
  shoot: ['KeyK', 'Space'],
  check: ['KeyL'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  switch: ['KeyQ'],
  change: ['KeyC'],
  skip: ['KeyF'],
  camera: ['KeyV'],
  pause: ['Escape', 'KeyP'],
});

const NAMES: Record<string, string> = {
  ArrowUp: 'Pfeil hoch', ArrowDown: 'Pfeil runter', ArrowLeft: 'Pfeil links', ArrowRight: 'Pfeil rechts',
  Space: 'Leertaste', ShiftLeft: 'Shift', ShiftRight: 'Shift rechts', Escape: 'Esc', ControlLeft: 'Strg', ControlRight: 'Strg rechts', AltLeft: 'Alt', Enter: 'Enter',
};
/** Key codes are short plain words. Their names end up in the page, so a saved setting may not bring anything else. */
const isCode = (c: unknown): c is string => typeof c === 'string' && /^[A-Za-z0-9]{1,24}$/.test(c);
export const keyName = (code: string) => (Object.hasOwn(NAMES, code) ? NAMES[code] : isCode(code) ? code.replace(/^Key|^Digit/, '') : '?');

/** The two lines at the bottom of the screen, with the keys that are really set. */
export function hintText(b: Bindings, mode: 'player' | 'team' | 'shooter' | 'keeper'): string {
  const key = (a: Action) => (b[a][0] ? keyName(b[a][0]) : '–');
  const steer = (['up', 'left', 'down', 'right'] as const).map(key);
  const run = steer.every((k) => k.length === 1) ? steer.join('') : steer.join(' ');
  if (mode === 'shooter') return `${run} Laufen · ${key('shoot')} Schuss (halten)<br>${key('check')} Finte · ${key('sprint')} Sprint · ${key('pause')} Pause`;
  if (mode === 'keeper') return `${run} Bewegen<br>${key('shoot')} Runter aufs Eis · ${key('pause')} Pause`;
  const last = mode === 'player' ? `${key('change')} Wechsel` : `${key('switch')} Spieler`;
  return `${run} Laufen · ${key('pass')} Pass · ${key('shoot')} Schuss · ${key('check')} Check, Finte<br>${key('sprint')} Sprint · ${last} · ${key('camera')} Kamera · ${key('pause')} Pause`;
}

export function rebind(bindings: Bindings, action: Action, code: string): Bindings {
  if (!isCode(code)) return bindings; // some screen keyboards send no code
  const next = {} as Bindings;
  for (const a of ACTIONS) next[a] = a === action ? [code] : bindings[a].filter((c) => c !== code);
  return next;
}

export function loadBindings(saved: string | null): Bindings {
  try {
    const data = JSON.parse(saved ?? 'null');
    // An action that came with an update keeps its default key, unless the player uses that key already.
    const used = Object.values(data ?? {}).flat();
    const fresh = defaultBindings();
    if (data) for (const a of ACTIONS) if (!(a in data)) data[a] = fresh[a].filter((c) => !used.includes(c));
    const valid = data?.pass && ACTIONS.every((a) => Array.isArray(data[a]) && data[a].length <= 4 && data[a].every(isCode));
    if (valid) return Object.fromEntries(ACTIONS.map((a) => [a, data[a]])) as Bindings;
  } catch {
    // broken storage falls through to the defaults
  }
  return defaultBindings();
}

export function actionFor(bindings: Bindings, code: string): Action | null {
  return ACTIONS.find((a) => bindings[a].includes(code)) ?? null;
}
