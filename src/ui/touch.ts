import type { Action } from '../input/bindings';
import type { InputBuffer } from '../input/buffer';

const BUTTONS: [Action, string][] = [['change', 'Wechsel'], ['switch', 'Spieler'], ['pass', 'Pass'], ['shoot', 'Schuss'], ['sprint', 'Sprint'], ['check', 'Check']];

export function createTouchControls(root: HTMLElement, input: InputBuffer) {
  const layer = document.createElement('div');
  layer.innerHTML = `<div class="stick touch"><i></i></div><div class="pad touch">${BUTTONS.map(([a, l]) => `<button data-t="${a}">${l}</button>`).join('')}</div>`;
  root.appendChild(layer);
  root.classList.add('has-touch');

  const stick = layer.querySelector<HTMLElement>('.stick')!;
  const knob = stick.querySelector<HTMLElement>('i')!;
  const move = (e: PointerEvent) => {
    if (!stick.hasPointerCapture(e.pointerId)) return;
    const r = stick.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
    let z = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(x, z);
    if (l > 1) {
      x /= l;
      z /= l;
    }
    knob.style.transform = `translate(${x * 40}px, ${z * 40}px)`;
    input.set('stick', [], { x, z });
  };
  const stop = () => {
    knob.style.transform = '';
    input.set('stick', [], { x: 0, z: 0 });
  };
  stick.addEventListener('pointerdown', (e) => {
    stick.setPointerCapture(e.pointerId);
    move(e);
  });
  stick.addEventListener('pointermove', move);
  stick.addEventListener('pointerup', stop);
  stick.addEventListener('pointercancel', stop);

  for (const el of layer.querySelectorAll<HTMLElement>('[data-t]')) {
    const action = el.dataset.t as Action;
    const up = () => input.release(`touch-${action}`, action);
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      input.press(`touch-${action}`, action);
    });
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
}
