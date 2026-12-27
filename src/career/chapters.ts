import { fixtureSeed, lastReportOf, leagueDays, nextFixture, opponentOf, placement, seasonDays, standings, type Career, type Report } from './career';
import { LEAGUE_NAMES, club } from './data';
import { lineOf, needsFor, rivalOf, surname, type Ending, type Line, type Script } from './story';
import type { TaskId } from './tasks';

/**
 * Everything told after the first season. Instead of six fixed chapters there is a stock of scenes;
 * which one comes depends on the table, the last matches, the club and what he decided before.
 * All characters and dialogue are invented.
 */
export interface Chapter extends Script {
  id: string;
  when?: (c: Career) => boolean;
  soon?: boolean; // goes before the others when it fits
  arena?: boolean; // told in the hall instead of the dressing room
}

export const coachName = (c: Career) => (c.season === 1 ? 'Carsten' : club(c.club).coach);

const boss = (c: Career, says: string): Line => ({ who: coachName(c), says });
const mate = (c: Career, says: string): Line => ({ who: surname(rivalOf(c)), says });
const foe = (c: Career) => club(opponentOf(c)).name;
const home = (c: Career) => nextFixture(c)?.home === c.club;
const stage = (c: Career) => nextFixture(c)?.stage;
const before = (c: Career) => c.history[c.history.length - 1];
const moved = (c: Career) => before(c).club !== c.club;
const rank = (c: Career) => standings(c).findIndex((r) => r.club === c.club) + 1;
const won = (r?: Report) => !!r && r.us > r.them;
const last = (c: Career, back = 1): Report | undefined => c.reports[c.reports.length - back];
const former = (c: Career) => c.history.some((h) => h.club === opponentOf(c)) && opponentOf(c) !== c.club;

/** Lasting decisions carry the season they were made in. */
export const remembers = (c: Career, word: string) => c.memory.some((m) => m.split('@')[0] === word);
const longAgo = (c: Career, word: string) => c.memory.some((m) => m.split('@')[0] === word && Number(m.split('@')[1]) < c.season);

/** In percent, shown before he decides and kept with the decision. */
const strain = (c: Career) => 10 + Math.round(c.fatigue / 3);

const OPENERS: Chapter[] = [
  {
    id: 'neu', when: moved, place: (c) => `${club(c.club).name} · Erster Tag`, title: 'Fremde Kabine',
    told: () => 'Dein Name steht auf Klebeband über dem Haken. Der Haken daneben gehört dem, dessen Platz du willst.',
    lines: (c) => [
      boss(c, { starter: 'Ich habe dich geholt, damit du vorangehst. Also geh voran.', rotation: 'Hier fängt der an, der besser trainiert. So einfach ist das.', challenger: 'Du kommst von hinten. Das ist keine Strafe, das ist der Weg.' }[c.contract.role]),
      mate(c, 'Willkommen. Den Platz gibt es trotzdem nicht geschenkt.'),
    ],
    options: [
      { id: 'talk', label: 'Dazusetzen', hint: 'Erst die Leute, dann der Platz', tasks: ['passes', 'short', 'clean'], effect: () => ({ bond: 2, form: 3 }), after: (c) => `${surname(rivalOf(c))} schiebt die Tasche zur Seite. Mehr Begrüßung gibt es hier nicht, und mehr brauchst du nicht.` },
      { id: 'work', label: 'Als Erster aufs Eis', hint: 'Der Trainer soll es sehen', tasks: ['takeaways', 'point', 'clean'], effect: () => ({ trust: 5, fatigue: 5, bond: -1 }), after: (c) => `Als die anderen kommen, bist du schon nass. ${coachName(c)} schreibt etwas auf und sagt nichts.` },
    ],
  },
  {
    id: 'trainer', when: (c) => c.season === 2, place: () => 'Kabine · Ein Jahr nach Carsten', title: 'Die neue Pfeife',
    told: () => 'Carstens Haken ist leer. An der Tafel steht eine Handschrift, die keiner kennt.',
    lines: (c) => [
      boss(c, `${{ up: 'Ihr seid aufgestiegen. Schön. Ab heute seid ihr die Kleinen.', down: 'Ihr seid abgestiegen, und ich bin trotzdem gekommen. Denkt mal darüber nach.', stay: 'Ich kenne eure Zahlen vom letzten Jahr. Sie interessieren mich bis heute Abend.' }[before(c).move]} Wer spielt, entscheide ich neu.`),
      mate(c, 'Neue Pfeife, gleicher Platz. Meiner.'),
    ],
    options: [
      { id: 'listen', label: 'Zuhören', hint: 'Erst verstehen, was neu ist', tasks: ['passes', 'short', 'clean'], effect: () => ({ trust: 5 }), after: () => '„Einer, der nicht gleich nickt. Gut. Nicken kann jeder.“' },
      { id: 'lead', label: 'Vorangehen', hint: 'Zeigen, was Carsten dir beigebracht hat', tasks: ['shots', 'point', 'clean'], effect: () => ({ form: 9 }), after: () => '„Das hast du von ihm, oder? Behalt es. Den Rest machen wir anders.“' },
    ],
  },
  {
    id: 'oben', when: (c) => before(c).move === 'up', place: (c) => `Kabine · Erster Spieltag in der ${LEAGUE_NAMES[c.tiers[c.club]]}`, title: 'Eine Liga höher',
    told: () => 'Auf dem Gang hängen noch die Bilder vom Aufstieg. Jemand hat sie schon ein Stück zur Seite geschoben.',
    lines: (c) => [boss(c, 'Ab heute ist jeder Gegner so gut wie voriges Jahr der beste. Wer langsamer denkt, als er läuft, kommt zu spät.')],
    options: [
      { id: 'brave', label: 'Mutig spielen', hint: 'Nicht verstecken', tasks: ['shots', 'point', 'clean'], effect: () => ({ form: 8, fatigue: 4 }), after: () => '„Gut. Verlieren können wir auch mit offenem Visier.“' },
      { id: 'tight', label: 'Hinten anfangen', hint: 'Erst einmal nichts verschenken', tasks: ['takeaways', 'conceded', 'clean'], effect: () => ({ trust: 3, skills: { defence: 2 } }), after: () => '„Genau so bleibt man oben: langweilig und wach.“' },
    ],
  },
  {
    id: 'unten', when: (c) => before(c).move === 'down', place: () => 'Kabine · Nach dem Abstieg', title: 'Von vorn',
    told: () => 'Drei Haken sind leer. Wer noch da ist, zählt nicht laut nach.',
    lines: (c) => [boss(c, 'Wer hier sitzt, ist geblieben. Das ist mehr wert als jede Rede. Jetzt holen wir es uns zurück.')],
    options: [
      { id: 'own', label: 'Verantwortung nehmen', hint: 'Du warst dabei, du sagst es laut', tasks: ['point', 'passes', 'win'], effect: () => ({ trust: 6, bond: 1 }), after: (c) => `Keiner widerspricht. ${surname(rivalOf(c))} nickt als Erster.` },
      { id: 'new', label: 'Nach vorn schauen', hint: 'Das alte Jahr bleibt draußen', tasks: ['shots', 'goal', 'win'], effect: () => ({ form: 10 }), after: () => 'Du hängst das alte Trikot in den Spind und machst ihn zu.' },
    ],
  },
  {
    id: 'weiter', place: (c) => `Kabine · Saison ${c.season}`, title: 'Alles auf null',
    told: () => 'Gleiche Kabine, gleicher Haken. Nur die Tabelle ist wieder leer.',
    lines: (c) => [boss(c, 'Letztes Jahr steht im Buch. Dieses Jahr steht noch nichts drin. Fang an zu schreiben.'), mate(c, 'Diesmal mit meinem Namen oben.')],
    options: [
      { id: 'calm', label: 'Ruhig anfangen', hint: 'Die Saison ist lang genug', tasks: ['passes', 'hold', 'clean'], effect: () => ({ fatigue: -8, trust: 2 }), after: () => 'Du atmest einmal durch. Dann bindest du den zweiten Schuh.' },
      { id: 'fire', label: 'Sofort da sein', hint: 'Der erste Eindruck zählt auch im neuen Jahr', tasks: ['shots', 'point', 'win'], effect: () => ({ form: 9, fatigue: 5 }), after: () => '„So will ich das im Februar auch noch sehen.“' },
    ],
  },
];

const PLAYOFFS: Chapter[] = [
  {
    id: 'halb', when: (c) => stage(c) === 'semi', place: () => 'Kabine · Halbfinale', title: 'Zwei Siege noch',
    told: () => 'Draußen klopfen sie schon auf die Bande. Hier drin hört man das Tape reißen.',
    lines: (c) => [boss(c, `${foe(c)} hat heute genauso Angst wie ihr. Wer es zuerst vergisst, gewinnt.`)],
    options: [
      { id: 'speak', label: 'Etwas sagen', hint: 'Wirkt stärker, wenn die Kabine hinter dir steht', tasks: ['point', 'clean'], effect: (c) => ({ form: c.bond >= 1 ? 14 : 6 }), after: (c) => (c.bond >= 1 ? `${surname(rivalOf(c))} schlägt mit dem Schläger auf den Boden. Dann alle.` : 'Ein paar nicken. Einer bindet den Schuh noch einmal neu. Es reicht.') },
      { id: 'quiet', label: 'Still bleiben', hint: 'Kraft sparen, Trainer hören', tasks: ['passes', 'clean'], effect: () => ({ trust: 4, fatigue: -8 }), after: () => 'Du zählst die Schrauben an der Tür. Bei elf geht sie auf.' },
    ],
  },
  {
    id: 'zitter', when: (c) => stage(c) === 'qualifier', place: () => 'Kabine · Zwischenrunde', title: 'Der letzte Platz',
    told: () => 'Die Tabelle hängt noch. Ganz unten steht ihr. Niemand nimmt sie ab.',
    lines: (c) => [boss(c, `Heute ${foe(c)}. Gewinnen wir, ist es fast vergessen. Verlieren wir, wird das nächste Spiel sehr lang.`)],
    options: [
      { id: 'fight', label: 'Jede Scheibe', hint: 'Kratzen und beißen', tasks: ['takeaways', 'win'], effect: () => ({ form: 8, fatigue: 6 }), after: () => '„Das ist kein schönes Eishockey. Das ist genau das richtige.“' },
      { id: 'cool', label: 'Kopf kühl halten', hint: 'Einfache Pässe, keine Strafen', tasks: ['passes', 'powerplay', 'clean'], effect: () => ({ trust: 3, fatigue: -6 }), after: () => 'Du denkst nur bis zum ersten Pass. Weiter muss man heute nicht denken.' },
    ],
  },
  {
    id: 'finale', when: (c) => stage(c) === 'final', place: (c) => `Kabine · Finale der ${LEAGUE_NAMES[c.tiers[c.club]]}`, title: 'Sechzig Meter Eis',
    told: () => 'Der Pokal steht im Gang unter einem Handtuch. Alle tun so, als hätten sie ihn nicht gesehen.',
    lines: (c) => [
      boss(c, 'Ich habe zwei Reden vorbereitet. Beide waren schlecht. Geht raus und spielt.'),
      mate(c, c.bond >= 1 ? 'Heute ist mir egal, wer von uns anfängt. Hauptsache, einer trifft.' : 'Wenn du heute fehlst, fehlst du uns beiden.'),
    ],
    options: [
      { id: 'team', label: 'Für die Reihe', hint: 'Der Pass vor dem Pass', tasks: ['passes', 'clean', 'win'], effect: () => ({ form: 8, trust: 3 }), after: () => 'Ihr stoßt die Handschuhe aneinander, einer nach dem anderen.' },
      { id: 'self', label: 'Selbst entscheiden', hint: 'Du willst die Scheibe', tasks: ['shots', 'point', 'win'], effect: () => ({ form: 11, fatigue: 4 }), after: () => '„Dann nimm sie. Aber gib sie nicht wieder her.“' },
    ],
  },
  {
    id: 'bronze', when: (c) => stage(c) === 'third', place: () => 'Kabine · Spiel um Platz 3', title: 'Trotzdem',
    told: () => 'Keiner wollte dieses Spiel. Jetzt sind alle da.',
    lines: (c) => [boss(c, 'Der Dritte fährt mit einem Sieg in den Sommer, der Vierte mit zwei Niederlagen. Sucht es euch aus.')],
    options: [
      { id: 'pride', label: 'Mit Stolz', hint: 'Alles, was noch da ist', tasks: ['point', 'win'], effect: () => ({ form: 9, fatigue: 5 }), after: () => 'Du ziehst den Helm fester als sonst.' },
      { id: 'learn', label: 'Etwas ausprobieren', hint: 'Heute darf ein Fehler passieren', tasks: ['passes', 'shots'], effect: () => ({ skills: { skating: 1, passing: 1 } }), after: () => '„Wenn nicht heute, wann dann.“' },
    ],
  },
  {
    id: 'klasse', when: (c) => stage(c) === 'relegation', place: () => 'Kabine · Relegation', title: 'Drin bleiben',
    told: () => 'In der Kabine nebenan singen sie. Für die ist es das größte Spiel des Jahres. Für euch auch.',
    lines: (c) => [boss(c, `${foe(c)} will eure Plätze, eure Halle, eure Liga. Lasst es nicht höflich ablaufen.`), mate(c, 'Heute kein Streit um die Reihe. Heute alle.')],
    options: [
      { id: 'wall', label: 'Hinten zumachen', hint: 'Kein Gegentor, dann reicht eins', tasks: ['takeaways', 'shield', 'win'], effect: () => ({ trust: 4, skills: { defence: 1 } }), after: () => '„Eins zu null ist heute das schönste Ergebnis der Welt.“' },
      { id: 'storm', label: 'Sofort Druck', hint: 'Sie sollen gar nicht erst daran glauben', tasks: ['shots', 'point', 'win'], effect: () => ({ form: 11, fatigue: 6 }), after: () => 'Ihr seid zu früh am Tor zum Eis. Der Ordner muss lachen und macht auf.' },
    ],
  },
  {
    id: 'kehraus', when: (c) => stage(c) === 'friendly', place: () => 'Kabine · Abschlussspiel', title: 'Kehraus',
    told: (c) => `Tiefer geht es nicht mehr, also geht es heute um nichts. ${foe(c)} kommt zum Abschluss vorbei und will es wissen.`,
    lines: (c) => [boss(c, 'Um nichts spielt man am ehrlichsten. Ich schreibe trotzdem mit.')],
    options: [
      { id: 'show', label: 'Sich zeigen', hint: 'Auf der Tribüne sitzen heute andere Trainer', tasks: ['shots', 'powerplay'], effect: () => ({ form: 9 }), after: () => 'In Reihe drei klappt jemand ein Notizbuch auf.' },
      { id: 'thanks', label: 'Danke sagen', hint: 'Für die, die auch im Winter gekommen sind', tasks: ['passes', 'win'], effect: () => ({ trust: 4, bond: 1 }), after: () => 'Ihr fahrt eine Runde an der Bande entlang, bevor das Spiel überhaupt anfängt.' },
    ],
  },
];

const STOCK: Chapter[] = [
  {
    id: 'schmerz', soon: true, when: (c) => c.sore > 0, place: () => 'Behandlungsraum · Vor dem Aufwärmen', title: 'Die Schulter',
    told: () => 'Der Schlag sitzt noch. Beim Anziehen merkst du es zuerst.',
    lines: (c) => [boss(c, 'Ich sehe, wie du den Arm hältst. Geht es, oder sagst du nur, dass es geht?')],
    options: [
      { id: 'rest', label: 'Ehrlich sein', hint: 'Heute zweite Reihe, dafür ist es ausgeheilt', tasks: ['passes', 'short', 'clean'], effect: () => ({ sore: -3, trust: 2, second: true }), after: () => '„Danke. Einen halben Spieler kann ich nicht gebrauchen. Einen ganzen nächste Woche schon.“' },
      { id: 'bite', label: 'Auf die Zähne beißen', hint: 'Du spielst angeschlagen weiter', tasks: ['passes', 'clean', 'win'], effect: () => ({ form: 6 }), after: () => 'Du ziehst das Trikot mit links über. Keiner sagt etwas.' },
    ],
  },
  {
    id: 'wiedersehen', soon: true, when: former, arena: true, place: (c) => (home(c) ? 'Eisfläche · Aufwärmen' : `${foe(c)} · Spielereingang`), title: 'Bekannte Gesichter',
    told: (c) => `${foe(c)}. Du kennst jeden Laufweg, und sie kennen deine.`,
    lines: (c) => [
      ...(opponentOf(c) === 'SCR' ? [{ who: 'Carsten', says: 'Ich sitze heute neutral. Also ungefähr.' }] : []),
      boss(c, 'Wenn du heute zu viel willst, freuen sie sich. Wenn du zu wenig willst, auch.'),
    ],
    options: [
      { id: 'hands', label: 'Hinübergehen', hint: 'Erst Hände schütteln, dann spielen', tasks: ['passes', 'point', 'clean'], effect: () => ({ form: 5, fatigue: -5 }), after: () => 'Zwei Minuten lang ist es wie früher. Dann pfeift jemand, und es ist wie heute.', moment: (c) => `Spiel gegen den alten Verein ${foe(c)}` },
      { id: 'show', label: 'Es ihnen zeigen', hint: 'Sie sollen wissen, was sie verloren haben', tasks: ['shots', 'goal', 'win'], effect: () => ({ form: 10, fatigue: 5 }), after: () => 'Du schaust nicht hinüber. Das merken sie.', moment: (c) => `Spiel gegen den alten Verein ${foe(c)}` },
    ],
  },
  {
    id: 'muede', soon: true, when: (c) => c.fatigue >= 55, place: () => 'Kabine · Morgens', title: 'Schwere Beine',
    told: () => 'Die Treppe zur Halle hat heute doppelt so viele Stufen.',
    lines: (c) => [boss(c, 'Ich kann dir frei geben. Oder du sagst mir, dass du es nicht brauchst.')],
    options: [
      { id: 'sleep', label: 'Frei nehmen', hint: 'Viel Energie, etwas weniger Vertrauen', tasks: ['passes', 'short', 'clean'], effect: () => ({ fatigue: -28, trust: -2 }), after: () => 'Du schläfst elf Stunden. Danach ist es wieder eine normale Treppe.' },
      { id: 'run', label: 'Weitermachen', hint: 'Vertrauen und Beinarbeit, wenig Energie', tasks: ['takeaways', 'point', 'win'], effect: () => ({ trust: 5, fatigue: 5, skills: { skating: 1 } }), after: () => '„Stur. Mag ich. Aber ich sehe es, wenn du langsamer wirst.“' },
    ],
  },
  {
    id: 'bank', soon: true, when: (c) => lineOf(c) === 2 && c.trust < needsFor(c), place: () => 'Trainerbüro · Die Tür steht offen', title: 'Zweite Reihe',
    told: (c) => `Auf dem Zettel an der Wand steht ${surname(rivalOf(c))} oben. Du unten.`,
    lines: (c) => [boss(c, 'Du willst wissen, warum. Frag, oder zeig es mir. Beides geht.')],
    options: [
      { id: 'ask', label: 'Um die Chance bitten', hint: 'Heute fängst du an. Er wird genau hinschauen', tasks: ['shots', 'point', 'win'], effect: () => ({ first: true }), after: () => '„Gut. Heute oben. Ob es morgen auch so ist, liegt an dir.“', moment: () => 'Um den Platz gebeten und ihn bekommen' },
      { id: 'earn', label: 'Es sich verdienen', hint: 'Zweite Reihe, aber mit Vertrauen', tasks: ['takeaways', 'short', 'clean'], effect: () => ({ trust: 6, skills: { defence: 1 } }), after: () => '„Das höre ich selten. Mach weiter so, dann hängt da bald ein anderer Zettel.“' },
    ],
  },
  {
    id: 'spitze', soon: true, when: (c) => c.matchday >= 3 && rank(c) <= 2 && standings(c).slice(0, 2).some((r) => r.club === opponentOf(c)), arena: true, place: () => 'Halle · Alle Karten verkauft', title: 'Erster gegen Zweiter',
    lines: (c) => [boss(c, `${foe(c)} steht da, wo wir stehen wollen. Oder umgekehrt. Heute wissen wir es.`)],
    options: [
      { id: 'press', label: 'Vorn anlaufen', hint: 'Sie nicht ins Spiel kommen lassen', tasks: ['takeaways', 'point', 'win'], effect: () => ({ form: 8, fatigue: 6 }), after: () => '„Dann aber alle drei. Einer allein ist nur spazieren.“' },
      { id: 'wait', label: 'Auf den Fehler warten', hint: 'Geduld, dann schnell', tasks: ['conceded', 'shots', 'clean'], effect: () => ({ trust: 3, fatigue: -4 }), after: () => '„Wer oben steht, wird ungeduldig. Ihr nicht.“' },
    ],
  },
  {
    id: 'keller', soon: true, when: (c) => c.matchday >= 3 && rank(c) === 5, place: () => 'Kabine · Tabellenletzter', title: 'Unten drin',
    lines: (c) => [boss(c, 'Schaut nicht auf die Tabelle. Schaut auf den nächsten Wechsel. Der ist klein genug.')],
    options: [
      { id: 'simple', label: 'Einfach spielen', hint: 'Kurze Wechsel, kurze Pässe', tasks: ['passes', 'hold', 'clean'], effect: () => ({ trust: 4, form: 3 }), after: () => 'Beim Hinausgehen tippt ihr alle einmal an den Türrahmen. Seit heute.' },
      { id: 'risk', label: 'Etwas riskieren', hint: 'So wie bisher reicht es nicht', tasks: ['shots', 'goal', 'win'], effect: () => ({ form: 9, fatigue: 4 }), after: () => '„Meinetwegen. Schlechter als Letzter geht nicht.“' },
    ],
  },
  {
    id: 'binde', soon: true, when: (c) => c.season >= 3 && c.trust >= 75 && !remembers(c, 'kapitaen'), place: () => 'Trainerbüro · Nach dem Training', title: 'Ein Buchstabe',
    told: (c) => `Auf dem Tisch liegt ein aufgenähtes C. ${coachName(c)} schiebt es dir hin.`,
    lines: (c) => [boss(c, 'Die anderen haben schon Ja gesagt. Fehlst noch du.')],
    options: [
      { id: 'take', label: 'Annehmen', hint: 'Mehr Lohn für Saisonziele, solange du hier bleibst', tasks: ['point', 'passes', 'win'], effect: () => ({ trust: 3, fatigue: 4, remember: 'kapitaen' }), after: () => 'Es sind drei Gramm Stoff. Das Trikot fühlt sich trotzdem anders an.', moment: (c) => `Kapitän bei ${club(c.club).name}` },
      { id: 'pass', label: 'Weitergeben', hint: 'Ein anderer wartet schon länger darauf', tasks: ['passes', 'clean', 'win'], effect: () => ({ bond: 2, form: 6 }), after: (c) => `Du legst es ${surname(rivalOf(c))} auf die Tasche und gehst duschen.`, moment: (c) => `Die Binde an ${surname(rivalOf(c))} weitergegeben` },
    ],
  },
  {
    id: 'junior2', soon: true, when: (c) => longAgo(c, 'junior') && !remembers(c, 'junior2'), place: () => 'Kabine · Ein neuer alter Name', title: 'Der Junge von damals',
    told: () => 'Er ist einen Kopf größer und trägt immer noch deinen alten Schläger. Heute trainiert er zum ersten Mal bei den Großen mit.',
    lines: () => [{ who: 'Der Junge', says: 'Weißt du noch, die Stunde nach dem Training? Ich schulde dir eine.' }],
    options: [
      { id: 'hour', label: 'Die Stunde einlösen', hint: 'Diesmal zeigt er dir etwas', tasks: ['passes', 'point', 'clean'], effect: () => ({ skills: { passing: 2, skating: 1 }, form: 5, remember: 'junior2' }), after: () => 'Er ist schneller als du damals. Du sagst es ihm nicht. Er weiß es.', moment: () => 'Die Stunde mit dem Jungen von damals' },
      { id: 'on', label: 'Behalt sie', hint: 'Er soll sie dem Nächsten geben', tasks: ['takeaways', 'passes', 'clean'], effect: () => ({ trust: 5, form: 8, remember: 'junior2' }), after: () => 'Hinter ihm steht schon einer mit einem viel zu großen Helm.', moment: () => 'Eine Schuld weitergereicht' },
    ],
  },
  {
    id: 'anruf', when: (c) => c.matchday >= 3, place: () => 'Parkplatz · Nach dem Training', title: 'Eine fremde Nummer',
    told: () => 'Dreimal hat das Telefon gebrummt. Beim vierten Mal gehst du ran.',
    lines: () => [{ who: 'Ein Berater', says: 'Es gibt einen Verein, der dich im Sommer will. Sag nur, ob ich weiterreden soll.' }],
    options: [
      { id: 'listen', label: 'Weiterreden lassen', hint: 'Besseres Angebot im Sommer. Hier spricht es sich herum', tasks: ['shots', 'point', 'win'], effect: () => ({ trust: -5, remember: 'berater' }), after: (c) => `Am nächsten Morgen weiß es ${coachName(c)} schon. Gesagt hat es ihm keiner.`, moment: () => 'Mit einem anderen Verein gesprochen' },
      { id: 'hang', label: 'Auflegen', hint: 'Der eigene Verein merkt sich das beim Vertrag', tasks: ['passes', 'clean', 'win'], effect: () => ({ trust: 5, remember: 'treu' }), after: () => 'Du steckst das Telefon weg. Hinter dir fällt eine Autotür zu. Er hat alles gehört.', moment: () => 'Einem anderen Verein abgesagt' },
    ],
  },
  {
    id: 'doppel', place: () => 'Kabine · Aufstellung', title: 'Mehr Eis',
    lines: (c) => [boss(c, 'Mir fehlt heute einer. Ich könnte deine Reihe länger draußen lassen. Es kostet dich Beine, das weißt du.')],
    options: [
      { id: 'more', label: 'Länger draußen bleiben', hint: (c) => `Mehr Eiszeit. Verletzungsrisiko ${strain(c)} %`, tasks: ['shots', 'point', 'win'], effect: () => ({ trust: 5 }), risk: strain, after: () => '„Wenn du nichts mehr siehst, kommst du runter. Nicht vorher und nicht nachher.“' },
      { id: 'same', label: 'Bei deinen Wechseln bleiben', hint: 'Frisch bleiben', tasks: ['passes', 'short', 'clean'], effect: () => ({ form: 5, fatigue: -6 }), after: () => '„Auch eine Antwort. Dann will ich aber kurze Wechsel sehen.“' },
    ],
  },
  {
    id: 'junior', when: (c) => !remembers(c, 'junior'), place: () => 'Eishalle · Nach dem Training', title: 'Der Junge mit dem Schläger',
    told: () => 'Der Jüngste im Kader steht noch auf dem Eis. Er wartet, bis alle weg sind, und fragt dann.',
    lines: () => [{ who: 'Der Junge', says: 'Zeigst du mir, wie du dich an der Bande drehst? Nur einmal.' }],
    options: [
      { id: 'help', label: 'Bleiben', hint: 'Kostet dich eine Stunde. Er vergisst sie nicht', tasks: ['passes', 'short', 'clean'], effect: () => ({ fatigue: 8, trust: 3, remember: 'junior' }), after: () => 'Aus einmal wird eine Stunde. Am Ende dreht er sich schneller als du.', moment: () => 'Eine Stunde für den Jüngsten im Kader' },
      { id: 'self', label: 'An dir arbeiten', hint: 'Du hast selbst genug zu tun', tasks: ['shots', 'point', 'clean'], effect: () => ({ skills: { shooting: 1, skating: 1 } }), after: () => 'Er übt allein weiter. Du hörst es noch vom Parkplatz aus.' },
    ],
  },
  {
    id: 'fehler', when: (c) => c.reports.length > 0 && !won(last(c)), place: () => 'Videoraum · Licht aus', title: 'Noch einmal zurück',
    told: () => 'Das Gegentor läuft zum dritten Mal. Beim dritten Mal wird es nicht besser.',
    lines: (c) => [boss(c, 'Da fehlt einer. Ich will keinen Namen. Ich will wissen, ob es derjenige selbst sieht.')],
    options: [
      { id: 'mine', label: 'Das war meiner', hint: 'Auch wenn es nicht nur deiner war', tasks: ['takeaways', 'shield', 'clean'], effect: () => ({ trust: 5, bond: 1, form: -3 }), after: (c) => `${surname(rivalOf(c))} schaut kurz herüber und dann schnell wieder auf die Leinwand.` },
      { id: 'look', label: 'Genau hinschauen', hint: 'Laufweg für Laufweg', tasks: ['takeaways', 'passes', 'win'], effect: () => ({ skills: { defence: 2 }, bond: -1 }), after: () => 'Du findest drei Fehler. Zwei davon sagst du laut.' },
    ],
  },
  {
    id: 'lauf', when: (c) => won(last(c)) && won(last(c, 2)), place: () => 'Kabine · Zwei Siege in Folge', title: 'Ein Lauf',
    lines: (c) => [boss(c, 'Ihr habt dieselben Socken an wie letzte Woche. Ich sage nichts dazu.')],
    options: [
      { id: 'same', label: 'Nichts ändern', hint: 'Auch nicht die Socken', tasks: ['passes', 'clean', 'win'], effect: () => ({ form: 9 }), after: () => 'Gleicher Platz, gleiche Reihenfolge, linker Schuh zuerst.' },
      { id: 'more', label: 'Nachlegen', hint: 'Gerade jetzt härter trainieren', tasks: ['shots', 'point', 'win'], effect: () => ({ skills: { shooting: 1, skating: 1 }, fatigue: 8 }), after: () => '„Wenn es läuft, lernt man am schnellsten. Das glaubt nur keiner.“' },
    ],
  },
  {
    id: 'wette', place: () => 'Eishalle · Letzte zehn Minuten', title: 'Die Wette',
    lines: (c) => [mate(c, c.bond >= 1 ? 'Zehn Schüsse. Wer verliert, trägt beide Taschen. Wie immer.' : 'Zehn Schüsse. Wer verliert, trägt beide Taschen. Oder traust du dich nicht?')],
    options: [
      { id: 'bet', label: 'Annehmen', hint: 'Schuss üben, Beine lassen', tasks: ['shots', 'point', 'clean'], effect: () => ({ bond: 1, fatigue: 7, skills: { shooting: 1 } }), after: () => 'Sieben zu sieben. Am Ende trägt jeder die Tasche vom anderen.' },
      { id: 'skip', label: 'Heute nicht', hint: 'Frisch bleiben für das Spiel', tasks: ['passes', 'short', 'clean'], effect: () => ({ bond: -1, fatigue: -9 }), after: (c) => `${surname(rivalOf(c))} schießt allein. Man hört jeden Pfosten.` },
    ],
  },
  {
    id: 'kinder', when: home, arena: true, place: () => 'Bande · Nach dem Aufwärmen', title: 'Kleine Handschuhe',
    told: () => 'An der Scheibe drücken sich dreißig Kinder die Handschuhe platt. Eines hat deine Nummer auf dem Rücken, mit Filzstift.',
    lines: (c) => [boss(c, 'Fünf Minuten. Dann will ich dich in der Kabine sehen.')],
    options: [
      { id: 'sign', label: 'Hingehen', hint: 'Gibt Schwung, kostet Ruhe', tasks: ['shots', 'point', 'win'], effect: () => ({ form: 8, fatigue: 3 }), after: () => 'Der Filzstift ist fast leer. Für eine Unterschrift reicht er noch.' },
      { id: 'focus', label: 'Winken und weiter', hint: 'Der Kopf ist schon im Spiel', tasks: ['hold', 'passes', 'clean'], effect: () => ({ trust: 3, fatigue: -6 }), after: () => 'Du winkst mit dem Schläger. Dreißig Handschuhe winken zurück.' },
    ],
  },
  {
    id: 'bus', when: (c) => !home(c), arena: true, place: (c) => `Mannschaftsbus · Richtung ${foe(c)}`, title: 'Letzte Reihe',
    told: (c) => `Hinten spielen sie Karten. ${surname(rivalOf(c))} hält einen Platz frei, vielleicht für dich, vielleicht für die Tasche.`,
    lines: (c) => [mate(c, 'Verlierer holt beim nächsten Halt Kaffee.')],
    options: [
      { id: 'cards', label: 'Mitspielen', hint: 'Gut für die Reihe, schlecht für den Schlaf', tasks: ['passes', 'point', 'clean'], effect: () => ({ bond: 1, form: 5, fatigue: 4 }), after: () => 'Du holst sechs Kaffee. Beim siebten Mal gewinnst du.' },
      { id: 'sleep', label: 'Augen zu', hint: 'Ankommen und wach sein', tasks: ['shots', 'takeaways', 'clean'], effect: () => ({ fatigue: -14 }), after: () => 'Als du aufwachst, liegt deine Jacke anders. Jemand hat sie dir umgelegt.' },
    ],
  },
  {
    id: 'carsten', place: () => 'Küche · Sonntagabend', title: 'Carsten ruft an',
    told: () => 'Er sagt nie Hallo. Er fängt einfach an.',
    lines: (c) => [{ who: 'Carsten', says: won(last(c)) ? 'Gewonnen, ja. Aber dein zweiter Wechsel im letzten Drittel. Reden wir darüber?' : 'Ich hab es gesehen. Willst du reden oder willst du hören, dass es schon wird?' }],
    options: [
      { id: 'advice', label: 'Darüber reden', hint: 'Er hat mitgeschrieben', tasks: ['passes', 'powerplay', 'clean'], effect: () => ({ skills: { passing: 1, defence: 1 } }), after: () => '„So, jetzt weißt du es. Iss etwas Ordentliches.“ Dann legt er auf.' },
      { id: 'chat', label: 'Vom Leben erzählen', hint: 'Einmal nicht über Eishockey', tasks: ['shots', 'point', 'clean'], effect: () => ({ form: 8, fatigue: -4 }), after: () => 'Er hat jetzt einen Garten. Er brüllt die Tomaten an, sagt er. Sie wachsen.' },
    ],
  },
  {
    id: 'schlaeger', place: () => 'Materialraum · Zwischen Tape und Kufen', title: 'Der neue Schläger',
    told: () => 'Der Zeugwart legt zwei Schläger auf den Tisch. Einer ist neu, einer hat schon alles gesehen.',
    lines: () => [{ who: 'Zeugwart', says: 'Der neue ist besser. Aber er kennt dich noch nicht.' }],
    options: [
      { id: 'new', label: 'Den neuen nehmen', hint: 'Besserer Schuss, erst einmal ungewohnt', tasks: ['shots', 'passes', 'clean'], effect: () => ({ skills: { shooting: 2 }, form: -4 }), after: () => 'Die ersten zehn Schüsse gehen an die Scheibe. Der elfte nicht.' },
      { id: 'old', label: 'Beim alten bleiben', hint: 'Er liegt, wie er liegt', tasks: ['passes', 'point', 'clean'], effect: () => ({ form: 7 }), after: () => 'Frisches Tape, dreimal um den Griff. Er riecht wie immer.' },
    ],
  },
  {
    id: 'eisfrei', place: () => 'Parkplatz · Die Halle bleibt zu', title: 'Kein Eis',
    told: () => 'Die Eismaschine steht quer im Tor und rührt sich nicht. Training fällt aus. Eigentlich.',
    lines: (c) => [boss(c, 'Der Berg hinter der Halle ist nicht kaputt. Wer mag.')],
    options: [
      { id: 'hill', label: 'Den Berg hinauf', hint: 'Beine für das letzte Drittel', tasks: ['takeaways', 'short', 'win'], effect: () => ({ skills: { skating: 2 }, fatigue: 9, trust: 2 }), after: () => 'Oben sieht man die ganze Stadt. Unten hört man die Eismaschine wieder.' },
      { id: 'home', label: 'Nach Hause', hint: 'Ein freier Tag ist ein freier Tag', tasks: ['passes', 'shots', 'clean'], effect: () => ({ fatigue: -16 }), after: () => 'Du kochst, zum ersten Mal seit Wochen. Es brennt nur ein bisschen an.' },
    ],
  },
];

const ALL = [...OPENERS, ...PLAYOFFS, ...STOCK];

/** Ids of the scenes already told this season. */
export const toldScenes = (c: Career) => Object.values(c.decisions).map((d) => d.split('.')[0]);

/** The same scene for the same career, however often the page is loaded. */
export function chapterFor(c: Career): Chapter {
  const fits = (x: Chapter) => !x.when || x.when(c);
  if (c.matchday === 1) return OPENERS.find(fits)!;
  if (c.matchday > leagueDays(c)) return PLAYOFFS.find(fits)!;
  const told = toldScenes(c);
  const open = STOCK.filter((x) => fits(x) && !told.includes(x.id));
  const urgent = open.filter((x) => x.soon);
  const recent = before(c).scenes;
  const unheard = open.filter((x) => !recent.includes(x.id));
  const pool = urgent.length ? urgent : unheard.length ? unheard : open.length ? open : STOCK.filter(fits);
  return pool[fixtureSeed(c, `scene${c.season}-${c.matchday}`) % pool.length];
}

/** What was decided for a matchday of a later season: `scene.option` and, where there is one, the risk. */
export function chosenOn(c: Career, day = c.matchday) {
  const [scene, option, risk] = (c.decisions[`day${day}`] ?? '').split('.');
  const chapter = ALL.find((x) => x.id === scene);
  const found = chapter?.options.find((o) => o.id === option);
  return chapter && found ? { chapter, option: found, risk: Number(risk) || 0 } : null;
}

const pick = <T>(c: Career, word: string, list: T[]) => list[fixtureSeed(c, word) % list.length];

/** What the coach and the rival say after a match of a later season. */
export function laterReactions(c: Career, r: Report): Line[] {
  const did = (id: TaskId) => !!r.tasks?.find((t) => t.id === id)?.done;
  const victory = r.us > r.them;
  const ahead = !!r.duel && r.duel[0] > r.duel[1];
  const all = !!r.tasks?.length && r.tasks.every((t) => t.done);
  const close = Math.abs(r.us - r.them) === 1;
  const coach =
    all && victory ? ['Gewonnen, und jede Aufgabe erledigt. Ich suche noch, worüber ich schimpfen kann.', 'Genau so. Ich habe heute zweimal gesessen, das passiert mir sonst nie.']
    : all ? ['Du hast gemacht, was ich wollte. Heute hat es nicht gereicht. Das liegt nicht an dir.', 'Deine Aufgaben waren sauber. Der Rest kommt, wenn das jeder macht.']
    : victory && close ? ['Ein Tor Unterschied. Das ist kein Glück, das ist Arbeit. Meistens.', 'Knapp gewonnen heißt: Nächstes Mal machen wir es früher zu.']
    : victory ? ['Klarer Sieg. Deine Aufgaben habe ich trotzdem nachgezählt.', 'Gewonnen. Morgen reden wir über den Teil, der mir nicht gefallen hat.']
    : close ? ['Ein Tor. Irgendwo da draußen liegt es noch. Wir gehen es suchen.', 'So knapp, dass ich heute nicht schlafe. Du auch nicht, hoffe ich.']
    : ['Das war nichts. Sag ich einmal, dann nicht mehr.', 'Die waren besser. Das darf passieren. Zweimal darf es nicht passieren.'];
  const rival =
    c.bond >= 2 ? (ahead ? ['Du warst besser. Ich geb das nur einmal zu.', 'Wenn schon hinter jemandem, dann hinter dir.'] : ['Heute ich, nächstes Mal du. So kommen wir beide weiter.', 'Ich trag dir die Tasche. Einmal.'])
    : c.bond <= -2 ? (ahead ? ['Genieß es.', 'Zufall hat auch einen guten Tag.'] : ['Siehst du die Zahl da oben? Das bin ich.', 'Manche reden, manche spielen.'])
    : ahead ? ['Gut. Dann eben beim nächsten Mal.', 'Der Punkt geht an dich.'] : ['Der Platz ist noch warm. Von mir.', did('passes') ? 'Deine Pässe waren gut. Der Rest war meiner.' : 'Heute hatte ich die besseren Wechsel.'];
  return [boss(c, pick(c, `${r.fixtureId}-coach`, coach)), mate(c, pick(c, `${r.fixtureId}-rival`, rival))];
}

/** How a later season ends. */
export function laterEnding(c: Career): Ending {
  const { place, relegated } = placement(c)!;
  const tier = c.tiers[c.club];
  const league = LEAGUE_NAMES[tier];
  const left = c.contract.years - 1;
  const contract = left > 0 ? `Dein Vertrag läuft noch ${left === 1 ? 'eine Saison' : `${left} Saisons`}` : 'Dein Vertrag endet im Sommer';
  const friend = c.bond >= 1;
  const own = !lastReportOf(c)?.auto;
  const make = (id: Ending['id'], title: string, where: string, says: string, other: string, coda: string): Ending => ({
    id, title, place: where, contract, lines: [boss(c, says), mate(c, other)], coda,
  });
  if (place === 1) {
    return make('champion', tier === 1 ? 'Ganz oben' : 'Aufgestiegen', `Meister der ${league}`,
      !own ? 'Der Pokal ist da, und die Mannschaft hat ihn geholt. Beim nächsten will ich dich bis zum Schluss auf dem Eis sehen.'
      : tier === 1 ? 'Höher geht es nicht. Das Schwere kommt jetzt: noch einmal Lust darauf haben.' : `Meister. Und im Herbst spielen wir in der ${LEAGUE_NAMES[(tier - 1) as 1 | 2]}. Schlaf dich aus.`,
      friend ? 'Halt du ihn links, ich rechts. Allein ist er zu schwer.' : 'Gut gespielt. Ja, du hast richtig gehört.',
      'Der Pokal fährt auf dem Beifahrersitz nach Hause. Angeschnallt.');
  }
  if (relegated) {
    return make('apprentice', 'Abgestiegen', `Abstieg aus der ${league}`, 'Heute sagt keiner etwas Kluges. Wer im Herbst wieder hier sitzt, meint es ernst.',
      friend ? 'Egal, was du im Sommer machst: Ich versteh es.' : 'Jetzt schaut jeder erst einmal nach sich.', 'In der Halle gehen die Lichter aus, eine Reihe nach der anderen. Du wartest bis zur letzten.');
  }
  if (place <= 3 || c.trust >= 70) {
    return make('arrived', place === 2 ? 'Einer fehlt noch' : 'Ein gutes Jahr', `Platz ${place} · ${league}`,
      place === 2 ? 'Zweiter ist der, an den sich keiner erinnert. Außer wir. Wir erinnern uns.' : 'Kein Pokal, aber eine Mannschaft. Das eine kommt nicht ohne das andere.',
      friend ? 'Nächstes Jahr wieder nebeneinander?' : 'Du bist gar nicht so übel. Für die zweite Reihe.', 'Am schwarzen Brett hängt noch der alte Spielplan. Jemand hat ein Herz darauf gemalt.');
  }
  return make('apprentice', 'Noch nicht', `Platz ${place} · ${league}`, 'Du hast gezeigt, dass du es kannst. Aber nicht oft genug, dass ich es glauben muss.',
    friend ? 'Ich trainier im Sommer am Berg. Kommst du mit?' : 'Bis zum Herbst. Oder auch nicht.', 'Du nimmst den Schläger mit nach Hause. Der Sommer ist lang genug.');
}

export const seasonOver = (c: Career) => c.matchday > seasonDays(c) && !!placement(c);
