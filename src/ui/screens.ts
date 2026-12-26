import { ACTIONS, ACTION_LABELS, type Action } from '../input/bindings';
import { coachFeedback, grades, playerStats } from '../sim/report';
import { PLAYER_ID } from '../sim/state';
import type { MatchState } from '../sim/types';
import { breakdown, pointsLog, verdict } from '../career/overall';
import type { Report } from '../career/career';
import { button, choice, entry } from './html';
import { euro } from './shopScreen';
import type { Settings } from './settings';

export const title = (money: number) => `
<div class="screen arena">
  <p class="meta">Inoffizieller privater Prototyp · Platzhalter-Grafik</p>
  <div class="stack">
    <h1>T-SCR</h1>
    <div class="menu">
      ${entry('career', 'Mein Weg', 'Du bist Christopher.<br>Nur ihn steuerst du.')}
      ${entry('manager', 'Manager', 'Aufstellung, Training,<br>Transfers.')}
      ${entry('quick', 'Schnellspiel', 'Du steuerst<br>das ganze Team.')}
      ${entry('shop', 'Shop', `Skins für Christopher.<br>Du hast ${euro(money)}.`)}
      ${entry('controls', 'Steuerung', 'Tasten ansehen<br>und ändern')}
    </div>
  </div>
  <p class="fine">Testformat: 3 gegen 3 plus Torwart. Alle Namen und Ergebnisse sind erfunden.</p>
</div>`;

export const setup = (s: Settings) => `
<div class="screen arena">
  ${button('home', 'Zurück', 'link')}
  <div class="stack">
    <h2>Christopher</h2>
    <p class="meta">August · Vorbereitung · Garmisch</p>
    <div class="field"><span class="meta">Position</span>${choice('position', s.player.position, [['C', 'Center'], ['W', 'Flügel'], ['D', 'Verteidiger']])}</div>
    <div class="row">
      <label class="field"><span class="meta">Nummer</span><input class="number" data-input="number" type="number" min="1" max="99" value="${s.player.number}"></label>
      <div class="field"><span class="meta">Schusshand</span>${choice('hand', s.player.handedness, [['L', 'Links'], ['R', 'Rechts']])}</div>
      <div class="field"><span class="meta">Minuten je Drittel</span>${choice('minutes', String(s.minutes), [['1', '1'], ['2', '2'], ['3', '3']])}</div>
    </div>
    ${button('create', 'Weiter')}
  </div>
  <p class="fine">Gemessen wird reine Spielzeit. Erste Reihe: lange Wechsel. Zweite Reihe: kurze.</p>
</div>`;

export const pause = (s: Settings, kind: 'quick' | 'career' | 'practice') => `
<div class="screen solid">
  <p class="meta">Spiel angehalten</p>
  <div class="stack">
    <h2>Pause</h2>
    <div class="menu">
      ${entry('resume', 'Weiter', '')}
      ${entry('controls', 'Steuerung', '')}
      ${entry('quality', 'Grafik', s.highQuality ? 'Hoch' : 'Sparsam')}
      ${entry('halo', 'Puck-Markierung', s.puckHalo ? 'An' : 'Aus')}
      ${entry('sound', 'Ton', s.sound ? 'An' : 'Aus')}
      ${kind === 'career' ? entry('bench', 'Bankzeit vorspulen', s.skipBench ? 'An' : 'Aus') : ''}
      ${kind === 'quick' ? entry('restart', 'Neu starten', '') : ''}
      ${kind === 'practice' ? entry('hub', 'Training beenden', '') : ''}
      ${entry('home', 'Hauptmenü', '')}
    </div>
  </div>
  <p></p>
</div>`;

const keyName = (code: string) =>
  code.replace(/^Key|^Digit/, '').replace('Arrow', 'Pfeil ').replace('Space', 'Leertaste').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'Shift rechts').replace('Escape', 'Esc');

export const controls = (s: Settings, waiting: Action | null) => `
<div class="screen solid">
  ${button('back', 'Zurück', 'link')}
  <div class="stack">
    <h2>Steuerung</h2>
    <p class="fine">Zum Ändern antippen, dann die neue Taste drücken. Gamepad: A Pass, X/RT Schuss, B Check, RB Sprint, Y Spieler, LB Wechsel.</p>
    <div class="keys">${ACTIONS.map(
      (a) => `<button data-action="rebind" data-value="${a}"><span>${ACTION_LABELS[a]}</span><kbd>${waiting === a ? 'Taste drücken …' : s.bindings[a].map(keyName).join(' · ') || '—'}</kbd></button>`,
    ).join('')}</div>
    ${button('defaults', 'Standard wiederherstellen', 'link')}
  </div>
  <p></p>
</div>`;

const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;

/** Overall before and after, what it was made of and what it paid. */
function rating(state: MatchState, r: Report): string {
  if (!r.overall) return '';
  const [before, after] = r.overall.map(Math.floor);
  const rows = breakdown(pointsLog(state.events));
  const sign = (v: number) => `${v < 0 ? '−' : '+'}${Math.abs(v)}`;
  return `<div class="verdict">
    <p class="meta">Overall · ${verdict(r.overall[1])}</p>
    <p class="leap">${before === after ? '' : `<span>${before}</span>`}<b>${after}</b></p>
    <div class="bar"><i style="width:${Math.round((r.overall[1] - after) * 100)}%"></i></div>
    <ul class="points">${rows.map((x) => `<li class="${x.points < 0 ? 'minus' : ''}"><span>${x.count > 1 ? `${x.count} × ` : ''}${x.label}</span><b>${sign(x.points)}</b></li>`).join('')}</ul>
    <p class="payday"><span class="meta">Verdient</span><b>${euro(r.pay ?? 0)}</b></p>
  </div>`;
}

export function final(state: MatchState, opponent: { id: string; name: string }, career: boolean, report?: Report): string {
  const [us, them] = state.score;
  const result = us > them ? 'Sieg' : us < them ? 'Niederlage' : 'Unentschieden';
  const count = (type: string, team: number) => state.events.filter((e) => e.type === type && e.team === team).length;
  let body: string;
  if (state.config.mode === 'player') {
    const stats = playerStats(state.events, PLAYER_ID);
    const g = grades(stats);
    const columns: [string, number][] = [['Angriff', g.offence], ['Abwehr', g.defence], ['Teamspiel', g.teamwork], ['Disziplin', g.discipline]];
    body = `
    <p class="meta">Carsten nach dem Spiel</p>
    <ul class="feedback">${coachFeedback(stats).map((l) => `<li>${l}</li>`).join('')}</ul>
    <div class="grades">${columns.map(([name, v]) => `<div><span class="meta">${name}</span><b>${v.toFixed(1).replace('.', ',')}</b><div class="bar"><i style="width:${v * 10}%"></i></div></div>`).join('')}</div>
    <p class="fine">Tore ${stats.goals} · Vorlagen ${stats.assists} · Plus/Minus ${stats.plusMinus} · Eiszeit ${clockText(stats.iceTime)} in ${stats.shifts} Wechseln · Checks ${stats.checks}</p>`;
  } else {
    const rows: [string, number, number][] = [
      ['Schüsse', count('shot', 0), count('shot', 1)],
      ['Paraden', count('save', 0), count('save', 1)],
      ['Angekommene Pässe', count('passComplete', 0), count('passComplete', 1)],
      ['Checks', count('check', 0), count('check', 1)],
    ];
    body = `<table><tr><td></td><td>SCR</td><td>${opponent.id}</td></tr>${rows.map(([n, a, b]) => `<tr><td>${n}</td><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;
  }
  const rated = report ? rating(state, report) : '';
  return `
<div class="screen solid">
  <p class="meta">SCR ${us} : ${them} ${opponent.name}${state.period > state.config.periods ? ' · nach Verlängerung' : ''}</p>
  <div class="${rated ? 'debrief' : 'stack'}">
    ${rated}
    <div class="stack">
    <h2>${result}</h2>
    ${body}
    <div class="row">${career ? button('booked', 'Weiter') : button('restart', 'Nochmal') + button('home', 'Hauptmenü', 'link')}</div>
    </div>
  </div>
  <p></p>
</div>`;
}
