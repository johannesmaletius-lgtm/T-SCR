import type { View } from '../render/view';
import { firstShiftTask } from '../sim/report';
import { PLAYER_ID, activeSkaters, skaterById } from '../sim/state';
import type { MatchState } from '../sim/types';

export interface HudExtra {
  opponent: { id: string; name: string };
  drills?: { tasks: [string, boolean][]; tip: string }; // set during practice
}

export class Hud {
  private el: Record<string, HTMLElement> = {};

  constructor(private root: HTMLElement) {
    root.innerHTML = `
      <div class="score"><div><span>SCR</span><b data-h="home"></b> : <b data-h="away"></b><span data-h="opponent"></span></div><p class="meta" data-h="clock"></p></div>
      <button class="link pause" data-h="pause">Pause</button>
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
    this.html('opponent', extra.opponent.id);
    let tasks = extra.drills?.tasks ?? [];
    if (player && !extra.drills) {
      const done = firstShiftTask(state.events, PLAYER_ID);
      tasks = [['Pass zum Mitspieler', done.pass], ['Zurück zur Bank', done.bench], ['Sauber bleiben', done.clean && done.bench]];
    }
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
      banner = note(state.period >= state.config.periods ? 'Verlängerung' : 'Drittelpause');
    } else if (player && !me.onIce) {
      banner = note(fastForward ? 'Vorspulen …' : 'Auf der Bank', 'F oder Antippen: bis zum nächsten Wechsel vorspulen');
    } else if (player && me.leaving >= 0) {
      banner = note('Wechsel', 'Zur Bank: oben, links der Mitte');
    } else if ((state.phase === 'faceoff' || state.phase === 'drop') && myCenter) {
      banner = note('Bully', 'Pass oder Schuss, sobald der Puck fällt');
    }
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
