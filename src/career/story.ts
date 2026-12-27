import type { Skills } from '../sim/types';
import { PLAYER_ID } from '../sim/state';
import { clamp } from '../sim/vec';
import { lastReportOf, nextFixture, opponentOf, placement, seasonDays, standings, type Career, type Report } from './career';
import { chapterFor, chosenOn, coachName, laterEnding, laterReactions } from './chapters';
import { SCR_PLAYERS, club, type SquadPlayer } from './data';
import type { TaskId } from './tasks';

/** Christopher's season in six short scenes: the fight for a starting place. All characters and dialogue are invented. */
export interface Line {
  who: string;
  says: string;
}

export interface Scene {
  id: string;
  place: string;
  title: string;
  told: string; // what happens; may be empty
  lines: Line[];
  options: { id: string; label: string; hint: string }[];
  arena: boolean; // told in the hall instead of the dressing room
}

interface Effect {
  trust?: number;
  form?: number;
  fatigue?: number;
  rivalOut?: boolean;
  first?: boolean; // starts, whatever the coach thinks of him
  second?: boolean;
  bond?: number;
  sore?: number;
  remember?: string; // outlasts the season
  skills?: Partial<Skills>;
}

interface Option {
  id: string;
  label: string;
  hint: string | ((c: Career) => string);
  tasks: TaskId[];
  effect: (c: Career) => Effect;
  after: (c: Career) => string;
  risk?: (c: Career) => number; // longer shifts, and the chance of a knock in percent
  moment?: (c: Career) => string; // for the look back at the season
}

export interface Script {
  place: (c: Career) => string;
  title: string;
  told?: (c: Career) => string;
  lines: (c: Career) => Line[];
  arrival?: (c: Career) => Effect; // consequence of an earlier decision, whatever is chosen now
  options: [Option, Option];
}

const FIRST_LINE_TRUST = 50;
const HURT = 14; // skill points the rival is short of when playing through the pain

/** The best team mate in Christopher's position, always in the other line. */
export const rivalOf = (c: Career): SquadPlayer => {
  return c.squad.find((p) => p.id !== PLAYER_ID && p.position === c.choice.position)!;
};
export const surname = (p: { name: string }) => p.name.split(' ').pop()!;
const rival = (c: Career) => surname(rivalOf(c));
const coach = (says: string): Line => ({ who: 'Carsten', says });
const boss = (c: Career, says: string): Line => ({ who: coachName(c), says });
const other = (c: Career, says: string): Line => ({ who: rival(c), says });

const slotOf = (c: Career) => c.lineup.indexOf(PLAYER_ID);
export const lineOf = (c: Career): 1 | 2 => (slotOf(c) < 3 ? 1 : 2);
const rank = (c: Career) => standings(c).findIndex((r) => r.club === c.club) + 1;
const stage = (c: Career) => nextFixture(c)?.stage;
const foe = (c: Career) => club(opponentOf(c)).name;
const satTogether = (c: Career) => c.decisions.day2 === 'sit';
/** Whether the rival is on his side by the playoffs. */
export const friends = (c: Career) => satTogether(c) || c.decisions.day3 === 'silent';
/** Someone who can speak in the dressing room and is not the rival. */
const captain = (c: Career) => surname(SCR_PLAYERS.find((p) => p.id === (rivalOf(c).id === 'h-4' ? 'h-2' : 'h-4'))!);

const SCRIPT: Script[] = [
  {
    place: () => 'Kabine · 40 Minuten bis zum Bully',
    title: 'Der Neue',
    lines: (c) => [
      coach(`${rival(c)} kam zu spät zum Abschlusstraining. Christopher, du fängst an. Nordtal will sehen, ob du umfällst.`),
      other(c, 'Genieß es. Nächste Woche bin ich pünktlich.'),
    ],
    options: [
      { id: 'simple', label: 'Einfach spielen', hint: 'Kurze Pässe, ruhig bleiben', tasks: ['pass', 'bench', 'clean'], effect: () => ({ form: 6, trust: 3 }), after: () => '„Gut. Einfach ist schwer genug.“' },
      { id: 'stand', label: 'Dagegenhalten', hint: 'Den ersten Zweikampf suchen', tasks: ['pass', 'bench', 'clean'], effect: () => ({ skills: { defence: 3 }, fatigue: 6 }), after: () => '„Dann aber nur, wenn die Scheibe in der Nähe ist. Sonst sitzt du auf der Strafbank.“' },
    ],
  },
  {
    place: () => 'Mannschaftsbus · Richtung Talheim',
    title: 'Der Bus',
    told: (c) => `Ganz hinten sitzt ${rival(c)} allein. Der Platz daneben ist frei.`,
    lines: (c) => [coach(`${rival(c)} war pünktlich und fängt an. Du kommst aus der zweiten Reihe. Die kriegt die kurzen Wechsel, mach was draus.`)],
    options: [
      {
        id: 'sit', label: 'Dazusetzen', hint: 'Reden statt schlafen. Aufgabe: Pässe', tasks: ['passes', 'short', 'clean'],
        effect: () => ({ skills: { passing: 3 }, fatigue: 5 }),
        after: (c) => `Es geht um Passwege, dann um alte Busfahrten. Kurz vor Talheim lacht ${rival(c)} zum ersten Mal.`,
      },
      {
        id: 'sleep', label: 'Schlafen', hint: 'Heute zählt nur dein Spiel. Aufgabe: Tor', tasks: ['shots', 'goal', 'clean'],
        effect: () => ({ form: 8, fatigue: -10 }),
        after: (c) => `Du wachst erst vor der Halle auf. ${rival(c)} ist schon drin und hat den besten Platz in der Kabine.`,
      },
    ],
  },
  {
    place: () => 'Kabinengang · Kurz vor dem Aufwärmen',
    title: 'Der Dämpfer',
    lines: (c) => [
      coach(lineOf(c) === 1 ? 'Steinfeld ist der Favorit. Christopher, du fängst an.' : `Steinfeld ist der Favorit. ${rival(c)} fängt an.`),
      other(c, `${satTogether(c) ? 'Dir sag ich es. ' : ''}Mein Knie macht zu. Wenn Carsten das merkt, bin ich raus. Behalt es für dich.`),
    ],
    options: [
      {
        id: 'silent', label: 'Dichthalten', hint: 'Spielt mit Schmerzen, schwächer als sonst', tasks: ['takeaways', 'conceded', 'clean'],
        effect: () => ({}), after: () => '„Danke. Fahr hinten mit, wenn ich nicht nachkomme.“',
      },
      {
        id: 'tell', label: 'Carsten Bescheid geben', hint: 'Dann fängst du an', tasks: ['takeaways', 'conceded', 'clean'],
        effect: () => ({ trust: 5, rivalOut: true }), after: (c) => `„${rival(c)} bleibt heute draußen, du fängst an. Rechne nicht mit einem Dankeschön.“`,
      },
    ],
  },
  {
    place: () => 'Eishalle · Nach dem Training',
    title: 'Noch eine Stunde Eis',
    told: (c) => `Letztes Ligaspiel. SCR steht auf Platz ${rank(c)}, die ersten vier spielen um den Titel.`,
    lines: (c) => [
      coach(
        c.decisions.day3 === 'silent' ? `${rival(c)} hat mir vom Knie erzählt. Und dass du es wusstest. Beim nächsten Mal höre ich das von dir.`
        : c.decisions.day3 === 'tell' ? `Das Knie von ${rival(c)} hält wieder. Dass du es gesagt hast, vergesse ich nicht.`
        : 'Das Eis gehört heute noch eine Stunde uns. Mach was draus.',
      ),
      ...(c.decisions.day3 === 'tell' ? [other(c, 'War richtig, was du gemacht hast. Den Platz will ich trotzdem.')] : []),
    ],
    arrival: (c) => (c.decisions.day3 === 'silent' ? { trust: -6 } : {}),
    options: [
      { id: 'video', label: 'Video schauen', hint: 'Lernen, wo Moorbach hinschießt', tasks: ['passes', 'clean', 'win'], effect: () => ({ skills: { defence: 3 }, form: 3 }), after: () => 'Nach vierzig Minuten siehst du es auch: Hinter dem Verteidiger ist immer alles frei.' },
      { id: 'karwend', label: 'Schießen mit Karwend', hint: 'Hundert Schüsse gegen unseren Torwart', tasks: ['shots', 'point', 'win'], effect: () => ({ skills: { shooting: 4 }, fatigue: 9 }), after: () => 'Karwend hält die ersten dreißig. Von den letzten zehn sind sechs drin.' },
    ],
  },
  {
    place: (c) => (stage(c) === 'semi' ? 'Kabine · Halbfinale' : 'Kabine · Zwischenrunde'),
    title: 'Jemand muss reden',
    told: () => 'Es ist so still, dass man die Kühlung hört. Alle schauen auf ihre Schlittschuhe.',
    lines: (c) => [
      coach(
        stage(c) === 'semi' ? `Halbfinale gegen ${foe(c)}. Ich habe alles gesagt. Jetzt ist einer von euch dran.`
        : `Wir sind Letzter. Gewinnen wir gegen ${foe(c)}, spielen wir noch um Platz drei. Sonst geht es gegen den Abstieg. Wer sagt was?`,
      ),
    ],
    options: [
      {
        id: 'speak', label: 'Aufstehen', hint: 'Der Neue redet', tasks: ['point', 'clean'],
        effect: (c) => ({ form: friends(c) ? 14 : 6 }),
        after: (c) => (friends(c) ? `${rival(c)} klopft als Erster mit dem Schläger auf den Boden. Dann klopfen alle.` : `Kurz ist es still. ${rival(c)} schaut weg. Dann nickt ${captain(c)} und setzt den Helm auf.`),
      },
      { id: 'listen', label: 'Zuhören', hint: `Ein anderer steht schon halb`, tasks: ['passes', 'clean'], effect: () => ({ trust: 4, fatigue: -8 }), after: (c) => `${captain(c)} sagt drei Sätze. Du merkst dir alle drei.` },
    ],
  },
  {
    place: (c) => `Kabine · ${{ final: 'Finale', third: 'Spiel um Platz 3', relegation: 'Spiel um den Klassenerhalt' }[stage(c) as string] ?? 'Letztes Spiel'}`,
    title: 'Das letzte Eis',
    told: () => 'Carsten wartet, bis die anderen draußen sind, und schließt die Tür.',
    lines: (c) => [
      coach(
        `Heute stehe ich zum letzten Mal an dieser Bande. ${
          { final: 'Ein Finale in Garmisch, schöner geht es nicht.', third: 'Dritter klingt nach wenig. Frag mal den Vierten.', relegation: 'Mit einem Abstieg will ich nicht gehen.' }[stage(c) as string] ?? ''
        } Eine Unterschrift habe ich noch. Danach reden wir über deinen Vertrag.`.replace(/\s+/g, ' '),
      ),
    ],
    options: [
      { id: 'carsten', label: 'Für Carsten spielen', hint: 'Das soll ein guter Abschied werden', tasks: ['passes', 'clean', 'win'], effect: () => ({ trust: 4, form: 8 }), after: () => '„Dann spiel so, wie wir es im August geübt haben. Mehr brauche ich nicht.“' },
      { id: 'self', label: 'Für den Stammplatz', hint: 'Du willst wissen, wie gut du bist', tasks: ['shots', 'point', 'win'], effect: () => ({ form: 4, skills: { shooting: 2, skating: 2 } }), after: () => '„Dann hol ihn dir. Raus mit dir.“' },
    ],
  },
];

const key = (c: Career) => `day${c.matchday}`;
const scriptOf = (c: Career) => (c.mode === 'player' && c.matchday <= seasonDays(c) && !c.playing && !(key(c) in c.decisions) ? (c.season > 1 ? chapterFor(c) : SCRIPT[c.matchday - 1]) : null);

export const chapterTitle = (c: Career) => (c.season > 1 ? (chosenOn(c)?.chapter ?? chapterFor(c)).title : SCRIPT[c.matchday - 1]?.title ?? '');

/** Tasks follow from the decision; without one (older saves) the first option counts. */
export function tasksFor(c: Career): TaskId[] {
  if (c.season > 1) return chosenOn(c)?.option.tasks ?? ['passes', 'clean', 'win'];
  const options = SCRIPT[c.matchday - 1]?.options;
  return options ? (options.find((o) => o.id === c.decisions[key(c)]) ?? options[0]).tasks : [];
}

/** The scene before the next match, or null once it has been decided. */
export function sceneFor(c: Career): Scene | null {
  const s = scriptOf(c);
  if (!s) return null;
  return {
    id: key(c), place: s.place(c), title: s.title, told: s.told?.(c) ?? '', lines: s.lines(c),
    options: s.options.map(({ id, label, hint }) => ({ id, label, hint: typeof hint === 'string' ? hint : hint(c) })),
    arena: 'arena' in s ? !!s.arena : c.season === 1 && (c.matchday === 2 || c.matchday === 4),
  };
}

function apply(c: Career, e: Effect): Career {
  const add = (v: number, by = 0) => clamp(v + by, 0, 100);
  return {
    ...c,
    trust: add(c.trust, e.trust), form: add(c.form, e.form), fatigue: add(c.fatigue, e.fatigue),
    lineup: e.rivalOut ? withoutRival(c) : e.first || e.second ? inLine(c, !!e.first) : c.lineup,
    bond: clamp(c.bond + (e.bond ?? 0), -3, 3), sore: Math.max(0, c.sore + (e.sore ?? 0)),
    memory: e.remember ? [...c.memory, `${e.remember}@${c.season}`] : c.memory,
    squad: c.squad.map((p) => {
      if (p.id !== PLAYER_ID || !e.skills) return p;
      const skills = { ...p.skills };
      for (const [k, by] of Object.entries(e.skills) as [keyof Skills, number][]) skills[k] = Math.max(skills[k], Math.min(90, skills[k] + by));
      return { ...p, skills };
    }),
  };
}

/** The substitute from the bench takes the second line, Christopher starts. */
function withoutRival(c: Career): string[] {
  const lineup = [...c.lineup];
  if (!lineup.includes(rivalOf(c).id)) return lineup;
  const slot = slotOf(c) % 3;
  const bench = c.squad.filter((p) => p.position !== 'G' && !lineup.includes(p.id));
  const substitute = bench.find((p) => p.position === c.choice.position) ?? bench[0];
  lineup[slot] = PLAYER_ID;
  lineup[slot + 3] = substitute.id;
  return lineup;
}

/** Christopher in the first or the second line, the rival in the other one. */
function inLine(c: Career, first: boolean): string[] {
  const lineup = [...c.lineup];
  const slot = slotOf(c) % 3;
  const id = rivalOf(c).id;
  lineup[slot] = first ? PLAYER_ID : id;
  lineup[slot + 3] = first ? id : PLAYER_ID;
  return lineup;
}

/** Trust he needs for the first line; the contract says how much. */
export const needsFor = (c: Career) => ({ starter: 35, rotation: FIRST_LINE_TRUST, challenger: 60 })[c.contract.role];

/** Who starts in the next match: trust decides, except that the rival gets the place back for the very second one. */
export const nextLineup = (c: Career) => inLine(c, !(c.season === 1 && c.matchday === 2) && c.trust >= needsFor(c));

/** Seconds per shift. The first line gets the longer ones, so the place in it is worth fighting for. */
export function shiftsFor(c: Career): [number, number] {
  if (c.season === 1 || !chosenOn(c)?.risk) return [46, 32];
  return lineOf(c) === 1 ? [54, 26] : [36, 44];
}

/** Chance in percent that this match leaves him with a knock. */
export const knockRisk = (c: Career) => (c.season > 1 ? chosenOn(c)?.risk ?? 0 : 0);

const SORE = 7; // skill points Christopher is short of while he feels a knock

/** Skill points a player is short of in this match because of the story. */
export const handicap = (c: Career, id: string): number =>
  c.mode !== 'player' ? 0 : id === PLAYER_ID ? (c.sore ? SORE : 0)
  : c.season === 1 && c.matchday === 3 && c.decisions.day3 === 'silent' && id === rivalOf(c).id ? HURT : 0;

/** Trust for tasks and for the comparison with the rival. */
export function trustFrom(tasks: { done: boolean }[], duel?: [number, number]): number {
  const done = tasks.filter((t) => t.done).length;
  return done * 2 - (tasks.length - done) * 2 + (duel ? Math.sign(duel[0] - duel[1]) * 3 : 0);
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
  if (b.bond !== a.bond) out.push(`${rival(a)} ${b.bond > a.bond ? 'mag dich etwas mehr' : 'geht auf Abstand'}`);
  if (b.sore < a.sore) out.push('Schulter ausgeheilt');
  if (!b.lineup.includes(rivalOf(a).id) && a.lineup.includes(rivalOf(a).id)) out.push(`${rival(a)} fällt aus`);
  if (b.lineup !== a.lineup) out.push(lineOf(b) === 1 ? 'Erste Reihe' : 'Zweite Reihe');
  return out;
}

/** Books a decision exactly once. */
export function decide(c: Career, option: string): { career: Career; after: string; changes: string[] } | null {
  const s = scriptOf(c);
  const chosen = s?.options.find((o) => o.id === option);
  if (!s || !chosen) return null;
  const next = apply(apply(c, s.arrival?.(c) ?? {}), chosen.effect(c));
  const risk = chosen.risk ? `.${chosen.risk(c)}` : '';
  const career = { ...next, decisions: { ...c.decisions, [key(c)]: 'id' in s ? `${s.id}.${option}${risk}` : option } };
  return {
    career,
    after: chosen.after(c),
    changes: [...changes(c, next), ...(handicap(career, rivalOf(c).id) ? [`${rival(c)} spielt angeschlagen`] : [])],
  };
}

/** What Carsten and the rival say in the dressing room about the match just played. */
export function reactions(c: Career, r: Report, day: number): Line[] {
  const did = (id: TaskId) => !!r.tasks?.find((t) => t.id === id)?.done;
  const ahead = !!r.duel && r.duel[0] > r.duel[1];
  const won = r.us > r.them;
  const pick = c.decisions[`day${day}`];
  // Left in the middle: nobody talks about how he played. The third match is about the knee either way.
  if (r.auto && (day !== 3 || c.season > 1)) {
    return [
      boss(c, won ? 'Du warst nicht mehr auf dem Eis. Die anderen haben es zu Ende gebracht.' : 'Du warst nicht mehr auf dem Eis. Am Ende hat uns einer gefehlt.'),
      other(c, 'Einer muss ja fertig spielen.'),
    ];
  }
  if (c.season > 1) return laterReactions(c, r);
  switch (day) {
    case 1:
      return [
        coach(r.tasks?.length && r.tasks.every((t) => t.done) ? 'Drei Aufgaben, drei erledigt. Mehr wollte ich nicht sehen.' : 'Ich hab dir drei Dinge gesagt. Nächstes Mal alle drei.'),
        other(c, ahead ? 'Ordentlich. Pünktlich bin ich nächste Woche trotzdem.' : 'Siehst du. Zu spät heißt nicht schlechter.'),
      ];
    case 2:
      return [
        coach(
          pick === 'sit' ? (did('passes') ? 'Die Pässe kamen an. So wird aus drei Leuten eine Reihe.' : 'Der Gedanke war richtig. Die Pässe noch nicht.')
          : did('goal') ? 'Dein Tor nehm ich gern. Beim nächsten Mal schau auch nach links.' : 'Du wolltest es allein machen. Das hat man gesehen.',
        ),
        other(c, ahead ? 'Aus der Zweiten heraus. Hätt ich nicht gedacht.' : 'Kurze Wechsel reichen eben nicht jedem.'),
      ];
    case 3:
      if (pick === 'tell') {
        return [
          coach(won ? `Gewonnen, ohne ${rival(c)}. Und das Knie ist morgen noch ganz.` : `Verloren. Mit ${rival(c)} wär es auch schwer geworden, und das Knie wär hin.`),
          other(c, 'Red heut nicht mit mir.'),
        ];
      }
      if (pick === 'silent') {
        return [
          coach(`${rival(c)} ist gehumpelt. Wenn du davon wusstest, will ich das nicht von anderen hören.`),
          other(c, did('conceded') ? 'Du hast hinten dichtgemacht. Das vergess ich nicht.' : 'Du hast nichts gesagt. Das vergess ich nicht.'),
        ];
      }
      break;
    case 5:
      return [
        coach(won ? 'Eins noch. Schlaft, wenn ihr könnt.' : 'Das tut weh. Morgen darf es wehtun, übermorgen spielen wir wieder.'),
        other(c, ahead ? 'Heute warst du besser. Heute.' : 'Ein Spiel hab ich noch, um dir den Platz abzunehmen.'),
      ];
    case seasonDays(c):
      return [
        coach(won ? 'So will man aufhören. Zieh dich um, dann reden wir.' : 'Ich hätte es euch gegönnt. Zieh dich um, dann reden wir.'),
        other(c, friends(c) ? 'Egal, was da drin rauskommt: War gut mit dir.' : 'Einer von uns fängt nächste Saison an. Mal sehen, wer.'),
      ];
  }
  return [
    coach(won ? 'Gewonnen. Morgen geht es weiter.' : 'Verloren. Morgen geht es weiter.'),
    other(c, ahead ? 'Heute warst du besser. Heute.' : 'Heute hatte ich die besseren Wechsel.'),
  ];
}

export type ContractId = 'starter' | 'contract' | 'loan';
const CONTRACTS: Record<ContractId, { terms: string; farewell: string }> = {
  starter: { terms: 'Stammplatz · zwei Jahre Vertrag, erste Reihe', farewell: 'Glückwunsch. Im August hol ich ihn mir zurück.' },
  contract: { terms: 'Vertrag · ein Jahr, zweite Reihe', farewell: 'Gut, dass du bleibst. Sonst wird mir langweilig.' },
  loan: { terms: 'Leihe · eine Saison in Moorbach, mit Rückkehrrecht', farewell: 'Komm besser zurück, als du gehst.' },
};
export const contractOf = (c: Career): ContractId => (c.trust >= 70 ? 'starter' : c.trust >= 45 ? 'contract' : 'loan');

export interface Ending {
  id: 'champion' | 'arrived' | 'apprentice';
  title: string;
  place: string;
  contract: string;
  lines: Line[];
  coda: string;
}

/** Three endings by placing and trust; trust also decides between a starting place, a contract and a loan. */
export function ending(c: Career): Ending | null {
  const end = placement(c);
  if (!end) return null;
  if (c.season > 1) return laterEnding(c);
  const deal = contractOf(c);
  const stick = satTogether(c) ? `In deinem Fach steht ein alter Schläger von ${rival(c)}. Auf dem Tape steht deine Nummer. ` : '';
  const make = (id: Ending['id'], title: string, says: string): Ending => ({
    id, title,
    place: end.relegated ? 'Abgestiegen' : end.place === 1 ? 'Meister' : `Platz ${end.place}`,
    contract: CONTRACTS[deal].terms,
    lines: [coach(says), other(c, CONTRACTS[deal].farewell)],
    coda: `${stick}Carsten legt die Pfeife auf die Bank und macht das Licht aus.`,
  });
  if (end.place === 1) {
    return make('champion', 'Meister', lastReportOf(c)?.auto ? 'Der Pokal steht hier, und die Mannschaft hat ihn geholt. Nächstes Jahr will ich dich im Finale bis zum Schluss auf dem Eis sehen.' : deal === 'starter' ? 'Im August hast du mir zugehört. Heute habe ich dir zugeschaut. Mehr kann ein Trainer nicht wollen.' : 'Leicht haben wir es uns nicht gemacht, wir zwei. Der Pokal steht trotzdem hier.');
  }
  if (!end.relegated && (deal === 'starter' || (deal === 'contract' && end.place <= 3))) {
    return make('arrived', 'Angekommen', deal === 'starter' ? 'Du bist nicht mehr der Neue. Wer nach mir kommt, dem sage ich: Um diesen musst du dich nicht sorgen.' : 'Du bleibst. Was dir noch fehlt, weißt du selbst.');
  }
  return make(
    'apprentice', 'Ein Lehrjahr',
    end.relegated ? 'Heute tut es weh, und das ist richtig so. Im August stehst du wieder als Erster auf dem Eis.'
    : deal === 'loan' ? 'Du brauchst Eiszeit, und die hast du hier noch nicht. Spiel dort. Dann komm wieder.'
    : 'Du hast mehr verloren, als dir lieb ist. Merk dir, wie sich das anfühlt.',
  );
}

export interface Review {
  goals: number;
  assists: number;
  passing: number; // percent
  takeaways: number;
  penalties: number;
  tasks: [number, number];
  duels: [number, number];
  best: Report | null;
  played: number; // matches he finished himself
}

export function review(c: Career): Review {
  const sum = (pick: (s: NonNullable<Report['stats']>) => number) => c.reports.reduce((n, r) => n + (r.stats ? pick(r.stats) : 0), 0);
  const average = (r: Report) => (r.grades ? (r.grades.offence + r.grades.defence + r.grades.teamwork + r.grades.discipline) / 4 : 0);
  const tasks = c.reports.flatMap((r) => r.tasks ?? []);
  const duels = c.reports.flatMap((r) => (r.duel ? [r.duel] : []));
  const passes = sum((s) => s.passes);
  return {
    goals: sum((s) => s.goals),
    assists: sum((s) => s.assists),
    passing: passes ? Math.round((100 * sum((s) => s.passesCompleted)) / passes) : 0,
    takeaways: sum((s) => s.takeaways),
    penalties: sum((s) => s.penalties),
    tasks: [tasks.filter((t) => t.done).length, tasks.length],
    duels: [duels.filter(([me, them]) => me > them).length, duels.length],
    best: c.reports.reduce<Report | null>((a, b) => (b.grades && (!a || average(b) > average(a)) ? b : a), null),
    // Old reports without Overall may be CPU settlements from before the fair-play fix.
    played: c.reports.filter((r) => !r.auto && r.overall !== undefined).length,
  };
}
