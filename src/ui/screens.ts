import { ACTIONS, ACTION_LABELS, type Action } from '../input/bindings';
import { coachFeedback, grades, playerStats } from '../sim/report';
import { PLAYER_ID } from '../sim/state';
import type { MatchState } from '../sim/types';
import type { Settings } from './settings';

// Buttons carry data-action (and data-value); main.ts handles them in one place.
const button = (action: string, label: string, cls = 'cta', value = '') =>
  `<button class="${cls}" data-action="${action}" data-value="${value}">${label}</button>`;

const choice = (action: string, current: string, options: [string, string][]) =>
  `<div class="choice">${options
    .map(([value, label]) => `<button data-action="${action}" data-value="${value}" aria-pressed="${value === current}">${label}</button>`)
    .join('')}</div>`;

const entry = (action: string, title: string, text: string) =>
  `<button data-action="${action}" data-value=""><b>${title}</b><span>${text}</span></button>`;

export const title = () => `
<div class="screen arena">
  <p class="meta">Inoffizieller privater Prototyp · Platzhalter-Grafik</p>
  <div class="stack">
    <h1>T-SCR</h1>
    <div class="menu">
      ${entry('career', 'Mein Weg', 'Du bist Christopher.<br>Nur ihn steuerst du.')}
      ${entry('quick', 'Schnellspiel', 'Du steuerst<br>das ganze Team.')}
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
    ${button('intro', 'Weiter')}
  </div>
  <p class="fine">Gemessen wird reine Spielzeit. Ein Wechsel dauert rund 40 Sekunden.</p>
</div>`;

export const intro = () => `
<div class="screen locker">
  <p class="meta">Carsten · Trainer</p>
  <div class="stack">
    <p class="quote">„Christopher. Heute zählt nur eins: ein sauberer Wechsel. Finde einen Mitspieler. Und komm zurück zur Bank.“</p>
    <p class="fine">Pass an einen Mitspieler, zur markierten Bank zurückfahren, keinen Spieler ohne Scheibe checken.</p>
    ${button('start', 'Aufs Eis')}
  </div>
  ${button('home', 'Zurück', 'link')}
</div>`;

export const pause = (s: Settings) => `
<div class="screen solid">
  <p class="meta">Spiel angehalten</p>
  <div class="stack">
    <h2>Pause</h2>
    <div class="menu">
      ${entry('resume', 'Weiter', '')}
      ${entry('controls', 'Steuerung', '')}
      ${entry('quality', 'Grafik', s.highQuality ? 'Hoch' : 'Sparsam')}
      ${entry('halo', 'Puck-Markierung', s.puckHalo ? 'An' : 'Aus')}
      ${entry('restart', 'Neu starten', '')}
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

export function final(state: MatchState): string {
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
    <div class="grades">${columns.map(([name, v]) => `<div><span class="meta">${name}</span><b>${v.toFixed(1)}</b><div class="bar"><i style="width:${v * 10}%"></i></div></div>`).join('')}</div>
    <p class="fine">Tore ${stats.goals} · Vorlagen ${stats.assists} · Plus/Minus ${stats.plusMinus} · Eiszeit ${clockText(stats.iceTime)} in ${stats.shifts} Wechseln · Checks ${stats.checks}</p>`;
  } else {
    const rows: [string, number, number][] = [
      ['Schüsse', count('shot', 0), count('shot', 1)],
      ['Paraden', count('save', 0), count('save', 1)],
      ['Angekommene Pässe', count('passComplete', 0), count('passComplete', 1)],
      ['Checks', count('check', 0), count('check', 1)],
    ];
    body = `<table><tr><td></td><td>SCR</td><td>NOR</td></tr>${rows.map(([n, a, b]) => `<tr><td>${n}</td><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;
  }
  return `
<div class="screen solid">
  <p class="meta">SCR ${us} : ${them} Nordtal${state.period > state.config.periods ? ' · nach Verlängerung' : ''}</p>
  <div class="stack">
    <h2>${result}</h2>
    ${body}
    <div class="row">${button('restart', 'Nochmal')}${button('home', 'Hauptmenü', 'link')}</div>
  </div>
  <p></p>
</div>`;
}
