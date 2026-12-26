export const ACTIONS = ['up', 'down', 'left', 'right', 'pass', 'shoot', 'check', 'sprint', 'switch', 'change', 'skip', 'pause'] as const;
export type Action = (typeof ACTIONS)[number];
export type Bindings = Record<Action, string[]>; // KeyboardEvent.code values

export const ACTION_LABELS: Record<Action, string> = {
  up: 'Hoch', down: 'Runter', left: 'Links', right: 'Rechts',
  pass: 'Pass / Anfordern', shoot: 'Schuss (halten)', check: 'Check', sprint: 'Sprint',
  switch: 'Spieler wechseln', change: 'Reihenwechsel', skip: 'Vorspulen (Bank)', pause: 'Pause',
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
  pause: ['Escape', 'KeyP'],
});

export function rebind(bindings: Bindings, action: Action, code: string): Bindings {
  const next = {} as Bindings;
  for (const a of ACTIONS) next[a] = a === action ? [code] : bindings[a].filter((c) => c !== code);
  return next;
}

export function loadBindings(saved: string | null): Bindings {
  try {
    const data = JSON.parse(saved ?? 'null');
    const valid = data && ACTIONS.every((a) => Array.isArray(data[a]) && data[a].every((c: unknown) => typeof c === 'string'));
    if (valid) return data as Bindings;
  } catch {
    // broken storage falls through to the defaults
  }
  return defaultBindings();
}

export function actionFor(bindings: Bindings, code: string): Action | null {
  return ACTIONS.find((a) => bindings[a].includes(code)) ?? null;
}
