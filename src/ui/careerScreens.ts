import { playStyle } from './storyScreens';
import { STAGE_NAMES, christopherOf, isOwn, leagueDays, nextFixture, opponentOf, placement, seasonDays, standings, type Career, type Fixture, type Focus } from '../career/career';
import { FREE_AGENTS, LEAGUE_NAMES, LINE_POSITIONS, club, type SquadPlayer } from '../career/data';
import { aims } from '../career/seasons';
import { chapterTitle, lineOf } from '../career/story';
import { overallOf } from '../career/overall';
import { hintText, type Bindings } from '../input/bindings';
import { button, choice, screen } from './html';
import { euro } from './shopScreen';
import { aimList } from './seasonScreens';
import { clubMark } from './clubMark';

const rating = (p: SquadPlayer) => Math.round((p.skills.skating + p.skills.shooting + p.skills.passing + p.skills.defence) / 4);
const roles = { C: 'Center', W: 'Flügel', D: 'Verteidiger', G: 'Torwart' };
const back = () => button('hub', 'Zurück', 'link');
export const stats = (items: [string, string | number][]) =>
  `<dl class="stats">${items.map(([name, v]) => `<div><dt class="meta">${name}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

export const dayName = (c: Career, f: Fixture) => (f.stage ? STAGE_NAMES[f.stage] : `Spieltag ${f.matchday} von ${leagueDays(c)}`);

const fixtureText = (c: Career) => {
  const f = nextFixture(c)!;
  return `${club(f.home).name} – ${club(f.away).name}`;
};

function lastReport(c: Career): string {
  const r = c.reports[c.reports.length - 1];
  if (!r) return '';
  return `<p class="meta">Zuletzt ${r.us} : ${r.them}${r.overtime ? ' n. V.' : ''}${r.auto ? ' · automatisch gewertet' : ''}</p>
    <ul class="feedback">${r.feedback.slice(0, 2).map((l) => `<li>${l}</li>`).join('')}</ul>`;
}

/** One mark for every match: won, lost, still to come. */
function progress(c: Career): string {
  const marks = Array.from({ length: seasonDays(c) }, (_, i) => {
    const r = c.reports[i];
    const state = r ? (r.us > r.them ? 'won' : 'lost') : i === c.reports.length ? 'next' : '';
    return `<li class="${state}"><span>${r ? `${r.us}:${r.them}` : i < leagueDays(c) ? i + 1 : i === leagueDays(c) ? 'HF' : 'F'}</span></li>`;
  });
  return `<ol class="season" aria-label="Saisonverlauf">${marks.join('')}</ol>`;
}

export function hub(c: Career, notice: string, money: number): string {
  const player = c.mode === 'player';
  const over = c.matchday > seasonDays(c);
  const top = `<p class="meta">${club(c.club).name}${c.season > 1 ? ` · Saison ${c.season}` : ''} · ${over ? 'Saison beendet' : dayName(c, nextFixture(c)!)}</p>`;
  const note = notice ? `<p class="fine notice">${notice}</p>` : '';
  const links = `<div class="row">${player ? button('shop', 'Shop', 'link') + button('drills', 'Übung', 'link') : ''}${button('table', 'Tabelle', 'link')}${player ? button('history', 'Karriere', 'link') : ''}${button('data', 'Speicherstand', 'link')}${button('home', 'Hauptmenü', 'link')}</div>`;

  let main: string;
  if (over) {
    const end = placement(c);
    main = `<h2>${end?.relegated ? 'Abgestiegen' : end?.place === 1 ? 'Meister' : `Platz ${end?.place}`}</h2><p class="fine">Die Saison ist gespielt.</p>${lastReport(c)}
      ${button('ask-reset', 'Neue Karriere')}`;
  } else if (c.playing) {
    main = `<h2>Abgebrochen</h2><p class="fine">${fixtureText(c)} wurde verlassen. Das Spiel wird per Simulation gewertet, damit es sich nicht wiederholen lässt.${player ? ' Es zählt für die Mannschaft. Aufgaben, Noten, Duell, Erfolge und Geld gibt es nur für Spiele, die du selbst zu Ende spielst.' : ''}</p>
      ${button('settle', 'Spiel werten')}`;
  } else if (player) {
    main = `<h2>${chapterTitle(c)}</h2>
      <p class="meta">${fixtureText(c)}</p>
      ${progress(c)}
      <div class="row">${button('next', 'Weiter')}${button('training', c.trained ? 'Trainiert' : 'Ins Training', 'ghost')}</div>
      ${stats([['Overall', Math.floor(overallOf(christopherOf(c).skills))], ['Geld', euro(money)], ['Form', c.form], ['Trainervertrauen', c.trust], ['Energie', 100 - c.fatigue], ['Reihe', lineOf(c)]])}
      ${c.sore ? '<p class="fine notice">Du spürst noch einen Schlag. Erholung hilft.</p>' : ''}
      ${c.goals.length ? `<div class="field"><span class="meta">Saisonziele</span>${aimList(aims(c))}</div>` : ''}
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
        ${playStyle(club(opponentOf(c)))}
        ${stats([['Budget', euro(c.budget)], ['Gehälter je Spieltag', euro(c.squad.reduce((s, p) => s + p.wage, 0))], ['Vorstand', c.trust], ['Energie', 100 - c.fatigue]])}
        <div class="row">${button('play', 'Spiel leiten')}${button('simulate', 'Simulieren', 'ghost')}</div>
        <div class="row">${button('training', c.trained ? 'Trainiert' : 'Training', 'link')}${button('market', 'Transfers', 'link')}</div>
        ${lastReport(c)}
      </div>
      <div class="stack panel">
        <div class="lineup">${c.lineup.map(tile).join('')}</div>
        <p class="fine">Obere Zeile: erste Reihe. Tor: ${goalie.number} ${goalie.name}. Antippen zum Tauschen.${c.format === 5 ? ' Den zweiten Flügel und den zweiten Verteidiger jeder Reihe stellt der Verein.' : ''}</p>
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
    <div class="list">${DRILLS.map(([focus, name, text]) => button('train', `<b>${name}</b><span>${text}${c.mode === 'player' && focus !== 'recovery' ? ` · ${Math.floor(christopherOf(c).skills[focus])}` : ''}</span>`, '', focus, c.trained)).join('')}</div>
    <p class="meta">Energie ${100 - c.fatigue}</p>${c.mode === 'player' ? button('scene', c.trained ? 'Weiter' : 'Ohne Training weiter', c.trained ? 'cta' : 'link') : ''}`,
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
    .map((r, i) => `<tr class="${r.club === c.club ? 'own' : ''}"><td>${i + 1}. ${clubMark(r.club)}${club(r.club).name}</td><td>${r.played}</td><td>${r.scored}:${r.conceded}</td><td>${r.points}</td></tr>`)
    .join('');
  const own = c.fixtures
    .filter((f) => isOwn(c, f))
    .map((f) => `<tr><td>${f.stage ? `${STAGE_NAMES[f.stage]}: ` : ''}${club(f.home).name} – ${club(f.away).name}</td><td>${f.score ? `${f.score[0]} : ${f.score[1]}${f.overtime ? ' n. V.' : ''}` : '–'}</td></tr>`)
    .join('');
  return screen('solid', back(), `<h2>Tabelle</h2>${c.season > 1 ? `<p class="meta">${LEAGUE_NAMES[c.tiers[c.club]]}</p>` : ''}<table><tr><th>Verein</th><th>Sp</th><th>Tore</th><th>Pkt</th></tr>${rows}</table><p class="meta">Unsere Spiele</p><table>${own}</table>`);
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

export const confirm = (mode: Career['mode']) =>
  screen('solid', '<p></p>', `<h2>Wirklich löschen?</h2><p class="fine">Die Karriere in diesem Browser ist danach weg. Exportiere sie vorher, wenn du sie behalten willst.${mode === 'player' ? ' Geld und Skins bleiben dir.' : ''}</p>
    <div class="row">${button('reset', 'Löschen')}${button('home', 'Abbrechen', 'link')}</div>`);

export const broken = (problem: string) =>
  screen('solid', button('home', 'Zurück', 'link'), `<h2>Spielstand defekt</h2><p class="fine">${problem} Er bleibt unverändert, bis du entscheidest.</p>
    <div class="row">${button('export-raw', 'Datei sichern')}${button('ask-reset', 'Löschen und neu', 'link')}</div>`);

/* opening and practice */

export const opening = () =>
  screen('arena film', '<p class="meta">August · Vorbereitung</p>', `<h2>Garmisch.</h2><p class="quote">Olympia-Eissportzentrum. Das Eis ist frisch, die Ränge sind noch leer.</p>
    <div class="row">${button('locker', 'In die Kabine')}${button('scene', 'Überspringen', 'link')}</div>`);

export const locker = () =>
  screen('locker', '<p class="meta">Carsten · Trainer</p>', `<p class="quote">„Du bist also der Neue. Hier zählt nicht, was du erzählst. Zeig mir, dass du zuhören kannst.“</p>
    <p class="fine">Erst ein paar Übungen, dann dein erster Wechsel.</p>
    <div class="row">${button('drills', 'Weiter')}${button('scene', 'Überspringen', 'link')}</div>`);

export const drills = (b: Bindings, coach: string) =>
  screen('locker', `<p class="meta">${coach} · Trainer</p>`, `<p class="quote">„Sechs Dinge. Gassen laufen, Pass annehmen, schießen, freie Scheibe holen, nach der Scheibe rufen. Und eine Finte.“</p>
    <p class="fine">${hintText(b, 'player').replace('<br>', ' · ')}.<br>Mit Gamepad: Stick, A, X, B, RB.</p>
    <div class="row">${button('practice', 'Aufs Eis')}${button('scene', 'Überspringen', 'link')}</div>`);

export const drillsDone = (coach: string) =>
  screen('locker', `<p class="meta">${coach} · Trainer</p>`, `<p class="quote">„Gut. Jetzt dasselbe, wenn einer dagegenhält.“</p>${button('next', 'Weiter')}`);
