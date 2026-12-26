import { LEAGUE_DAYS, SEASON_DAYS, STAGE_NAMES, nextFixture, opponentOf, placement, standings, type Career, type Fixture, type Focus } from '../career/career';
import { FREE_AGENTS, LINE_POSITIONS, club, type SquadPlayer } from '../career/data';
import { taskNames } from '../career/objectives';
import type { Ending, Review, Scene } from '../career/story';
import { button, choice, screen } from './html';

const euro = (v: number) => `${v.toLocaleString('de-DE')} €`;
const rating = (p: SquadPlayer) => Math.round((p.skills.skating + p.skills.shooting + p.skills.passing + p.skills.defence) / 4);
const roles = { C: 'Center', W: 'Flügel', D: 'Verteidiger', G: 'Torwart' };
const back = () => button('hub', 'Zurück', 'link');
const stats = (items: [string, string | number][]) =>
  `<dl class="stats">${items.map(([name, v]) => `<div><dt class="meta">${name}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

const dayName = (f: Fixture) => (f.stage ? STAGE_NAMES[f.stage] : `Spieltag ${f.matchday} von ${LEAGUE_DAYS}`);

const fixtureText = (c: Career) => {
  const f = nextFixture(c)!;
  return `${club(f.home).name} – ${club(f.away).name}`;
};

function lastReport(c: Career): string {
  const r = c.reports[c.reports.length - 1];
  if (!r) return '';
  return `<p class="meta">Zuletzt ${r.us} : ${r.them}${r.overtime ? ' n. V.' : ''}</p>
    <ul class="feedback">${r.feedback.slice(0, 2).map((l) => `<li>${l}</li>`).join('')}</ul>`;
}

/** Six marks for six matches: won, lost, still to come. */
function progress(c: Career): string {
  const marks = Array.from({ length: SEASON_DAYS }, (_, i) => {
    const r = c.reports[i];
    const state = r ? (r.us > r.them ? 'won' : 'lost') : i === c.reports.length ? 'next' : '';
    return `<li class="${state}"><span>${r ? `${r.us}:${r.them}` : i < LEAGUE_DAYS ? i + 1 : i === LEAGUE_DAYS ? 'HF' : 'F'}</span></li>`;
  });
  return `<ol class="season" aria-label="Saisonverlauf">${marks.join('')}</ol>`;
}

export function hub(c: Career, notice: string): string {
  const player = c.mode === 'player';
  const over = c.matchday > SEASON_DAYS;
  const top = `<p class="meta">SC Riessersee · ${over ? 'Saison beendet' : dayName(nextFixture(c)!)}</p>`;
  const note = notice ? `<p class="fine notice">${notice}</p>` : '';
  const links = `<div class="row">${player ? button('drills', 'Übung', 'link') : ''}${button('table', 'Tabelle', 'link')}${button('data', 'Speicherstand', 'link')}${button('home', 'Hauptmenü', 'link')}</div>`;

  let main: string;
  if (over) {
    const end = placement(c);
    main = `<h2>${end?.relegated ? 'Abgestiegen' : end?.place === 1 ? 'Meister' : `Platz ${end?.place}`}</h2><p class="fine">Die Saison ist gespielt.</p>${lastReport(c)}
      ${button('ask-reset', 'Neue Karriere')}`;
  } else if (c.playing) {
    main = `<h2>Abgebrochen</h2><p class="fine">${fixtureText(c)} wurde verlassen. Das Spiel wird per Simulation gewertet, damit es sich nicht wiederholen lässt.</p>
      ${button('settle', 'Spiel werten')}`;
  } else if (player) {
    main = `<h2>Meine<br>Karriere</h2>
      <p class="meta">${fixtureText(c)}</p>
      ${progress(c)}
      <div class="row">${button('play', 'Zum Spiel')}${button('training', c.trained ? 'Trainiert' : 'Ins Training', 'ghost')}</div>
      ${stats([['Form', c.form], ['Trainervertrauen', c.trust], ['Energie', 100 - c.fatigue], ['Reihe', c.lineup.indexOf('h-christopher') < 3 ? 1 : 2]])}
      ${lastReport(c)}`;
  } else {
    const tile = (id: string, slot: number) => {
      const p = c.squad.find((x) => x.id === id)!;
      return `<button data-action="slot" data-value="${slot}"><i>${LINE_POSITIONS[slot]}</i><b>${p.number}</b><span>${p.name}</span></button>`;
    };
    const goalie = c.squad.find((p) => p.id === c.goalie)!;
    main = `<div class="manager">
      <div class="stack">
        <h2>Manager</h2>
        <p class="meta">${fixtureText(c)} · ${club(opponentOf(c)).motto}</p>
        ${stats([['Budget', euro(c.budget)], ['Gehälter je Spieltag', euro(c.squad.reduce((s, p) => s + p.wage, 0))], ['Vorstand', c.trust], ['Energie', 100 - c.fatigue]])}
        <div class="row">${button('play', 'Spiel leiten')}${button('simulate', 'Simulieren', 'ghost')}</div>
        <div class="row">${button('training', c.trained ? 'Trainiert' : 'Training', 'link')}${button('market', 'Transfers', 'link')}</div>
        ${lastReport(c)}
      </div>
      <div class="stack panel">
        <div class="lineup">${c.lineup.map(tile).join('')}</div>
        <p class="fine">Obere Zeile: erste Reihe. Tor: ${goalie.number} ${goalie.name}. Antippen zum Tauschen.</p>
        ${choice('tactic', c.tactic, [['defensive', 'Defensiv'], ['balanced', 'Ausgewogen'], ['offensive', 'Offensiv']])}
      </div>
    </div>`;
  }
  return screen(player ? 'locker' : 'arena tight', top, note + main, links);
}

export function pick(c: Career, slot: number): string {
  const list = c.squad
    .filter((p) => p.position !== 'G')
    .map((p) => {
      const at = c.lineup.indexOf(p.id);
      const where = at < 0 ? 'Bank' : `Reihe ${at < 3 ? 1 : 2} · ${LINE_POSITIONS[at]}`;
      return button('assign', `<b>${p.number} ${p.name}</b><span>${roles[p.position]} · Stärke ${rating(p)} · ${where}</span>`, '', p.id);
    })
    .join('');
  return screen('solid', back(), `<h2>Reihe ${slot < 3 ? 1 : 2} · ${roles[LINE_POSITIONS[slot]]}</h2><div class="list">${list}</div>`);
}

const DRILLS: [Focus, string, string][] = [
  ['skating', 'Eislaufen', 'Schneller, kostet Kraft'],
  ['shooting', 'Schuss', 'Härter und genauer'],
  ['passing', 'Pass', 'Sichere Hände'],
  ['defence', 'Defensive', 'Mehr Scheiben erobern'],
  ['recovery', 'Erholung', 'Frische und Form zurück'],
];

export const training = (c: Career) =>
  screen(
    'solid',
    back(),
    `<h2>Training</h2><p class="fine">${c.trained ? 'Diese Woche ist schon trainiert.' : c.mode === 'player' ? 'Eine Einheit je Spieltag, nur für Christopher.' : 'Eine Einheit je Spieltag für die ganze Mannschaft.'}</p>
    <div class="list">${DRILLS.map(([focus, name, text]) => button('train', `<b>${name}</b><span>${text}</span>`, '', focus, c.trained)).join('')}</div>
    <p class="meta">Energie ${100 - c.fatigue}</p>`,
  );

export const market = (c: Career, problem: string) =>
  screen(
    'solid',
    back(),
    `<h2>Transfers</h2><p class="fine">Vereinslose Spieler (erfunden). Eine Verpflichtung pro Saison. Budget ${euro(c.budget)}.</p>
    ${problem ? `<p class="fine notice">${problem}</p>` : ''}
    <div class="list">${FREE_AGENTS.map((a) => {
      const mine = c.signed === a.id;
      return button('sign', `<b>${a.name}</b><span>${roles[a.position]} · Stärke ${rating(a)} · ${mine ? 'verpflichtet' : `${euro(a.fee)} + ${euro(a.wage)} je Spieltag`}</span>`, '', a.id);
    }).join('')}</div>`,
  );

export function table(c: Career): string {
  const rows = standings(c)
    .map((r, i) => `<tr class="${r.club === 'SCR' ? 'own' : ''}"><td>${i + 1}. ${club(r.club).name}</td><td>${r.played}</td><td>${r.scored}:${r.conceded}</td><td>${r.points}</td></tr>`)
    .join('');
  const own = c.fixtures
    .filter((f) => f.home === 'SCR' || f.away === 'SCR')
    .map((f) => `<tr><td>${f.stage ? `${STAGE_NAMES[f.stage]}: ` : ''}${club(f.home).name} – ${club(f.away).name}</td><td>${f.score ? `${f.score[0]} : ${f.score[1]}${f.overtime ? ' n. V.' : ''}` : '–'}</td></tr>`)
    .join('');
  return screen('solid', back(), `<h2>Tabelle</h2><table><tr><th>Verein</th><th>Sp</th><th>Tore</th><th>Pkt</th></tr>${rows}</table><p class="meta">Unsere Spiele</p><table>${own}</table>`);
}

export const data = (notice: string) =>
  screen(
    'solid',
    back(),
    `<h2>Speicherstand</h2><p class="fine">Liegt nur in diesem Browser. Spieler- und Managerkarriere sind getrennt.</p>
    ${notice ? `<p class="fine notice">${notice}</p>` : ''}
    <div class="row">${button('export', 'Exportieren')}<label class="ghost">Importieren<input type="file" data-input="import" accept=".json,application/json" hidden></label></div>
    ${button('ask-reset', 'Karriere löschen', 'link')}`,
  );

export const confirm = () =>
  screen('solid', '<p></p>', `<h2>Wirklich löschen?</h2><p class="fine">Die Karriere in diesem Browser ist danach weg. Exportiere sie vorher, wenn du sie behalten willst.</p>
    <div class="row">${button('reset', 'Löschen')}${button('home', 'Abbrechen', 'link')}</div>`);

export const broken = (problem: string) =>
  screen('solid', button('home', 'Zurück', 'link'), `<h2>Spielstand defekt</h2><p class="fine">${problem} Er bleibt unverändert, bis du entscheidest.</p>
    <div class="row">${button('export-raw', 'Datei sichern')}${button('ask-reset', 'Löschen und neu', 'link')}</div>`);

/* story */

export const scene = (s: Scene) =>
  screen(s.id === 'day2' || s.id === 'day4' ? 'arena scene' : 'locker scene', `<p class="meta">${s.place}</p>`, `<h2>${s.title}</h2>
    ${s.told ? `<p class="told">${s.told}</p>` : ''}
    <p class="quote">„${s.quote}“</p>
    <div class="paths">${s.options.map((o) => button('decide', `<b>${o.label}</b><span>${o.hint}</span>`, '', o.id)).join('')}</div>`, button('home', 'Hauptmenü', 'link'));

export const aftermath = (after: string, changes: string[]) =>
  screen('locker scene', '<p></p>', `<p class="quote">${after}</p>
    <p class="meta">${changes.join(' · ')}</p>
    ${button('brief', 'Weiter')}`);

export function brief(c: Career): string {
  const f = nextFixture(c)!;
  const foe = club(opponentOf(c));
  return screen('arena scene', `<p class="meta">${dayName(f)} · ${f.home === 'SCR' ? 'Heimspiel in Garmisch' : `Auswärts in ${foe.name}`}</p>`, `<h2>${foe.name}</h2>
    <p class="meta">${foe.motto}</p>
    <p class="quote">„${foe.scouting}“</p>
    <div class="field"><span class="meta">Deine Aufgabe</span><ul class="tasks">${taskNames(c.matchday).map((t) => `<li>${t}</li>`).join('')}</ul></div>
    ${button('start', 'Aufs Eis')}`, button('hub', 'Zurück', 'link'));
}

export const ending = (e: Ending, hall: boolean) =>
  screen(hall ? 'scene' : 'arena scene', `<p class="meta">Saisonende · ${e.place}</p>`, `<h1 class="end">${e.title}</h1>
    <p class="quote">„${e.quote}“</p>
    <p class="told">${e.coda}</p>
    ${button('review', 'Saisonrückblick')}`);

export function review(c: Career, r: Review): string {
  const day = (id: string) => c.fixtures.find((f) => f.id === id)!;
  const rows = c.reports.map((x) => {
    const f = day(x.fixtureId);
    const foe = club(f.home === 'SCR' ? f.away : f.home).name;
    return `<tr class="${x === r.best ? 'own' : ''}"><td>${f.stage ? STAGE_NAMES[f.stage] : `Spieltag ${f.matchday}`} · ${foe}</td><td>${x.us} : ${x.them}${x.overtime ? ' n. V.' : ''}</td></tr>`;
  }).join('');
  return screen('solid', button('ending', 'Zurück', 'link'), `<h2>Deine Saison</h2>
    ${stats([['Tore', r.goals], ['Vorlagen', r.assists], ['Passquote', `${r.passing} %`], ['Scheiben erobert', r.takeaways], ['Strafen', r.penalties], ['Aufgaben', `${r.tasks[0]}/${r.tasks[1]}`]])}
    <table>${rows}</table>
    ${r.best ? '<p class="fine">Blau: dein bestes Spiel nach Noten.</p>' : ''}
    <div class="row">${button('ask-reset', 'Neue Karriere')}${button('home', 'Hauptmenü', 'link')}</div>`,
    `<div class="row">${button('table', 'Tabelle', 'link')}${button('data', 'Speicherstand', 'link')}</div>`);
}

/* opening and practice */

export const opening = () =>
  screen('arena film', '<p class="meta">August · Vorbereitung</p>', `<h2>Garmisch.</h2><p class="quote">Olympia-Eissportzentrum. Das Eis ist frisch, die Ränge sind noch leer.</p>
    <div class="row">${button('locker', 'In die Kabine')}${button('hub', 'Überspringen', 'link')}</div>`);

export const locker = () =>
  screen('locker', '<p class="meta">Carsten · Trainer</p>', `<p class="quote">„Du bist also der Neue. Hier zählt nicht, was du erzählst. Zeig mir, dass du zuhören kannst.“</p>
    <p class="fine">Erst ein paar Übungen, dann dein erster Wechsel.</p>
    <div class="row">${button('drills', 'Weiter')}${button('hub', 'Überspringen', 'link')}</div>`);

export const drills = () =>
  screen('locker', '<p class="meta">Carsten · Trainer</p>', `<p class="quote">„Fünf Dinge. Durch die Gassen laufen, einen Pass annehmen, schießen, eine freie Scheibe holen, nach der Scheibe rufen.“</p>
    <p class="fine">Laufen WASD · Pass und Rufen J · Schuss K halten · Sprint Shift. Mit Gamepad: Stick, A, X, RB.</p>
    <div class="row">${button('practice', 'Aufs Eis')}${button('hub', 'Überspringen', 'link')}</div>`);

export const drillsDone = () =>
  screen('locker', '<p class="meta">Carsten · Trainer</p>', `<p class="quote">„Gut. Jetzt dasselbe, wenn einer dagegenhält.“</p>${button('hub', 'Weiter')}`);
