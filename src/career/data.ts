import { member } from '../sim/roster';
import type { Identity, Member, Position, Role, Skills, Style, Tactic } from '../sim/types';

/** Everything here is invented and provisional until James delivers season and balance data. */
export type ClubId =
  | 'ADL' | 'RAB' | 'SIL' | 'EKR' | 'FAL'
  | 'SCR' | 'NOR' | 'TAL' | 'STE' | 'MOR'
  | 'WIN' | 'LIN' | 'AUE' | 'BIR' | 'HIN';

/** 1 is the highest. The three leagues exist only in this game. */
export type Tier = 1 | 2 | 3;
export const LEAGUE_NAMES: Record<Tier, string> = { 1: 'Gipfelliga', 2: 'Bergliga', 3: 'Talliga' };

export interface Club {
  id: ClubId;
  name: string;
  tier: Tier; // where it plays in the first season
  coach: string;
  skills: Skills; // of every skater
  goalie: number;
  tactic: Tactic;
  identity: Identity;
  style: Style;
  kit: { jersey: number; trim: number; dark: number };
  motto: string; // two or three words
  scouting: string; // what the coach says about them
  players: string[]; // six skaters and a goalie
  depth: string[]; // W, D of both lines, for five against five
}

/** What the briefing says about the way a club plays. */
export const IDENTITIES: Record<Identity, { name: string; answer: string }> = {
  balanced: { name: 'Ausgeglichen', answer: 'Keine Schwäche, auf die man warten kann' },
  forecheck: { name: 'Forechecking', answer: 'Zwei stören früh. Der schnelle Pass schlägt beide' },
  trap: { name: 'Kompakt', answer: 'Sie stehen eng. Zieh sie mit Pässen auseinander' },
  counter: { name: 'Konter', answer: 'Einer lauert immer vorn. Keine Scheibe an der blauen Linie verlieren' },
  combination: { name: 'Kombination', answer: 'Sie passen lieber noch einmal. Stell die Wege zu' },
  powerplay: { name: 'Starkes Powerplay', answer: 'Bleib von der Strafbank weg' },
};

const skills = (skating: number, shooting: number, passing: number, defence: number): Skills => ({ skating, shooting, passing, defence });

export const CLUBS: Club[] = [
  {
    id: 'SCR', name: 'SC Riessersee', tier: 2, coach: 'Kammerl', skills: skills(60, 60, 60, 60), goalie: 62, tactic: 'balanced', identity: 'balanced', style: { check: 1, shoot: 1, pass: 1 },
    kit: { jersey: 0x1d5cba, trim: 0xf5f8fc, dark: 0x092b58 }, motto: 'Blau und laut',
    scouting: 'In Garmisch ist es laut, und die geben keine Scheibe verloren. Du weißt das besser als ich.',
    players: ['J. Almsteiner', 'T. Gratwohl', 'L. Kargsattel', 'M. Zirbler', 'F. Lawinger', 'N. Firnhaber', 'S. Karwend'],
    depth: ['R. Klammert', 'A. Partnach', 'E. Wankner', 'D. Loisachner'],
  },
  {
    id: 'NOR', name: 'Nordtal', tier: 2, coach: 'Hartinger', skills: skills(54, 55, 54, 58), goalie: 58, tactic: 'balanced', identity: 'forecheck', style: { check: 1.9, shoot: 1, pass: 0.8 },
    kit: { jersey: 0x3f5a4c, trim: 0xf2efe8, dark: 0x18231d }, motto: 'Hart am Mann',
    scouting: 'Die fahren jeden Check zu Ende. Gib die Scheibe ab, bevor sie da sind.',
    players: ['A. Nordkamm', 'P. Schrofner', 'D. Wildbacher', 'S. Eisgruber', 'K. Talheim', 'R. Moorhuber', 'V. Steinach'],
    depth: ['W. Tannberger', 'X. Ulmbacher', 'Y. Vorderwald', 'Z. Wegscheid'],
  },
  {
    id: 'TAL', name: 'Talheim', tier: 2, coach: 'Moosrainer', skills: skills(60, 62, 62, 64), goalie: 67, tactic: 'defensive', identity: 'trap', style: { check: 1, shoot: 1, pass: 1 },
    kit: { jersey: 0x4a515e, trim: 0xf2efe8, dark: 0x1b1f27 }, motto: 'Dicht hinten',
    scouting: 'Die warten an der Mittellinie auf deinen Fehler. Und ihr Torwart ist der beste der Liga.',
    players: ['B. Ahornleitner', 'C. Rieder', 'E. Gschwend', 'F. Hollerbach', 'G. Kitzsteiner', 'H. Lechtaler', 'I. Murnauer'],
    depth: ['J. Nussdorfer', 'K. Ofterdinger', 'L. Pfaffinger', 'M. Quendler'],
  },
  {
    id: 'STE', name: 'Steinfeld', tier: 2, coach: 'Lindhuber', skills: skills(65, 63, 68, 60), goalie: 62, tactic: 'offensive', identity: 'combination', style: { check: 0.7, shoot: 0.9, pass: 2 },
    kit: { jersey: 0x6b2f36, trim: 0xf2efe8, dark: 0x2a1216 }, motto: 'Schnelle Pässe',
    scouting: 'Der Favorit. Die Scheibe läuft bei denen schneller als du. Stell die Passwege zu, nicht den Mann.',
    players: ['J. Osterfelder', 'K. Plattner', 'L. Quellinger', 'M. Rotwand', 'N. Sonnleitner', 'O. Tannhauser', 'P. Ursprung'],
    depth: ['Q. Aumillner', 'R. Bergsteiner', 'S. Christlinger', 'T. Dornauer'],
  },
  {
    id: 'MOR', name: 'Moorbach', tier: 2, coach: 'Quirin', skills: skills(60, 61, 52, 48), goalie: 53, tactic: 'offensive', identity: 'counter', style: { check: 1, shoot: 1.5, pass: 0.7 },
    kit: { jersey: 0x8a6a34, trim: 0xf2efe8, dark: 0x2b2113 }, motto: 'Alles nach vorn',
    scouting: 'Die schießen von überall und vergessen hinten die Tür. Da gehst du durch.',
    players: ['Q. Vogelsang', 'R. Wettersteiner', 'S. Zunterer', 'T. Alpbacher', 'U. Brandstetter', 'V. Dorfner', 'W. Erlacher'],
    depth: ['X. Fellhorner', 'Y. Grasberger', 'Z. Heubichler', 'A. Isenthaler'],
  },
  {
    // From the league below: only met in the relegation match.
    id: 'WIN', name: 'Wintersberg', tier: 3, coach: 'Seebacher', skills: skills(56, 56, 53, 56), goalie: 58, tactic: 'balanced', identity: 'powerplay', style: { check: 1.7, shoot: 1.4, pass: 0.8 },
    kit: { jersey: 0xe4e2db, trim: 0x22262e, dark: 0x22262e }, motto: 'Nichts zu verlieren',
    scouting: 'Die wollen rauf, wir wollen nicht runter. Mehr musst du über Wintersberg nicht wissen.',
    players: ['X. Achleitner', 'Y. Buchwieser', 'Z. Demmel', 'A. Estermann', 'B. Fichtl', 'C. Gerold', 'D. Hinterseer'],
    depth: ['E. Jungwirth', 'F. Kaltenbach', 'G. Leitgeb', 'H. Mooslechner'],
  },
  {
    id: 'ADL', name: 'Adlerstein', tier: 1, coach: 'Wolfshuber', skills: skills(71, 69, 70, 68), goalie: 70, tactic: 'balanced', identity: 'powerplay', style: { check: 1.2, shoot: 1, pass: 1.2 },
    kit: { jersey: 0x2f4858, trim: 0xe8dcc0, dark: 0x141f26 }, motto: 'Der Serienmeister',
    scouting: 'Die haben auf jeder Position einen, der den Unterschied macht. Macht ihnen die Mitte eng.',
    players: ['A. Brennsteiner', 'B. Dachauer', 'C. Edelhofer', 'D. Fernsebner', 'E. Grindl', 'F. Hochleitner', 'G. Innerkofler'],
    depth: ['H. Notburger', 'I. Oberhauser', 'J. Pfeilstetter', 'K. Quirrenbach'],
  },
  {
    id: 'RAB', name: 'Rabenfels', tier: 1, coach: 'Zangerl', skills: skills(68, 67, 66, 73), goalie: 72, tactic: 'defensive', identity: 'trap', style: { check: 1.6, shoot: 0.9, pass: 0.9 },
    kit: { jersey: 0x3a3340, trim: 0xd9d2c4, dark: 0x18141c }, motto: 'Kommt keiner durch',
    scouting: 'Gegen die schießt du zwanzigmal und triffst einmal. Also schießt zwanzigmal.',
    players: ['H. Jochberger', 'I. Kaltenegger', 'J. Laubichler', 'K. Mitterer', 'L. Niederseer', 'M. Oberwalder', 'N. Pertl'],
    depth: ['O. Rosskopfer', 'P. Schattleitner', 'Q. Trattner', 'R. Ulrichsberger'],
  },
  {
    id: 'SIL', name: 'Silberach', tier: 1, coach: 'Aschbacher', skills: skills(74, 68, 69, 64), goalie: 67, tactic: 'offensive', identity: 'counter', style: { check: 0.7, shoot: 1, pass: 1.6 },
    kit: { jersey: 0x7b8794, trim: 0x1c232b, dark: 0x2a323b }, motto: 'Nur Tempo',
    scouting: 'Die laufen dir davon, wenn du hinterherschaust. Kurze Wechsel, dann hältst du mit.',
    players: ['O. Rainalter', 'P. Sagmeister', 'Q. Thalhammer', 'R. Unterrainer', 'S. Vorderegger', 'T. Weissacher', 'U. Zellhofer'],
    depth: ['V. Wachinger', 'W. Yblacker', 'X. Zirngast', 'Y. Almhofer'],
  },
  {
    id: 'EKR', name: 'Eisenkar', tier: 1, coach: 'Stadlbauer', skills: skills(67, 72, 66, 69), goalie: 69, tactic: 'balanced', identity: 'forecheck', style: { check: 2, shoot: 1.4, pass: 0.7 },
    kit: { jersey: 0x5a4634, trim: 0xe9e1d2, dark: 0x231a12 }, motto: 'Körper und Wucht',
    scouting: 'Da tut jeder Meter weh. Und wenn sie frei sind, schießen sie sofort.',
    players: ['V. Aignerer', 'W. Bruckmoser', 'X. Drachsler', 'Y. Embacher', 'Z. Fuxjäger', 'A. Gollinger', 'B. Huttegger'],
    depth: ['C. Birnbacher', 'D. Dürnberger', 'E. Eibenstein', 'F. Faltermoser'],
  },
  {
    id: 'FAL', name: 'Falkenried', tier: 1, coach: 'Prantner', skills: skills(68, 67, 71, 65), goalie: 68, tactic: 'offensive', identity: 'combination', style: { check: 0.8, shoot: 0.9, pass: 2 },
    kit: { jersey: 0x4d5b2f, trim: 0xf0ead8, dark: 0x1e2413 }, motto: 'Fünf Pässe, ein Tor',
    scouting: 'Schaut nicht der Scheibe nach. Schaut, wer gerade hinter euch startet.',
    players: ['C. Imlauer', 'D. Kirchgasser', 'E. Lohfeyer', 'F. Maislinger', 'G. Neuhofer', 'H. Ortbauer', 'I. Pointner'],
    depth: ['J. Gamperling', 'K. Haslwanter', 'L. Irrsdorfer', 'M. Jausner'],
  },
  {
    id: 'LIN', name: 'Lindenmoos', tier: 3, coach: 'Reiserer', skills: skills(55, 52, 57, 53), goalie: 55, tactic: 'balanced', identity: 'combination', style: { check: 0.8, shoot: 0.9, pass: 1.5 },
    kit: { jersey: 0x6d7f5b, trim: 0xf2efe8, dark: 0x262d1f }, motto: 'Ordentlich und geduldig',
    scouting: 'Die machen wenig falsch. Ihr müsst es also richtig machen.',
    players: ['J. Rettensteiner', 'K. Schernthaner', 'L. Troger', 'M. Untersberger', 'N. Viehhauser', 'O. Wimmreuter', 'P. Zauner'],
    depth: ['Q. Kienzler', 'R. Lammersdorf', 'S. Mairhofer', 'T. Nockherr'],
  },
  {
    id: 'AUE', name: 'Auental', tier: 3, coach: 'Gschwandtner', skills: skills(52, 54, 51, 56), goalie: 59, tactic: 'defensive', identity: 'trap', style: { check: 1.1, shoot: 0.8, pass: 0.8 },
    kit: { jersey: 0x465a6b, trim: 0xe6dfd0, dark: 0x1a232b }, motto: 'Mauern und warten',
    scouting: 'Das wird zäh. Geduld ist heute eine Waffe.',
    players: ['Q. Asenbauer', 'R. Buchsteiner', 'S. Dorfinger', 'T. Eberharter', 'U. Feichtner', 'V. Gassner', 'W. Hirnböck'],
    depth: ['X. Ortlechner', 'Y. Penzinger', 'Z. Rauchegger', 'A. Schwaigerer'],
  },
  {
    id: 'BIR', name: 'Birkmoos', tier: 3, coach: 'Langreiter', skills: skills(56, 55, 50, 49), goalie: 52, tactic: 'offensive', identity: 'counter', style: { check: 1.3, shoot: 1.7, pass: 0.6 },
    kit: { jersey: 0x9a8f80, trim: 0x2b2620, dark: 0x36302a }, motto: 'Wild und jung',
    scouting: 'Die rennen los, ehe der Schiri gepfiffen hat. Lasst sie rennen.',
    players: ['X. Jagersberger', 'Y. Klausner', 'Z. Lindenthaler', 'A. Moosleitner', 'B. Neureiter', 'C. Obauer', 'D. Pichler'],
    depth: ['E. Tauberer', 'F. Umgeher', 'G. Viertbauer', 'H. Wildauer'],
  },
  {
    id: 'HIN', name: 'Hinterried', tier: 3, coach: 'Scharfetter', skills: skills(53, 53, 53, 57), goalie: 57, tactic: 'balanced', identity: 'forecheck', style: { check: 2, shoot: 0.9, pass: 0.8 },
    kit: { jersey: 0x74453a, trim: 0xeadfce, dark: 0x2b1713 }, motto: 'Kleine Halle, harte Bande',
    scouting: 'Kleine Halle, kurze Wege, viele Checks. Kopf hoch, bevor du dich drehst.',
    players: ['E. Quehenberger', 'F. Rohrmoser', 'G. Steinlechner', 'H. Taxacher', 'I. Überbacher', 'J. Vierthaler', 'K. Wallner'],
    depth: ['L. Zeller', 'M. Angermeier', 'N. Brandmoser', 'O. Eschbacher'],
  },
];

/** The clubs of the first season. Later ones: `leagueOf` in seasons.ts. */
export const LEAGUE = CLUBS.filter((c) => c.tier === 2);

export const club = (id: ClubId) => CLUBS.find((c) => c.id === id)!;

export interface SquadPlayer extends Member {
  position: Role;
  wage: number; // per matchday
  // The rest is only kept by the manager career (office.ts).
  age?: number;
  deal?: number; // seasons left on the contract, this one included
  top?: number; // the best he can become
  load?: number; // tired legs, 0..100
}

const player = (id: string, name: string, number: number, position: Role, level: number, wage: number): SquadPlayer => ({
  ...member(id, name, number, level),
  position,
  wage,
});

/** The SCR squad besides Christopher. The first one of each position is his rival. */
export const SCR_PLAYERS: SquadPlayer[] = [
  player('h-2', 'J. Almsteiner', 7, 'C', 62, 1400),
  player('h-3', 'T. Gratwohl', 11, 'W', 60, 1200),
  player('h-4', 'L. Kargsattel', 4, 'D', 61, 1300),
  player('h-5', 'F. Lawinger', 23, 'W', 58, 1100),
  player('h-6', 'N. Firnhaber', 27, 'D', 57, 1000),
  player('h-7', 'M. Zirbler', 14, 'C', 56, 1000),
  player('h-8', 'O. Gamsried', 16, 'W', 52, 700),
  player('h-g', 'S. Karwend', 30, 'G', 62, 1600),
];

export interface Agent extends SquadPlayer {
  fee: number;
}

export const FREE_AGENTS: Agent[] = [
  { ...player('f-1', 'B. Hochwanner', 71, 'C', 70, 2400), fee: 38_000 },
  { ...player('f-2', 'E. Rautner', 55, 'D', 68, 2100), fee: 30_000 },
  { ...player('f-3', 'H. Pichlmayr', 88, 'W', 73, 2800), fee: 52_000 },
];

export const LINE_POSITIONS: Position[] = ['C', 'W', 'D', 'C', 'W', 'D'];

/** The manager's lineup in five against five: the six above, then the second winger and defender of both lines. */
export const SLOT_POSITIONS: Position[] = [...LINE_POSITIONS, 'W', 'D', 'W', 'D'];

/** Money of the game, nothing else. `league` scales the gate, `full` is added in five against five for the larger squad. */
export const ECONOMY = { budget: 60_000, homeGate: 14_000, awayShare: 5_000, winBonus: 4_000, full: 2_600, league: { 1: 1.4, 2: 1, 3: 0.9 } as Record<Tier, number> };

/** Invented names for everybody who joins later; none of them plays for one of the clubs above. */
export const SURNAMES = [
  'Achthaler', 'Bachlechner', 'Dirnweber', 'Eckbauer', 'Fallmerer', 'Griesacher', 'Hallhuber', 'Irlbacher', 'Kienbichler', 'Leitwanger', 'Moosbichler',
  'Niederkofler', 'Obermaurach', 'Plankensteig', 'Rainthaler', 'Schwarzenlack', 'Tiefenbrunn', 'Unterwegner', 'Vordermoser', 'Wiesrainer', 'Zirmhofer', 'Astbichler',
  'Brandlechner', 'Dorfwirth', 'Ebenrain', 'Föhrenbach', 'Gamskogler', 'Hirschbichl', 'Kaltwasser', 'Lärchner', 'Mitterlahn', 'Nebelhorner', 'Ottenrain',
  'Pechsteiner', 'Quellmoser', 'Rosswanger', 'Sonnbichler', 'Tannrieder', 'Uferer', 'Vogelrain', 'Wasserburger', 'Zeiselmoos', 'Almrauscher',
];
