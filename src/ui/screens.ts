import { ACTIONS, ACTION_LABELS, keyName, type Action } from '../input/bindings';
import { taskList, type TaskLine } from './storyScreens';
import { coachFeedback, periodTalk, grades, playerStats } from '../sim/report';
import { PLAYER_ID } from '../sim/state';
import type { Shootout } from '../sim/shootout';
import type { MatchState } from '../sim/types';
import { breakdown, pointsLog, verdict } from '../career/overall';
import type { Report } from '../career/career';
import { starsOf, type Award } from '../career/awards';
import { fresh } from './awardScreen';
import { TURN, button, choice, entry } from './html';
import { euro } from './shopScreen';
import type { Settings } from './settings';

export const title = (money: number) => `
<div class="screen arena title">
  <p class="meta">Inoffizielles Fanprojekt · Beta</p>
  <div class="stack">
    <h1>T-SCR</h1>
    <div class="menu">
      ${entry('career', 'Mein Weg', 'Deine Karriere als Christopher. Eine Saison dauert rund eine Stunde')}
      ${entry('manager', 'Manager', 'Aufstellung, Training, Transfers')}
      ${entry('quick', 'Schnellspiel', 'Ein Spiel, du steuerst das ganze Team')}
      ${entry('shootout', 'Penaltys', 'Fünf Schützen. Du schießt und du hältst')}
      ${entry('shop', 'Shop', `Skins für Christopher. Du hast ${euro(money)} Spielgeld`)}
      ${entry('controls', 'Steuerung', 'Tasten ansehen und ändern')}
    </div>
  </div>
  <div class="foot">${TURN}<p class="fine">Figuren, Namen und Ergebnisse sind erfunden. Kein echtes Geld im Spiel.</p>${button('about', 'Über das Spiel', 'link')}</div>
</div>`;

export const about = () => `
<div class="screen solid">
  ${button('home', 'Zurück', 'link')}
  <div class="stack about">
    <h2>Über das Spiel</h2>
    <p><b>Fanprojekt.</b> T-SCR ist ein inoffizielles Fanprojekt in der Beta. Es gehört nicht zum SC Riessersee und ist weder von ihm beauftragt noch geprüft.</p>
    <p><b>Erfunden.</b> Figuren, Gespräche, Gegner, Ligen, Verträge und Ergebnisse sind frei erfunden. Mit echten Ligen, Kadern oder Gehältern hat das nichts zu tun.</p>
    <p><b>Kein echtes Geld.</b> Das Geld im Shop ist Spielgeld. Du verdienst es auf dem Eis, kaufen kann man es nicht.</p>
    <p><b>Deine Daten.</b> Spielstände und Einstellungen liegen nur in diesem Browser. Löschst du seine Daten, sind sie weg: Karrieren kannst du vorher unter Speicherstand exportieren. Das Spiel hat kein Konto und kein Tracking und sendet nichts. Wer die Seite ausliefert (GitHub Pages), verarbeitet dabei wie jeder Webserver technische Zugriffsdaten.</p>
    <p><b>Fremde Bausteine.</b> Das Spielermodell beruht auf „Mint Ice Hockey Player“ (CC0). Dazu kommen three.js und meshoptimizer (MIT) und die Schrift Barlow (OFL).</p>
    <a class="link" href="THIRD-PARTY-NOTICES.txt" target="_blank" rel="noopener">Lizenzen im Wortlaut</a>
  </div>
  <p></p>
</div>`;

const LEVELS: [string, string][] = [['leicht', 'Leicht'], ['normal', 'Normal'], ['schwer', 'Schwer']];
const levelName = (s: Settings) => LEVELS.find(([id]) => id === s.difficulty)![1];

const FORMATS: [string, string][] = [['3', '3 gegen 3'], ['5', '5 gegen 5']];
const formatField = (s: Settings, note = '') => `<div class="field"><span class="meta">Modus${note}</span>${choice('format', String(s.format), FORMATS)}
      <p class="fine">${s.format === 5 ? 'Der erweiterte Modus: volle Reihen, Abseits und Icing. Vereinfachte Spielregeln, keine Ligaordnung.' : 'Schnell und offen, ohne Abseits und Icing.'}</p></div>`;

/** Before a quick match. */
export const kickoff = (s: Settings) => `
<div class="screen arena">
  ${button('home', 'Zurück', 'link')}
  <div class="stack">
    <h2>Schnellspiel</h2>
    ${formatField(s)}
    <div class="row">
      <div class="field"><span class="meta">Spiellänge</span>${choice('pace', String(s.pace), [['2', 'Kurz'], ['3', 'Normal'], ['4', 'Lang']])}</div>
      <div class="field"><span class="meta">Gegner</span>${choice('level', s.difficulty, LEVELS)}</div>
    </div>
    ${button('drop', 'Aufs Eis')}
  </div>
  <p class="fine">Du steuerst das ganze Team.</p>
</div>`;

/** Before the first day of a manager career. */
export const office = (s: Settings) => `
<div class="screen arena">
  ${button('home', 'Zurück', 'link')}
  <div class="stack">
    <h2>Manager</h2>
    ${formatField(s, ' · für die ganze Karriere')}
    <div class="field"><span class="meta">Gegner</span>${choice('level', s.difficulty, LEVELS)}</div>
    ${button('manage', 'Loslegen')}
  </div>
  <p></p>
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
      <div class="field"><span class="meta">Spiellänge</span>${choice('pace', String(s.pace), [['2', 'Kurz'], ['3', 'Normal'], ['4', 'Lang']])}</div>
      <div class="field"><span class="meta">Gegner</span>${choice('level', s.difficulty, LEVELS)}</div>
    </div>
    ${formatField(s, ' · für die ganze Karriere')}
    ${button('create', 'Weiter')}
  </div>
  <p class="fine">Die erste Saison hat sechs Spiele und dauert bei normaler Länge rund eine Stunde. Danach geht es weiter, so lange du willst.</p>
</div>`;

export const pause = (s: Settings, kind: 'quick' | 'career' | 'practice' | 'shootout', upright = false) => `
<div class="screen solid">
  <p class="meta">Spiel angehalten</p>
  <div class="stack">
    <h2>Pause</h2>
    ${TURN}
    <div class="menu">
      ${entry('resume', 'Weiter', '')}
      ${entry('controls', 'Steuerung', '')}
      ${entry('quality', 'Grafik', s.highQuality ? 'Hoch' : 'Sparsam')}
      ${kind === 'shootout' ? '' : entry('camera', 'Kamera', s.camera === 'ice' ? 'Auf dem Eis' : upright ? 'Von oben' : 'Von der Tribüne')}
      ${entry('halo', 'Puck-Markierung', s.puckHalo ? 'An' : 'Aus')}
      ${entry('aim', 'Zielhilfe', s.aimAid ? 'An' : 'Aus')}
      ${kind === 'practice' ? '' : entry('next-level', 'Gegner', `${levelName(s)}<br>Gilt ab dem nächsten Spiel`)}
      ${entry('sound', 'Ton', s.sound ? 'An' : 'Aus')}
      ${kind === 'career' ? entry('bench', 'Bankzeit vorspulen', s.skipBench ? 'An' : 'Aus') : ''}
      ${kind === 'quick' ? entry('restart', 'Neu starten', '') : ''}
      ${kind === 'shootout' ? entry('shootout', 'Neu starten', '') : ''}
      ${kind === 'practice' ? entry('hub', 'Training beenden', '') : ''}
      ${entry('home', 'Hauptmenü', '')}
    </div>
  </div>
  <p></p>
</div>`;

export const controls = (s: Settings, waiting: Action | null) => `
<div class="screen solid">
  ${button('back', 'Zurück', 'link')}
  <div class="stack">
    <h2>Steuerung</h2>
    <p class="fine">Zum Ändern antippen, dann die neue Taste drücken. Gamepad: A Pass, X/RT Schuss, B Check und Finte, RB Sprint, Y Spieler, LB Wechsel.</p>
    <div class="keys">${ACTIONS.map(
      (a) => `<button data-action="rebind" data-value="${a}"><span>${ACTION_LABELS[a]}</span><kbd>${waiting === a ? 'Taste drücken …' : s.bindings[a].map(keyName).join(' · ') || '—'}</kbd></button>`,
    ).join('')}</div>
    ${button('defaults', 'Standard wiederherstellen', 'link')}
  </div>
  <p></p>
</div>`;

type Club = { id: string; name: string };
const periodName = (state: MatchState) => (state.period > state.config.periods ? 'Verlängerung' : `${state.period}. Drittel`);
const COUNTED: [string, string][] = [['Schüsse', 'shot'], ['Paraden', 'save'], ['Angekommene Pässe', 'passComplete'], ['Checks', 'check'], ['Strafen', 'penalty']];

function comparison(state: MatchState, opponent: Club, own: string): string {
  const count = (type: string, team: number) => state.events.filter((e) => e.type === type && e.team === team).length;
  const rows: [string, string][] = state.config.rules ? [...COUNTED, ['Abseits', 'offside']] : COUNTED;
  return `<table><tr><th></th><th>${own}</th><th>${opponent.id}</th></tr>${rows.map(([n, type]) => `<tr><td>${n}</td><td>${count(type, 0)}</td><td>${count(type, 1)}</td></tr>`).join('')}</table>`;
}

/** Between the periods: the score, what Carsten saw, what is still to do. */
export function intermission(state: MatchState, opponent: Club, tasks: TaskLine[], own = 'SCR'): string {
  const line = state.config.mode === 'player' ? periodTalk(state.events, PLAYER_ID, state.period) : '';
  const next = state.period >= state.config.periods ? 'Verlängerung' : `${state.period + 1}. Drittel`;
  return `
<div class="screen">
  <p class="meta">Pause · ${periodName(state)}</p>
  <div class="stack">
    <h2 class="score-line">${state.score[0]}<i>:</i>${state.score[1]}</h2>
    <div class="halves"><div>${line ? `<p class="quote">„${line}“</p>` : ''}${taskList(tasks)}</div>${comparison(state, opponent, own)}</div>
    ${button('resume', next)}
  </div>
  <p></p>
</div>`;
}

const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;

const stars = (state: MatchState, opponent: Club, own: string) => `<ol class="stars" aria-label="Die drei Sterne des Spiels">${starsOf(state)
  .map((s) => `<li class="${s.id === PLAYER_ID ? 'own' : ''}"><b>${s.name}</b><span>${s.team ? opponent.id : own} · ${s.why}</span></li>`).join('')}</ol>`;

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

export function final(state: MatchState, opponent: Club, career: boolean, tasks: TaskLine[], earned: Award[], report?: Report, own = 'SCR', coach = 'Carsten'): string {
  const [us, them] = state.score;
  const result = us > them ? 'Sieg' : us < them ? 'Niederlage' : 'Unentschieden';
  let body: string;
  if (state.config.mode === 'player') {
    const stats = playerStats(state.events, PLAYER_ID);
    const g = grades(stats);
    const columns: [string, number][] = [['Angriff', g.offence], ['Abwehr', g.defence], ['Teamspiel', g.teamwork], ['Disziplin', g.discipline]];
    body = `
    <p class="meta">${coach} nach dem Spiel</p>
    <ul class="feedback">${coachFeedback(stats).map((l) => `<li>${l}</li>`).join('')}</ul>
    ${taskList(tasks)}
    <div class="grades">${columns.map(([name, v]) => `<div><span class="meta">${name}</span><b>${v.toFixed(1).replace('.', ',')}</b><div class="bar"><i style="width:${v * 10}%"></i></div></div>`).join('')}</div>
    <p class="fine">Tore ${stats.goals} · Vorlagen ${stats.assists} · Plus/Minus ${stats.plusMinus} · Eiszeit ${clockText(stats.iceTime)} in ${stats.shifts} Wechseln · Checks ${stats.checks} · Strafen ${stats.penalties}</p>`;
  } else {
    body = comparison(state, opponent, own);
  }
  const rated = report ? rating(state, report) : '';
  return `
<div class="screen solid">
  <p class="meta">${own} ${us} : ${them} ${opponent.name}${state.period > state.config.periods ? ' · nach Verlängerung' : ''}</p>
  <div class="${rated ? 'debrief' : 'stack'}">
    ${rated}
    <div class="stack">
    <h2>${result}</h2>
    ${fresh(earned)}
    ${stars(state, opponent, own)}
    ${body}
    <div class="row">${career ? button('booked', 'Weiter') : button('restart', 'Nochmal') + button('home', 'Hauptmenü', 'link')}</div>
    </div>
  </div>
  <p></p>
</div>`;
}

export function shootoutEnd(s: Shootout, opponent: Club, pay: number, earned: Award[]): string {
  const [us, them] = s.match.score;
  const row = (name: string, r: boolean[]) => `<div><span class="meta">${name}</span><p class="pips large">${r.map((x) => `<i class="${x ? 'in' : 'out'}"></i>`).join('')}</p></div>`;
  return `
<div class="screen">
  <p class="meta">Penaltyschießen gegen ${opponent.name}</p>
  <div class="stack">
    <p class="meta">${s.winner === 0 ? 'Gewonnen' : 'Verloren'}</p>
    <h2 class="score-line">${us}<i>:</i>${them}</h2>
    <div class="row">${row('Du schießt', s.results[0])}${row('Du hältst', s.results[1])}</div>
    ${fresh(earned)}
    <p class="meta">Verdient ${euro(pay)}</p>
    <div class="row">${button('shootout', 'Nochmal')}${button('shop', 'Shop', 'ghost')}${button('home', 'Hauptmenü', 'link')}</div>
  </div>
  <p></p>
</div>`;
}
