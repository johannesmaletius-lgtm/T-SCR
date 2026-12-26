import type { Vec } from '../sim/vec';
import type { Action } from './bindings';

interface PadLike {
  axes: readonly number[];
  buttons: readonly { pressed: boolean }[];
}

// Standard mapping: A pass, B check, X/RT shoot, Y switch, LB change, RB/LT sprint.
const BUTTONS: [number, Action][] = [
  [0, 'pass'], [1, 'check'], [2, 'shoot'], [7, 'shoot'], [3, 'switch'],
  [4, 'change'], [5, 'sprint'], [6, 'sprint'], [8, 'skip'], [9, 'pause'],
  [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right'],
];
const DEADZONE = 0.18;

export function readGamepad(pad: PadLike): { actions: Action[]; stick: Vec } {
  const actions = [...new Set(BUTTONS.filter(([i]) => pad.buttons[i]?.pressed).map(([, a]) => a))];
  const x = pad.axes[0] ?? 0;
  const z = pad.axes[1] ?? 0;
  const l = Math.hypot(x, z);
  if (l < DEADZONE) return { actions, stick: { x: 0, z: 0 } };
  const scale = Math.min(1, (l - DEADZONE) / (1 - DEADZONE)) / l;
  return { actions, stick: { x: x * scale, z: z * scale } };
}
