import type { Skills } from '../sim/types';
import { PLAYER_ID } from '../sim/state';
import { clamp } from '../sim/vec';
import { SEASON_DAYS, nextFixture, opponentOf, placement, standings, type Career, type Report } from './career';
import { club } from './data';

/** Christopher's season in six short scenes. All characters and dialogue are invented. */
export interface Scene {
  id: string;
  place: string;
  title: string;
  told: string; // what happens; may be empty
  quote: string; // what Carsten says
  options: { id: string; label: string; hint: string }[];
}

interface Effect {
  trust?: number;
  form?: number;
  fatigue?: number;
  strain?: number;
  secondLine?: boolean;
  skills?: Partial<Skills>;
}

interface Option {
  id: string;
  label: string;
  hint: string;
  effect: (c: Career) => Effect;
  after: (c: Career) => string;
}

interface Script {
  place: (c: Career) => string;
  title: string;
  told: (c: Career) => string;
  quote: (c: Career) => string;
  arrival?: (c: Career) => Effect; // consequence of an earlier decision, whatever is chosen now
  options: Option[];
}

const wonLast = (c: Career) => {
  const r = c.reports[c.reports.length - 1];
  return !!r && r.us > r.them;
};
const rank = (c: Career) => standings(c).findIndex((r) => r.club === 'SCR') + 1;
const stage = (c: Career) => nextFixture(c)?.stage;
const foe = (c: Career) => club(opponentOf(c)).name;

const SCRIPT: Script[] = [
  {
    place: () => 'Kabine · 40 Minuten bis zum Bully',
    title: 'Freitagabend',
    told: () => '',
    quote: () => 'Nordtal hat deinen Namen schon auf dem Zettel. Ein Neuer, achtzehn Jahre alt. Die wollen sehen, ob du umfällst.',
    options: [
      { id: 'simple', label: 'Einfach spielen', hint: 'Kurze Pässe, ruhig bleiben', effect: () => ({ form: 6, trust: 3 }), after: () => '„Gut. Einfach ist schwer genug.“' },
      { id: 'stand', label: 'Dagegenhalten', hint: 'Den ersten Zweikampf suchen', effect: () => ({ skills: { defence: 3 }, fatigue: 6 }), after: () => '„Dann aber nur, wenn die Scheibe in der Nähe ist. Sonst sitzt du auf der Strafbank.“' },
    ],
  },
  {
    place: () => 'Mannschaftsbus · Richtung Talheim',
    title: 'Der Bus',
    told: () => 'Ganz hinten sitzt Gamsried allein. Seit du da bist, kommt Gamsried kaum noch aufs Eis.',
    quote: (c) => (wonLast(c) ? 'Schöner Sieg. Ab heute kennen alle deine Nummer.' : 'Verloren ist verloren. Die Fahrt ist lang genug, um es abzuhaken.'),
    options: [
      { id: 'sit', label: 'Dazusetzen', hint: 'Zwei Stunden reden statt schlafen', effect: () => ({ skills: { passing: 3 }, fatigue: 5 }), after: () => 'Es geht um Passwege, dann um alte Busfahrten. Kurz vor Talheim lacht Gamsried zum ersten Mal.' },
      { id: 'sleep', label: 'Schlafen', hint: 'Mit frischen Beinen ankommen', effect: () => ({ fatigue: -18 }), after: () => 'Du wachst erst vor der Halle auf. Gamsried steigt als Letzter aus.' },
    ],
  },
  {
    place: () => 'Eishalle · Abschlusstraining',
    title: 'Der Knöchel',
    told: () => 'In der letzten Übung knickst du um. Es zieht bis ins Schienbein. Gesehen hat es niemand.',
    quote: () => 'Morgen kommt Steinfeld, der Favorit. Ich brauche jeden. Alles in Ordnung bei dir?',
    options: [
      { id: 'tell', label: 'Ehrlich antworten', hint: 'Dann startest du in der zweiten Reihe', effect: () => ({ trust: 8, fatigue: -15, secondLine: true }), after: () => '„Danke. Du startest in der zweiten Reihe und fährst kurze Wechsel. Eis drauf, ab nach Hause.“' },
      { id: 'hide', label: '„Alles gut.“', hint: 'Erste Reihe, aber langsamer auf den Beinen', effect: () => ({ form: 6, strain: 8 }), after: () => 'Du schnürst den Schuh fester als sonst. Carsten nickt und schaut noch einmal hin.' },
    ],
  },
  {
    place: () => 'Eishalle · Nach dem Training',
    title: 'Noch eine Stunde Eis',
    told: (c) => `Letztes Ligaspiel. SCR steht auf Platz ${rank(c)}, die ersten vier spielen um den Titel.`,
    quote: (c) =>
      c.decisions.day3 === 'hide' ? 'Der Physio hat mir von deinem Knöchel erzählt. Beim nächsten Mal höre ich das von dir.'
      : c.decisions.day3 === 'tell' ? 'Dein Knöchel ist wieder in Ordnung. Dass du es gesagt hast, vergesse ich nicht.'
      : 'Das Eis gehört heute noch eine Stunde uns. Mach was draus.',
    arrival: (c) => (c.decisions.day3 === 'hide' ? { trust: -8 } : c.decisions.day3 === 'tell' ? { trust: 4 } : {}),
    options: [
      { id: 'video', label: 'Video schauen', hint: 'Lernen, wo Moorbach hinschießt', effect: () => ({ skills: { defence: 3 }, form: 3 }), after: () => 'Nach vierzig Minuten siehst du es auch: Hinter dem Verteidiger ist immer alles frei.' },
      { id: 'karwend', label: 'Schießen mit Karwend', hint: 'Hundert Schüsse gegen unseren Torwart', effect: () => ({ skills: { shooting: 4 }, fatigue: 9 }), after: () => 'Karwend hält die ersten dreißig. Von den letzten zehn sind sechs drin.' },
    ],
  },
  {
    place: (c) => (stage(c) === 'semi' ? 'Kabine · Halbfinale' : 'Kabine · Zwischenrunde'),
    title: 'Jemand muss reden',
    told: () => 'Es ist so still, dass man die Kühlung hört. Alle schauen auf ihre Schlittschuhe.',
    quote: (c) =>
      stage(c) === 'semi' ? `Halbfinale gegen ${foe(c)}. Ich habe alles gesagt. Jetzt ist einer von euch dran.`
      : `Wir sind Letzter. Gewinnen wir gegen ${foe(c)}, spielen wir noch um Platz drei. Sonst geht es gegen den Abstieg. Wer sagt was?`,
    options: [
      {
        id: 'speak', label: 'Aufstehen', hint: 'Der Neue redet',
        effect: (c) => ({ form: c.decisions.day2 === 'sit' ? 14 : 6 }),
        after: (c) => (c.decisions.day2 === 'sit' ? 'Gamsried klopft als Erster mit dem Schläger auf den Boden. Dann klopfen alle.' : 'Kurz ist es still. Dann nickt Kargsattel und setzt den Helm auf.'),
      },
      { id: 'listen', label: 'Zuhören', hint: 'Kargsattel steht schon halb', effect: () => ({ trust: 5, fatigue: -8 }), after: () => 'Kargsattel sagt drei Sätze. Du merkst dir alle drei.' },
    ],
  },
  {
    place: (c) => `Kabine · ${{ final: 'Finale', third: 'Spiel um Platz 3', relegation: 'Spiel um den Klassenerhalt' }[stage(c) as string] ?? 'Letztes Spiel'}`,
    title: 'Das letzte Eis',
    told: () => 'Carsten wartet, bis die anderen draußen sind, und schließt die Tür.',
    quote: (c) =>
      `Heute stehe ich zum letzten Mal an dieser Bande. Du sollst es vor den anderen wissen. ${
        { final: 'Ein Finale in Garmisch. Schöner geht es nicht.', third: 'Dritter klingt nach wenig. Frag mal den Vierten.', relegation: 'Mit einem Abstieg will ich nicht gehen.' }[stage(c) as string] ?? ''
      }`.trim(),
    options: [
      { id: 'carsten', label: 'Für Carsten spielen', hint: 'Das soll ein guter Abschied werden', effect: () => ({ trust: 6, form: 8 }), after: () => '„Dann spiel so, wie wir es im August geübt haben. Mehr brauche ich nicht.“' },
      { id: 'self', label: 'Für dich spielen', hint: 'Du willst wissen, wie gut du bist', effect: () => ({ form: 4, skills: { shooting: 2, skating: 2 } }), after: () => '„Das wollte ich hören. Raus mit dir.“' },
    ],
  },
];

const key = (c: Career) => `day${c.matchday}`;
const scriptOf = (c: Career) => (c.mode === 'player' && c.matchday <= SEASON_DAYS && !c.playing && !(key(c) in c.decisions) ? SCRIPT[c.matchday - 1] : null);

/** The scene before the next match, or null once it has been decided. */
export function sceneFor(c: Career): Scene | null {
  const s = scriptOf(c);
  if (!s) return null;
  return {
    id: key(c), place: s.place(c), title: s.title, told: s.told(c), quote: s.quote(c),
    options: s.options.map(({ id, label, hint }) => ({ id, label, hint })),
  };
}

function apply(c: Career, e: Effect): Career {
  const add = (v: number, by = 0) => clamp(v + by, 0, 100);
  const lineup = [...c.lineup];
  const at = lineup.indexOf(PLAYER_ID);
  if (e.secondLine && at >= 0 && at < 3) [lineup[at], lineup[at + 3]] = [lineup[at + 3], lineup[at]];
  return {
    ...c,
    trust: add(c.trust, e.trust), form: add(c.form, e.form), fatigue: add(c.fatigue, e.fatigue), strain: c.strain + (e.strain ?? 0), lineup,
    squad: c.squad.map((p) => {
      if (p.id !== PLAYER_ID || !e.skills) return p;
      const skills = { ...p.skills };
      for (const [k, by] of Object.entries(e.skills) as [keyof Skills, number][]) skills[k] = Math.min(90, skills[k] + by);
      return { ...p, skills };
    }),
  };
}

const NAMES: Record<keyof Skills, string> = { skating: 'Eislaufen', shooting: 'Schuss', passing: 'Pass', defence: 'Defensive' };

/** What a step changed, in the words the hub uses. */
function changes(a: Career, b: Career): string[] {
  const list: [string, number][] = [
    ['Vertrauen', b.trust - a.trust], ['Form', b.form - a.form], ['Energie', a.fatigue - b.fatigue],
  ];
  const [p, q] = [a, b].map((c) => c.squad.find((x) => x.id === PLAYER_ID)!.skills);
  for (const k of Object.keys(NAMES) as (keyof Skills)[]) list.push([NAMES[k], q[k] - p[k]]);
  const out = list.filter(([, d]) => d).map(([name, d]) => `${name} ${d > 0 ? '+' : '−'}${Math.abs(d)}`);
  if (b.strain > a.strain) out.push('Knöchel angeschlagen');
  if (a.lineup.indexOf(PLAYER_ID) < 3 && b.lineup.indexOf(PLAYER_ID) >= 3) out.push('Zweite Reihe');
  return out;
}

/** Books a decision exactly once. */
export function decide(c: Career, option: string): { career: Career; after: string; changes: string[] } | null {
  const s = scriptOf(c);
  const chosen = s?.options.find((o) => o.id === option);
  if (!s || !chosen) return null;
  const next = apply(apply(c, s.arrival?.(c) ?? {}), chosen.effect(c));
  return {
    career: { ...next, decisions: { ...c.decisions, [key(c)]: option } },
    after: chosen.after(c),
    changes: changes(c, next),
  };
}

export interface Ending {
  id: 'champion' | 'arrived' | 'apprentice';
  title: string;
  place: string;
  quote: string;
  coda: string;
}

/** Three endings: the title, a place in the team, or a year to learn from. */
export function ending(c: Career): Ending | null {
  const end = placement(c);
  if (!end) return null;
  const trusted = c.trust >= 60;
  const gamsried =
    c.decisions.day2 === 'sit' ? 'In deinem Fach steht ein alter Schläger von Gamsried. Auf dem Tape steht deine Nummer.'
    : c.decisions.day2 === 'sleep' ? 'Das Fach von Gamsried ist leer. Ihr habt nie richtig miteinander geredet.'
    : 'Dein Fach bleibt für nächste Saison reserviert.';
  const coda = `${gamsried} Carsten legt die Pfeife auf die Bank und macht das Licht aus.`;
  const place = end.relegated ? 'Abgestiegen' : end.place === 1 ? 'Meister' : `Platz ${end.place}`;
  if (end.place === 1) {
    return { id: 'champion', title: 'Meister', place, coda, quote: trusted ? 'Im August hast du mir zugehört. Heute habe ich dir zugeschaut. Mehr kann ein Trainer nicht wollen.' : 'Leicht haben wir es uns nicht gemacht, wir zwei. Der Pokal steht trotzdem hier.' };
  }
  if (!end.relegated && (end.place === 2 || trusted || (end.place === 3 && c.trust >= 40))) {
    return { id: 'arrived', title: 'Angekommen', place, coda, quote: trusted ? 'Du bist nicht mehr der Neue. Wer nach mir kommt, dem sage ich: Um diesen musst du dich nicht sorgen.' : 'Du hast deinen Platz. Behalten musst du ihn selbst.' };
  }
  return { id: 'apprentice', title: 'Ein Lehrjahr', place, coda, quote: end.relegated ? 'Heute tut es weh, und das ist richtig so. Im August stehst du wieder als Erster auf dem Eis.' : 'Du hast mehr verloren, als dir lieb ist. Merk dir, wie sich das anfühlt, und komm wieder.' };
}

export interface Review {
  goals: number;
  assists: number;
  passing: number; // percent
  takeaways: number;
  penalties: number;
  tasks: [number, number];
  best: Report | null;
}

export function review(c: Career): Review {
  const sum = (pick: (s: NonNullable<Report['stats']>) => number) => c.reports.reduce((n, r) => n + (r.stats ? pick(r.stats) : 0), 0);
  const average = (r: Report) => (r.grades ? (r.grades.offence + r.grades.defence + r.grades.teamwork + r.grades.discipline) / 4 : 0);
  const tasks = c.reports.flatMap((r) => r.tasks ?? []);
  const passes = sum((s) => s.passes);
  return {
    goals: sum((s) => s.goals),
    assists: sum((s) => s.assists),
    passing: passes ? Math.round((100 * sum((s) => s.passesCompleted)) / passes) : 0,
    takeaways: sum((s) => s.takeaways),
    penalties: sum((s) => s.penalties),
    tasks: [tasks.filter((t) => t.done).length, tasks.length],
    best: c.reports.reduce<Report | null>((a, b) => (b.grades && (!a || average(b) > average(a)) ? b : a), null),
  };
}
