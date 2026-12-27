const WINDOW = 90; // frames looked at together
const SLOW = 1 / 40; // seconds
const STEPS = [1, 0.82, 0.68, 0.56]; // of the resolution

/**
 * Draws fewer pixels on a device that cannot keep up. It only ever goes down, so the picture never
 * jumps back and forth; changing the graphics setting starts again.
 */
export class Pace {
  private step = 0;
  private frames = 0;
  private slow = 0;

  reset() {
    this.step = this.frames = this.slow = 0;
  }

  /** One drawn frame. Returns true when the resolution should change. */
  frame(dt: number): boolean {
    if (dt <= 0 || this.step === STEPS.length - 1) return false;
    this.frames++;
    if (dt > SLOW) this.slow++;
    if (this.frames < WINDOW) return false;
    // One hiccup is no reason; most frames have to be late.
    const late = this.slow > WINDOW * 0.6;
    this.frames = this.slow = 0;
    if (late) this.step++;
    return late;
  }

  /** Pixels per CSS pixel. Never so few that the numbers on the jerseys blur away. */
  ratio(full: number): number {
    return Math.min(full, Math.max(0.7, full * STEPS[this.step]));
  }
}
