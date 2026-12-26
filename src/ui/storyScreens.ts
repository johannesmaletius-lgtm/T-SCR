import { SEASON_DAYS, christopherOf, nextFixture, standings, type Career } from '../career/career';
import { club } from '../career/data';
import { overallOf, verdict } from '../career/overall';
import { after, ending, reply, rivalOf, scene, surname, tasksFor, type Line } from '../career/story';
import { taskText, type TaskId } from '../career/tasks';
import { button, screen } from './html';

const speech = (lines: Line[]) =>
  lines.map((l) => `<div class="speech"><p class="meta">${l.who}</p><p class="quote">„${l.says}“</p></div>`).join('');
const checklist = (tasks: { text: string; done?: boolean }[]) =>
  `<ul class="checklist">${tasks.map((t) => `<li class="${t.done === undefined ? '' : t.done ? 'done' : 'missed'}">${t.text}</li>`).join('')}</ul>`;
const grade = (v: number) => v.toFixed(1).replace('.', ',');
const signed = (v: number) => (v > 0 ? `+${v}` : String(v).replace('-', '−'));
const overview = () => button('hub', 'Übersicht', 'link');

const heading = (day: number, place: string) => `<p class="meta">Kapitel ${day} · ${place}</p>`;

export function chapter(c: Career): string {
  const s = scene(c);
  const options = s.options.map((o) => button('choose', `<b>${o.label}</b><span>${o.effect}</span>`, '', o.id)).join('');
  return screen('locker story', heading(c.matchday, s.place), `<h2>${s.title}</h2>${speech(s.lines)}<div class="list">${options}</div>`, overview());
}

export function briefing(c: Career, periodSeconds: number): string {
  const f = nextFixture(c)!;
  const said = reply(c);
  return screen(
    'locker story',
    heading(c.matchday, `${club(f.home).name} – ${club(f.away).name}`),
    `${said ? speech([said]) : ''}<p class="meta">Deine Aufgaben</p>${checklist(tasksFor(c).map((id) => ({ text: taskText(id, periodSeconds) })))}
    ${button('start', 'Aufs Eis')}`,
    overview(),
  );
}

export function dressingRoom(c: Career, periodSeconds: number): string {
  const r = c.reports[c.reports.length - 1];
  const day = c.reports.length;
  const duel = r.duel
    ? `<div class="duel"><div><b>${grade(r.duel[0])}</b><span class="meta">Christopher</span></div><div class="${r.duel[1] > r.duel[0] ? '' : 'behind'}"><b>${grade(r.duel[1])}</b><span class="meta">${surname(rivalOf(c))}</span></div></div>`
    : '';
  const tasks = r.tasks ? checklist(r.tasks.map((t: { id: TaskId; done: boolean }) => ({ text: taskText(t.id, periodSeconds), done: t.done }))) : '';
  const trust = r.trust === undefined ? '' : `<p class="fine">Vertrauen ${signed(r.trust)}, jetzt ${c.trust}</p>`;
  return screen(
    'locker story',
    heading(day, `Nach dem Spiel · ${r.us} : ${r.them}`),
    `${duel}${speech(after(c, r, day))}${tasks}${trust}${button('next', day >= SEASON_DAYS ? 'Ins Büro' : 'Weiter')}`,
    overview(),
  );
}

export function finale(c: Career, best: number): string {
  const e = ending(c);
  const rank = standings(c).findIndex((r) => r.club === 'SCR') + 1;
  const tasks = c.reports.flatMap((r) => r.tasks ?? []);
  const duels = c.reports.filter((r) => r.duel);
  const won = duels.filter((r) => r.duel![0] > r.duel![1]).length;
  const overall = overallOf(christopherOf(c).skills);
  const facts = [`Bester Overall bisher ${Math.floor(Math.max(best, overall))}`, `Platz ${rank}`, `Aufgaben ${tasks.filter((t) => t.done).length} von ${tasks.length}`, `Duelle gewonnen ${won} von ${duels.length}`];
  return screen(
    'arena film',
    '<p class="meta">Saisonende · Carstens Büro</p>',
    `<div class="debrief finale"><div class="verdict"><p class="meta">Overall · ${verdict(overall)}</p><p class="leap"><b>${Math.floor(overall)}</b></p><p class="fine">${facts.join(' · ')}</p></div><div class="stack"><h2>${e.title}</h2><p class="fine">${e.text}</p>${speech(e.lines)}
    <div class="row">${button('ask-reset', 'Neue Karriere')}${button('shop', 'Shop', 'ghost')}${button('table', 'Tabelle', 'link')}</div></div></div>`,
    overview(),
  );
}
