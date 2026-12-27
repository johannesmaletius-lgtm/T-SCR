import type { Award } from '../career/awards';
import { fresh } from './awardScreen';
import { STAGE_NAMES, christopherOf, nextFixture, opponentOf, type Career } from '../career/career';
import { IDENTITIES, club, type Club } from '../career/data';
import { overallOf, verdict } from '../career/overall';
import { seasonOver } from '../career/chapters';
import { lineOf, reactions, rivalOf, surname, tasksFor, type Ending, type Line, type Review, type Scene } from '../career/story';
import { taskText } from '../career/tasks';
import { closing } from './seasonScreens';
import { dayName, stats } from './careerScreens';
import { TURN, button, screen } from './html';

export interface TaskLine {
  text: string;
  done?: boolean; // left out before the match
}

const speech = (lines: Line[]) =>
  lines.map((l) => `<div class="speech"><p class="meta">${l.who}</p><p class="quote">„${l.says}“</p></div>`).join('');
export const taskList = (tasks: TaskLine[]) =>
  tasks.length ? `<ul class="tasks">${tasks.map((t) => `<li class="${t.done ? 'done' : ''}">${t.text}</li>`).join('')}</ul>` : '';
const grade = (v: number) => v.toFixed(1).replace('.', ',');
const signed = (v: number) => (v < 0 ? `−${-v}` : `+${v}`);

export const scene = (s: Scene) =>
  screen(s.place.startsWith('Videoraum') ? 'locker scene career-photo career-video' : s.place.startsWith('Mannschaftsbus') ? 'arena scene career-photo career-bus' : s.arena ? 'arena scene' : 'locker scene', `<p class="meta">${s.place}</p>`, `<h2>${s.title}</h2>
    ${s.told ? `<p class="told">${s.told}</p>` : ''}
    ${speech(s.lines)}
    <div class="paths">${s.options.map((o) => button('decide', `<b>${o.label}</b><span>${o.hint}</span>`, '', o.id)).join('')}</div>`, button('hub', 'Übersicht', 'link'));

export const aftermath = (after: string, changes: string[]) =>
  screen('locker scene', '<p></p>', `<p class="quote">${after}</p>
    <p class="meta">${changes.join(' · ')}</p>
    ${button('brief', 'Weiter')}`);

/** How the opponent plays and what helps against it. */
export const playStyle = (foe: Club) => `<p class="fine"><b>${IDENTITIES[foe.identity].name}.</b> ${IDENTITIES[foe.identity].answer}.</p>`;

export function brief(c: Career, periodSeconds: number): string {
  const f = nextFixture(c)!;
  const foe = club(opponentOf(c));
  return screen('arena scene', `<p class="meta">${dayName(c, f)} · ${f.home === c.club ? (c.club === 'SCR' ? 'Heimspiel in Garmisch' : 'Heimspiel') : `Auswärts in ${foe.name}`}</p>`, `<h2>${foe.name}</h2>
    <p class="meta">${foe.motto}</p>
    <p class="quote">„${foe.scouting}“</p>
    ${playStyle(foe)}
    <div class="field"><span class="meta">Deine Aufgaben · ${lineOf(c) === 1 ? 'Erste' : 'Zweite'} Reihe</span>${taskList(tasksFor(c).map((id) => ({ text: taskText(id, periodSeconds) })))}</div>
    ${TURN}
    ${button('start', 'Aufs Eis')}`, button('hub', 'Zurück', 'link'));
}

/** After every match: the comparison with the rival and what both have to say. */
export function dressingRoom(c: Career): string {
  const day = c.reports.length;
  const r = c.reports[day - 1];
  const duel = r.duel
    ? `<div class="duel"><div class="${r.duel[0] < r.duel[1] ? 'behind' : ''}"><b>${grade(r.duel[0])}</b><span class="meta">Christopher</span></div><div class="${r.duel[1] < r.duel[0] ? 'behind' : ''}"><b>${grade(r.duel[1])}</b><span class="meta">${surname(rivalOf(c))}</span></div></div>`
    : r.auto ? '<p class="fine notice">Automatisch gewertet. Das Ergebnis zählt für die Mannschaft, Aufgaben, Noten und Geld gibt es dafür nicht.</p>' : '';
  return screen('locker scene', `<p class="meta">Kabine · Nach dem Spiel · ${r.us} : ${r.them}</p>`, `${duel}
    ${speech(reactions(c, r, day))}
    ${r.trust === undefined ? '' : `<p class="meta">Vertrauen ${signed(r.trust)} · jetzt ${c.trust}</p>`}
    ${button('next', 'Weiter')}`, button('hub', 'Übersicht', 'link'));
}

export const ending = (e: Ending, hall: boolean, earned: Award[]) =>
  screen(e.id === 'champion' ? 'arena scene career-photo career-promotion' : /Abstieg|Abgestiegen/.test(e.place) ? 'arena scene career-photo career-relegation' : hall ? 'scene' : 'arena scene', `<p class="meta">Saisonende · ${e.place}</p>`, `<h1 class="end">${e.title}</h1>
    <p class="meta">${e.contract}</p>
    ${speech(e.lines)}
    <p class="told">${e.coda}</p>
    ${fresh(earned)}
    ${button('review', 'Saisonrückblick')}`);

export function review(c: Career, r: Review, best: number, moments: string[] = []): string {
  const overall = overallOf(christopherOf(c).skills);
  const of = ([n, all]: [number, number]) => (all ? `${n}/${all}` : '–');
  const rows = c.reports.map((x) => {
    const f = c.fixtures.find((y) => y.id === x.fixtureId)!;
    const foe = club(f.home === c.club ? f.away : f.home).name;
    return `<tr class="${x === r.best ? 'own' : ''}"><td>${f.stage ? STAGE_NAMES[f.stage] : `Spieltag ${f.matchday}`} · ${foe}</td><td>${x.us} : ${x.them}${x.overtime ? ' n. V.' : ''}${x.auto ? '<br><span class="meta">automatisch gewertet</span>' : ''}</td></tr>`;
  }).join('');
  return screen('solid', button('ending', 'Zurück', 'link'), `<div class="debrief"><div class="verdict"><p class="meta">Overall · ${verdict(overall)}</p><p class="leap"><b>${Math.floor(overall)}</b></p><p class="fine">Dein bester bisher: ${Math.floor(Math.max(best, overall))}</p></div><div class="stack"><h2>Deine Saison</h2>
    ${stats([[c.reports.some(x => !x.auto && x.overall === undefined) ? 'Nachweisbar selbst gespielt' : 'Selbst gespielt', `${r.played} von ${c.reports.length}`], ['Tore', r.goals], ['Vorlagen', r.assists], ['Passquote', r.played ? `${r.passing} %` : '–'], ['Scheiben erobert', r.takeaways], ['Strafen', r.penalties], ['Aufgaben', of(r.tasks)], [`Duelle gegen ${surname(rivalOf(c))}`, of(r.duels)]])}
    ${c.reports.some(x => !x.auto && x.overall === undefined) ? '<p class="fine">Alte Berichte enthalten nicht immer einen Nachweis, ob du selbst gespielt hast. Die alten Statistiken bleiben erhalten, zählen aber nicht für die Anzahl selbst gespielter Partien.</p>' : ''}
    ${seasonOver(c) ? closing(c, moments) : ''}
    <table>${rows}</table>
    ${r.best ? '<p class="fine">Blau: dein bestes Spiel nach Noten.</p>' : ''}
    <div class="row">${button('summer', 'In den Sommer')}${button('shop', 'Shop', 'ghost')}${button('home', 'Hauptmenü', 'link')}</div></div></div>`,
    `<div class="row">${button('table', 'Tabelle', 'link')}${button('history', 'Karriere', 'link')}${button('data', 'Speicherstand', 'link')}</div>`);
}
