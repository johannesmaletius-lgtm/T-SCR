import type { Command } from '../sim/types';
import type { Vec } from '../sim/vec';
import type { Action } from './bindings';

/** Merges keyboard, gamepad and touch into one command per simulation tick. */
export class InputBuffer {
  private sources = new Map<string, Set<Action>>();
  private sticks = new Map<string, Vec>();
  private pressed = new Set<Action>(); // latched until a tick consumes it

  held(action: Action): boolean {
    return [...this.sources.values()].some((set) => set.has(action));
  }

  press(source: string, action: Action) {
    if (!this.held(action)) this.pressed.add(action);
    const set = this.sources.get(source) ?? new Set<Action>();
    set.add(action);
    this.sources.set(source, set);
  }

  release(source: string, action: Action) {
    this.sources.get(source)?.delete(action);
  }

  /** For polled devices: replace everything the source is holding. */
  set(source: string, actions: Action[], stick: Vec) {
    const before = this.sources.get(source) ?? new Set<Action>();
    for (const action of actions) if (!this.held(action)) this.pressed.add(action);
    for (const action of before) if (!actions.includes(action)) before.delete(action);
    this.sources.set(source, new Set(actions));
    this.sticks.set(source, stick);
  }

  /** Forgets unread presses but remembers what is still physically held. */
  clearEdges() {
    this.pressed.clear();
  }

  releaseAll() {
    this.sources.clear();
    this.sticks.clear();
    this.pressed.clear();
  }

  /** Reads and clears a single edge, for buttons handled outside the simulation. */
  take(action: Action): boolean {
    return this.pressed.delete(action);
  }

  command(): Command {
    let x = Number(this.held('right')) - Number(this.held('left'));
    let z = Number(this.held('down')) - Number(this.held('up'));
    for (const stick of this.sticks.values()) {
      x += stick.x;
      z += stick.z;
    }
    const l = Math.hypot(x, z);
    if (l > 1) {
      x /= l;
      z /= l;
    }
    const command: Command = {
      move: { x, z },
      sprint: this.held('sprint'),
      pass: this.take('pass'),
      shoot: this.take('shoot') || this.held('shoot'),
      check: this.take('check'),
      change: this.take('change'),
      switch: this.take('switch'),
    };
    return command;
  }
}
