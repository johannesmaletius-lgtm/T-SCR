import { clamp } from '../sim/vec';
import type { Career, Report } from './career';
import { SCR_PLAYERS, type SquadPlayer } from './data';
import type { TaskId } from './tasks';

/** The story of the player career. All people and events are invented. */
export interface Line {
  who: string;
  says: string;
}

interface Option {
  id: string;
  label: string;
  effect: string; // shown to the player
  trust?: number;
  form?: number;
  tasks: TaskId[];
  reply: (c: Career) => Line;
}

interface Chapter {
  title: string;
  place: string;
  lines: (c: Career) => Line[];
  options: [Option, Option];
}

export const COACH = 'Carsten';
export const FIRST_LINE_TRUST = 50;
const HURT = 14; // skill points the rival loses when he plays through the pain

/** The best team mate in Christopher's position. He always plays in the other line. */
export const rivalOf = (c: Career): SquadPlayer => {
  const id = SCR_PLAYERS.find((p) => p.position === c.choice.position)!.id;
  return c.squad.find((p) => p.id === id) ?? SCR_PLAYERS.find((p) => p.id === id)!;
};
export const surname = (p: { name: string }) => p.name.split(' ').pop()!;
const rival = (c: Career) => surname(rivalOf(c));
const coach = (says: string): Line => ({ who: COACH, says });
const other = (c: Career, says: string): Line => ({ who: rival(c), says });
const inFirstLine = (c: Career) => c.lineup.slice(0, 3).includes('h-christopher');

const CHAPTERS: Chapter[] = [
  {
    title: 'Der Neue',
    place: 'Kabine, eine Stunde vor dem Spiel',
    lines: (c) => [
      coach(`${rival(c)} kam zu spät zum Abschlusstraining. Christopher, du fängst an.`),
      other(c, 'Genieß es. Nächste Woche bin ich pünktlich.'),
    ],
    options: [
      {
        id: 'answer', label: 'Dagegenhalten', effect: 'Form +6', form: 6, tasks: ['pass', 'bench', 'clean'],
        reply: (c) => other(c, 'Große Klappe für den ersten Tag.'),
      },
      {
        id: 'quiet', label: 'Schuhe binden, nichts sagen', effect: 'Vertrauen +2', trust: 2, tasks: ['pass', 'bench', 'clean'],
        reply: () => coach('Gut. Geredet wird hinterher.'),
      },
    ],
  },
  {
    title: 'Auswärts',
    place: 'Im Bus nach Talheim',
    lines: (c) => [
      coach(`${rival(c)} war pünktlich. Er fängt an. Du kommst aus der zweiten Reihe.`),
      other(c, 'Die Zweite kriegt die kurzen Wechsel. Mach was draus.'),
    ],
    options: [
      {
        id: 'self', label: 'Für mich spielen', effect: 'Form +6 · Aufgabe: Tor', form: 6, tasks: ['shots', 'goal', 'clean'],
        reply: () => coach('Du willst es allen zeigen. Dann will ich auch was sehen.'),
      },
      {
        id: 'team', label: 'Für die Reihe spielen', effect: 'Vertrauen +2 · Aufgabe: Pässe', trust: 2, tasks: ['passes', 'short', 'clean'],
        reply: () => coach('Mach die anderen beiden besser. Das fällt auf.'),
      },
    ],
  },
  {
    title: 'Der Dämpfer',
    place: 'Kabinengang, kurz vor dem Aufwärmen',
    lines: (c) => [
      coach(inFirstLine(c) ? 'Steinfeld ist die beste Mannschaft der Liga. Christopher, du fängst an.' : `Steinfeld ist die beste Mannschaft der Liga. ${rival(c)} fängt an.`),
      other(c, 'Mein Knie macht zu. Wenn Carsten das merkt, bin ich raus. Sag nichts.'),
    ],
    options: [
      {
        id: 'silent', label: 'Dichthalten', effect: 'Er spielt mit Schmerzen, schwächer als sonst', tasks: ['takeaways', 'conceded', 'clean'],
        reply: (c) => other(c, 'Danke. Fahr hinten mit, wenn ich nicht nachkomme.'),
      },
      {
        id: 'tell', label: 'Carsten Bescheid geben', effect: 'Vertrauen +5 · Er fällt aus, du fängst an', trust: 5, tasks: ['takeaways', 'conceded', 'clean'],
        reply: (c) => coach(`${rival(c)} bleibt heute draußen. Du fängst an. Er wird nicht mit dir reden.`),
      },
    ],
  },
  {
    title: 'Letzte Chance',
    place: 'Moorbach, letzter Spieltag',
    lines: (c) => [
      coach('Nach dem Spiel reden wir über deinen Vertrag.'),
      other(
        c,
        c.choices['3'] === 'silent'
          ? 'Du hast den Mund gehalten. Trotzdem: Den Platz schenk ich dir nicht.'
          : c.choices['3'] === 'tell'
            ? 'Das Knie hält wieder. War richtig, was du gemacht hast. Den Platz will ich trotzdem.'
            : 'Einer von uns fängt nächste Saison an. Ich hab vor, das zu sein.',
      ),
    ],
    options: [
      {
        id: 'place', label: 'Ich will den Platz', effect: 'Form +6 · Aufgabe: Tor oder Vorlage', form: 6, tasks: ['point', 'shots', 'win'],
        reply: () => coach('Dann hol ihn dir.'),
      },
      {
        id: 'win', label: 'Ich will, dass wir gewinnen', effect: 'Vertrauen +2 · Aufgabe: Pässe', trust: 2, tasks: ['passes', 'clean', 'win'],
        reply: () => coach('Das wollte ich hören. Jetzt zeig es.'),
      },
    ],
  },
];

const chapterOf = (day: number) => CHAPTERS[Math.min(Math.max(day, 1), CHAPTERS.length) - 1];
export const chapterTitle = (day: number) => chapterOf(day).title;

const chosen = (c: Career, day = c.matchday): Option | undefined =>
  chapterOf(day).options.find((o) => o.id === c.choices[String(day)]);

export const scene = (c: Career) => {
  const { title, place, lines, options } = chapterOf(c.matchday);
  return { title, place, lines: lines(c), options: options.map(({ id, label, effect }) => ({ id, label, effect })) };
};

/** What is said after the choice; null while it is still open. */
export const reply = (c: Career): Line | null => chosen(c)?.reply(c) ?? null;

/** Without a choice (saves from before the story) the first option's tasks count. */
export const tasksFor = (c: Career): TaskId[] => (chosen(c) ?? chapterOf(c.matchday).options[0]).tasks;

/** One decision per matchday; it cannot be taken twice. */
export function choose(c: Career, id: string): Career {
  const option = chapterOf(c.matchday).options.find((o) => o.id === id);
  if (!option || c.mode !== 'player' || c.matchday > CHAPTERS.length || c.choices[String(c.matchday)] || c.playing) return c;
  const next: Career = {
    ...c,
    choices: { ...c.choices, [String(c.matchday)]: id },
    trust: clamp(c.trust + (option.trust ?? 0), 0, 100),
    form: clamp(c.form + (option.form ?? 0), 0, 100),
  };
  return c.matchday === 3 && id === 'tell' ? { ...next, lineup: withoutRival(next) } : next;
}

/** The substitute from the bench takes the second line, Christopher starts. */
function withoutRival(c: Career): string[] {
  const lineup = [...c.lineup];
  const mine = lineup.indexOf('h-christopher');
  const theirs = lineup.indexOf(rivalOf(c).id);
  if (mine < 0 || theirs < 0) return lineup;
  const bench = c.squad.filter((p) => p.position !== 'G' && !lineup.includes(p.id));
  const substitute = bench.find((p) => p.position === c.choice.position) ?? bench[0];
  if (!substitute) return lineup;
  lineup[mine % 3] = 'h-christopher';
  lineup[(mine % 3) + 3] = substitute.id;
  return lineup;
}

/** Who starts on the next matchday: trust decides, except that the rival gets his place back in chapter 2. */
export function nextLineup(c: Career): string[] {
  const lineup = [...c.lineup];
  const slot = lineup.indexOf('h-christopher') % 3;
  if (slot < 0) return lineup;
  const id = rivalOf(c).id;
  const first = c.matchday !== 2 && c.trust >= FIRST_LINE_TRUST;
  const mate = lineup.includes(id) || !c.squad.some((p) => p.id === id) ? lineup.find((x, i) => i % 3 === slot && x !== 'h-christopher')! : id;
  lineup[slot] = first ? 'h-christopher' : mate;
  lineup[slot + 3] = first ? mate : 'h-christopher';
  return lineup;
}

/** Skill points a player is short of on this matchday because of the story. */
export const handicap = (c: Career, id: string): number =>
  c.mode === 'player' && c.matchday === 3 && c.choices['3'] === 'silent' && id === rivalOf(c).id ? HURT : 0;

/** Trust for tasks and for the comparison with the rival. */
export function trustFrom(tasks: { done: boolean }[], duel?: [number, number]): number {
  const done = tasks.filter((t) => t.done).length;
  return done - (tasks.length - done) * 3 + (duel ? Math.sign(duel[0] - duel[1]) * 3 : 0);
}

/** What Carsten and the rival say in the dressing room about match `day`. */
export function after(c: Career, r: Report, day: number): Line[] {
  const did = (id: TaskId) => !!r.tasks?.find((t) => t.id === id)?.done;
  const all = !!r.tasks?.length && r.tasks.every((t) => t.done);
  const ahead = r.duel && r.duel[0] > r.duel[1];
  const won = r.us > r.them;
  const pick = c.choices[String(day)];

  if (day === 1) {
    return [
      coach(all ? 'Drei Aufgaben, drei erledigt. Mehr wollte ich nicht sehen.' : 'Ich hab dir drei Dinge gesagt. Nächstes Mal alle drei.'),
      other(c, ahead ? 'Ordentlich. Pünktlich bin ich nächste Woche trotzdem.' : 'Siehst du. Zu spät heißt nicht schlechter.'),
    ];
  }
  if (day === 2) {
    const self = did('goal') ? 'Dein Tor nehm ich gern. Beim nächsten Mal schau auch nach links.' : 'Du wolltest es allein machen. Das hat man gesehen.';
    const team = did('passes') ? 'Die Pässe kamen an. So wird aus drei Leuten eine Reihe.' : 'Der Gedanke war richtig. Die Pässe noch nicht.';
    return [
      coach(pick === 'team' ? team : self),
      other(c, ahead ? 'Aus der Zweiten heraus. Hätt ich nicht gedacht.' : 'Kurze Wechsel reichen eben nicht jedem.'),
    ];
  }
  if (day === 3) {
    if (pick === 'tell') {
      return [
        coach(won ? 'Gewonnen, ohne ihn. Und das Knie ist morgen noch ganz.' : 'Verloren. Mit ihm wär es auch schwer geworden, und das Knie wär hin.'),
        other(c, 'Red heut nicht mit mir.'),
      ];
    }
    if (pick === 'silent') {
      return [
        coach(`${rival(c)} ist gehumpelt. Wenn du davon wusstest, sag es mir nächstes Mal.`),
        other(c, did('conceded') ? 'Du hast hinten dichtgemacht. Das vergess ich nicht.' : 'Du hast nichts gesagt. Das vergess ich nicht.'),
      ];
    }
  }
  return [
    coach(day >= CHAPTERS.length ? 'Zieh dich um. Dann kommst du in mein Büro.' : won ? 'Gewonnen. Morgen geht es weiter.' : 'Verloren. Morgen geht es weiter.'),
    other(c, ahead ? 'Heute warst du besser. Heute.' : 'Heute hatte ich die besseren Wechsel.'),
  ];
}

export type EndingId = 'starter' | 'contract' | 'loan';
export const endingOf = (c: Career): EndingId => (c.trust >= 72 ? 'starter' : c.trust >= 45 ? 'contract' : 'loan');

export function ending(c: Career): { title: string; text: string; lines: Line[] } {
  const number = c.choice.number;
  switch (endingOf(c)) {
    case 'starter':
      return {
        title: 'Stammplatz',
        text: 'Zwei Jahre Vertrag, erste Reihe.',
        lines: [coach(`Die ${number} fängt nächste Saison an. Unterschreib, bevor ich es mir anders überlege.`), other(c, 'Glückwunsch. Im August hol ich ihn mir zurück.')],
      };
    case 'contract':
      return {
        title: 'Vertrag',
        text: 'Ein Jahr Vertrag, zweite Reihe.',
        lines: [coach(`Du bleibst. ${rival(c)} fängt an. Du weißt, was noch fehlt.`), other(c, 'Gut, dass du bleibst. Sonst wird mir langweilig.')],
      };
    case 'loan':
      return {
        title: 'Leihe',
        text: 'Eine Saison in Moorbach, mit Rückkehrrecht.',
        lines: [coach('Du brauchst Eiszeit, und die hab ich hier nicht für dich. Spiel dort. Dann reden wir wieder.'), other(c, 'Komm besser zurück, als du gehst.')],
      };
  }
}
