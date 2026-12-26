import type { PointEntry } from '../career/overall';
import type { View } from '../render/view';
import { nearlyOn } from '../sim/flow';
import { PLAYER_ID, activeSkaters, skaterById } from '../sim/state';
import type { MatchState } from '../sim/types';

export interface HudExtra {
  opponent: { id: string; name: string };
  tasks?: [string, boolean][]; // Carsten's tasks for this match
  rival?: string; // plays Christopher's position in the other line
  talk?: string; // Carsten in the break
  rating?: { overall: number; log: PointEntry[] }; // player career: live Overall and what it is made of
  drills?: { tasks: [string, boolean][]; tip: string }; // set during practice
}

export class Hud {
  private el: Record<string, HTMLElement> = {};
  private counted = 0; // point entries already shown
  private level = 0;

  constructor(private root: HTMLElement) {
    root.innerHTML = `
      <div class="score"><div><span>SCR</span><b data-h="home"></b> : <b data-h="away"></b><span data-h="opponent"></span></div><p class="meta" data-h="clock"></p></div>
      <button class="link pause" data-h="pause">Pause</button>
      <div class="ovr" data-h="ovr" hidden><span class="meta">Overall</span><b data-h="level"></b><div class="bar"><i data-h="progress"></i></div></div>
      <ul class="gains" data-h="gains" aria-live="polite"></ul>
      <ul class="task" data-h="task"></ul>
      <div class="energy"><span class="meta">Energie</span><div class="bar"><i data-h="energy"></i></div></div>
      <div class="banner" data-h="banner"></div>
      <p class="hint" data-h="hint"></p>
      <span class="tag" data-h="tag"></span>`;
    for (const node of root.querySelectorAll<HTMLElement>('[data-h]')) this.el[node.dataset.h!] = node;
  }

  onPause(handler: () => void) {
    this.el.pause.addEventListener('click', handler);
  }

  /** A new match starts with a clean slate. */
  reset() {
    this.counted = this.level = 0;
    this.el.gains.replaceChildren();
  }

  private rate(rating: HudExtra['rating']) {
    this.root.classList.toggle('has-ovr', !!rating);
    this.el.ovr.hidden = this.el.gains.hidden = !rating;
    if (!rating) return;
    const level = Math.floor(rating.overall);
    this.html('level', String(level));
    this.el.progress.style.width = `${Math.round((rating.overall - level) * 100)}%`;
    if (this.level && level > this.level) {
      this.el.ovr.classList.remove('up');
      void this.el.ovr.offsetWidth; // restarts the animation
      this.el.ovr.classList.add('up');
    }
    this.level = level;
    for (const { label, points } of rating.log.slice(this.counted)) {
      const item = document.createElement('li');
      item.className = points < 0 ? 'minus' : points >= 30 ? 'big' : '';
      item.innerHTML = `<b>${points < 0 ? '−' : '+'}${Math.abs(points)}</b><span>${label}</span>`;
      this.el.gains.prepend(item);
      while (this.el.gains.children.length > 4) this.el.gains.lastChild!.remove();
      setTimeout(() => item.remove(), 2800);
    }
    this.counted = rating.log.length;
  }

  private html(key: string, value: string) {
    if (this.el[key].dataset.v !== value) {
      this.el[key].dataset.v = value;
      this.el[key].innerHTML = value;
    }
  }

  update(state: MatchState, view: View, fastForward: boolean, extra: HudExtra) {
    const player = state.config.mode === 'player';
    const me = skaterById(state, state.controlledId);
    this.html('home', String(state.score[0]));
    this.html('away', String(state.score[1]));
    const left = Math.ceil(state.clock);
    const period = state.period > state.config.periods ? 'Verlängerung' : `${state.period}. Drittel`;
    this.html('clock', `${period} · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
    this.el.energy.style.width = `${Math.round(me.energy * 100)}%`;

    this.root.classList.toggle('is-player', player);
    this.root.classList.toggle('is-practice', !!extra.drills);
    this.rate(extra.rating);
    this.html('opponent', extra.opponent.id);
    const tasks = extra.drills?.tasks ?? extra.tasks ?? [];
    this.el.task.hidden = !tasks.length;
    this.html('task', tasks.map(([label, ok]) => `<li class="${ok ? 'done' : ''}">${label}</li>`).join(''));

    let banner = '';
    const note = (big: string, small = '') => `<span class="huge">${big}</span>${small ? `<span class="meta">${small}</span>` : ''}`;
    const myCenter = activeSkaters(state, 0).some((s) => s.id === me.id && s.role === 'C');
    if (extra.drills && state.phase !== 'goal') {
      banner = `<span class="tip">${extra.drills.tip}</span>`;
    } else if (state.phase === 'goal') {
      const last = [...state.events].reverse().find((e) => e.type === 'goal')!;
      const scorer = last.actor ? skaterById(state, last.actor) : null;
      banner = note('Tor', `${last.team === 0 ? 'SCR' : extra.opponent.name}${scorer ? ` · ${scorer.number} ${scorer.name}` : ''}`);
    } else if (state.phase === 'intermission') {
      banner = note(state.period >= state.config.periods ? 'Verlängerung' : 'Drittelpause') + (extra.talk ? `<span class="tip talk">Carsten: „${extra.talk}“</span>` : '');
    } else if (player && !me.onIce && nearlyOn(state)) {
      banner = note('Gleich bist du dran');
    } else if (player && !me.onIce) {
      const other = extra.rival ? `${extra.rival} spielt für dich · ` : '';
      banner = note(fastForward ? 'Bank · 8×' : 'Auf der Bank', `${other}${this.root.classList.contains('has-touch') ? 'Antippen' : 'F oder Antippen'}: ${fastForward ? 'normal zusehen' : 'vorspulen'}`);
    } else if (player && me.leaving >= 0) {
      banner = note('Wechsel', 'Zur Bank: oben, links der Mitte');
    } else if ((state.phase === 'faceoff' || state.phase === 'drop') && myCenter) {
      banner = note('Bully', 'Pass oder Schuss, sobald der Puck fällt');
    }
    this.el.banner.classList.toggle('tap', player && !me.onIce && !extra.drills);
    this.el.banner.classList.toggle('goal', state.phase === 'goal');
    this.el.banner.classList.toggle('aside', view.inCloseUp);
    this.html('banner', banner);

    this.html('hint', 'WASD Laufen · J Pass · K Schuss · L Check<br>Shift Sprint · ' + (player ? 'C Wechsel' : 'Q Spieler') + ' · Esc Pause');

    const at = view.inCloseUp ? null : view.skaterPosition(state.controlledId);
    this.el.tag.hidden = !at;
    if (at) {
      const p = view.project(at, 2.3);
      this.el.tag.style.left = `${p.x}px`;
      this.el.tag.style.top = `${p.y}px`;
      this.html('tag', me.calling > 0 ? 'Hier!' : me.id === PLAYER_ID ? 'Christopher' : `${me.number} ${me.name}`);
    }
    this.root.hidden = false;
  }
}
