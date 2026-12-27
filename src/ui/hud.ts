import type { PointEntry } from '../career/overall';
import { edgeMark } from '../render/camera';
import type { View } from '../render/view';
import type { TaskLine } from './storyScreens';
import { nearlyOn } from '../sim/flow';
import { PLAYER_ID, skaterById } from '../sim/state';
import { ROUNDS } from '../sim/shootout';
import { standsOffside } from '../sim/rules';
import { faceoffTaker } from '../sim/stoppage';
import type { MatchState } from '../sim/types';

const COVERED = { top: 196, bottom: 210 }; // on a phone held upright: plates above, controls below

export interface HudExtra {
  own: string; // three letters
  opponent: { id: string; name: string };
  tasks: TaskLine[];
  rival?: string; // plays Christopher's position in the other line
  rating?: { overall: number; log: PointEntry[] }; // player career: live Overall and what it is made of
  caption?: { small: string; big: string } | null; // while a staged shot is on screen
  skipKey?: string;
  hint: string; // the keys that matter right now
  shootout?: { results: [boolean[], boolean[]]; turn: 0 | 1; time: number; over: boolean };
  drills?: { tasks: [string, boolean][]; tip: string }; // set during practice
}

export class Hud {
  private el: Record<string, HTMLElement> = {};
  private counted = 0; // point entries already shown
  private level = 0;

  constructor(private root: HTMLElement) {
    root.innerHTML = `
      <div class="score"><div><span data-h="own"></span><b data-h="home"></b> : <b data-h="away"></b><span data-h="opponent"></span></div><p class="meta" data-h="clock"></p><p class="pips" data-h="pips"></p><p class="power" data-h="power"></p></div>
      <div class="caption" data-h="caption"></div>
      <button class="link pause" data-h="pause">Pause</button>
      <div class="ovr" data-h="ovr" hidden><span class="meta">Overall</span><b data-h="level"></b><div class="bar"><i data-h="progress"></i></div></div>
      <ul class="gains" data-h="gains" aria-live="polite"></ul>
      <ul class="task" data-h="task"></ul>
      <div class="energy"><span class="meta">Energie</span><div class="bar"><i data-h="energy"></i></div></div>
      <div class="banner" data-h="banner"></div>
      <p class="hint" data-h="hint"></p>
      <span class="tag" data-h="tag"></span>
      <span class="away" data-h="away-puck" hidden></span>`;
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
    const duel = extra.shootout;
    this.root.classList.toggle('is-shootout', !!duel);
    this.el.pips.hidden = !duel;
    if (duel) {
      const n = Math.max(ROUNDS, duel.results[0].length, duel.results[1].length);
      const row = (r: boolean[]) => Array.from({ length: n }, (_, i) => `<i class="${r[i] === undefined ? '' : r[i] ? 'in' : 'out'}"></i>`).slice(-ROUNDS).join('');
      this.html('pips', `<span>${row(duel.results[0])}</span><span>${row(duel.results[1])}</span>`);
      const round = duel.results[duel.turn].length + 1;
      this.html('clock', round > ROUNDS ? 'Entscheidung' : `Schütze ${Math.min(round, ROUNDS)} von ${ROUNDS}`);
    }
    this.el.energy.style.width = `${Math.round(me.energy * 100)}%`;

    this.root.classList.toggle('is-staged', !!extra.caption);
    this.html('caption', extra.caption ? `<p class="meta">${extra.caption.small}</p><p class="huge">${extra.caption.big}</p><p class="meta skip">Taste oder Tippen: überspringen</p>` : '');
    const [ours, theirs] = [state.teams[0].box, state.teams[1].box];
    const box = ours && theirs ? null : ours ?? theirs;
    const open = [0, 1].map((team) => !state.skaters.find((x) => x.team === team && x.role === 'G')!.onIce);
    const risk = duel || extra.drills ? '' : open[0] ? 'Ohne Torwart' : open[1] ? 'Ihr Tor ist leer' : '';
    const back = [...state.events].reverse().find((e) => e.type === 'penaltyEnd');
    const complete = !box && !!back && state.phase === 'play' && state.time - back.time < 2;
    this.el.power.hidden = !box && !risk && !complete;
    if (risk) this.html('power', risk);
    else if (box) this.html('power', `${ours ? 'Unterzahl' : 'Überzahl'} 0:${String(Math.ceil(box.left)).padStart(2, '0')}`);
    else if (complete) this.html('power', back!.team === 0 ? 'Wieder komplett' : 'Überzahl vorbei');
    this.root.classList.toggle('is-player', player);
    this.root.classList.toggle('is-practice', !!extra.drills);
    this.rate(extra.rating);
    this.html('own', extra.own);
    this.html('opponent', extra.opponent.id);
    const tasks = extra.drills?.tasks ?? extra.tasks.map((t): [string, boolean] => [t.text, !!t.done]);
    this.el.task.hidden = !tasks.length;
    this.html('task', tasks.map(([label, ok]) => `<li class="${ok ? 'done' : ''}">${label}</li>`).join(''));

    let banner = '';
    const note = (big: string, small = '') => `<span class="huge">${big}</span>${small ? `<span class="meta">${small}</span>` : ''}`;
    const myCenter = faceoffTaker(state, 0)?.id === me.id;
    const call = [...state.events].reverse().find((e) => e.type === 'offside' || e.type === 'icing');
    const foul = [...state.events].reverse().find((e) => e.type === 'penalty');
    if (duel) {
      const result = duel.results[duel.turn].at(-1);
      if (duel.over) banner = result ? note('Tor') : note(duel.turn === 0 ? 'Kein Tor' : 'Gehalten');
      else if (duel.time < 1.8) banner = duel.turn === 0 ? note('Du schießt', 'Antäuschen, dann in die freie Ecke') : note('Du hältst', 'Mitgehen. Schuss-Taste: runter aufs Eis');
    } else if (extra.drills && state.phase !== 'goal') {
      banner = `<span class="tip">${extra.drills.tip}</span>`;
    } else if (state.phase === 'goal') {
      const last = [...state.events].reverse().find((e) => e.type === 'goal')!;
      const scorer = last.actor ? skaterById(state, last.actor) : null;
      banner = note('Tor', `${last.team === 0 ? extra.own : extra.opponent.name}${scorer ? ` · ${scorer.number} ${scorer.name}` : ''}`);
    } else if (state.phase === 'intermission') {
      banner = note(state.period >= state.config.periods ? 'Verlängerung' : 'Drittelpause');
    } else if (foul && state.phase === 'faceoff' && state.time - foul.time < 0.1) {
      const s = skaterById(state, foul.actor!);
      banner = note('Strafe', `${s.number} ${s.name} · ${foul.reason === 'behind' ? 'Check von hinten' : 'Check ohne Scheibe'}`);
    } else if (call && state.phase === 'faceoff' && state.time - call.time < 0.1) {
      const who = call.team === 0 ? extra.own : extra.opponent.name;
      banner = call.type === 'offside' ? note('Abseits', `${who} war vor dem Puck im Drittel`) : note('Icing', `${who} schoss aus der eigenen Hälfte bis hinter das Tor`);
    } else if (me.onIce && standsOffside(state, me)) {
      banner = '<span class="tip">Abseits. Zurück hinter die blaue Linie</span>';
    } else if (player && nearlyOn(state)) {
      banner = note('Gleich bist du dran');
    } else if (player && !me.onIce) {
      const boxed = ours?.id === PLAYER_ID;
      const key = this.root.classList.contains('has-touch') || !extra.skipKey ? 'Antippen' : `${extra.skipKey} oder Antippen`;
      banner = note(boxed ? 'Strafbank' : 'Auf der Bank', `${extra.rival && !boxed ? `${extra.rival} spielt für dich · ` : ''}${key}: ${fastForward ? 'normal zusehen' : 'vorspulen'}`);
    } else if (player && me.leaving >= 0) {
      banner = note('Wechsel', 'Zur Bank: oben, links der Mitte');
    } else if ((state.phase === 'faceoff' || state.phase === 'drop') && myCenter) {
      banner = state.draw.early ? note('Zu früh') : state.phase === 'drop' ? note('Jetzt') : note('Bully', 'Pass oder Schuss, wenn der Puck das Eis berührt');
    }
    this.el.banner.classList.toggle('tap', player && !me.onIce && !extra.drills);
    this.el.banner.classList.toggle('goal', state.phase === 'goal');
    this.el.banner.classList.toggle('aside', view.inCloseUp);
    this.html('banner', banner);

    this.html('hint', extra.hint);

    const at = view.inCloseUp ? null : view.skaterPosition(state.controlledId);
    this.el.tag.hidden = !at;
    if (at) {
      const p = view.project(at, 2.3);
      this.el.tag.style.left = `${p.x}px`;
      this.el.tag.style.top = `${p.y}px`;
      this.html('tag', me.calling > 0 ? 'Hier!' : me.id === PLAYER_ID ? 'Christopher' : `${me.number} ${me.name}`);
    }
    const away = view.inCloseUp || !me.onIce ? null : edgeMark(view.project(state.puck.pos, 0), window.innerWidth, window.innerHeight, view.upright && this.root.classList.contains('has-touch') ? COVERED : undefined);
    this.el['away-puck'].hidden = !away;
    if (away) this.el['away-puck'].style.transform = `translate(${away.x}px, ${away.y}px) rotate(${away.angle}rad)`;
    this.root.hidden = false;
  }
}
