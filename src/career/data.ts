import { member } from '../sim/roster';
import type { Member, Position, Role, Skills, Style, Tactic } from '../sim/types';

/** Everything here is invented and provisional until James delivers season and balance data. */
export type ClubId = 'SCR' | 'NOR' | 'TAL' | 'STE' | 'MOR' | 'WIN';

export interface Club {
  id: ClubId;
  name: string;
  skills: Skills; // of every skater
  goalie: number;
  tactic: Tactic;
  style: Style;
  kit: { jersey: number; trim: number; dark: number };
  motto: string; // two or three words
  scouting: string; // what Carsten says about them
  players: string[]; // six skaters and a goalie
}

const skills = (skating: number, shooting: number, passing: number, defence: number): Skills => ({ skating, shooting, passing, defence });

export const CLUBS: Club[] = [
  {
    id: 'SCR', name: 'SC Riessersee', skills: skills(60, 60, 60, 60), goalie: 62, tactic: 'balanced', style: { check: 1, shoot: 1, pass: 1 },
    kit: { jersey: 0x1d5cba, trim: 0xf5f8fc, dark: 0x092b58 }, motto: '', scouting: '', players: [],
  },
  {
    id: 'NOR', name: 'Nordtal', skills: skills(57, 57, 56, 63), goalie: 60, tactic: 'balanced', style: { check: 2.2, shoot: 1, pass: 0.8 },
    kit: { jersey: 0x3f5a4c, trim: 0xf2efe8, dark: 0x18231d }, motto: 'Hart am Mann',
    scouting: 'Die fahren jeden Check zu Ende. Gib die Scheibe ab, bevor sie da sind.',
    players: ['A. Nordkamm', 'P. Schrofner', 'D. Wildbacher', 'S. Eisgruber', 'K. Talheim', 'R. Moorhuber', 'V. Steinach'],
  },
  {
    id: 'TAL', name: 'Talheim', skills: skills(54, 55, 57, 60), goalie: 66, tactic: 'defensive', style: { check: 0.9, shoot: 0.8, pass: 1 },
    kit: { jersey: 0x4a515e, trim: 0xf2efe8, dark: 0x1b1f27 }, motto: 'Dicht hinten',
    scouting: 'Die warten an der Mittellinie auf deinen Fehler. Und ihr Torwart ist der beste der Liga.',
    players: ['B. Ahornleitner', 'C. Rieder', 'E. Gschwend', 'F. Hollerbach', 'G. Kitzsteiner', 'H. Lechtaler', 'I. Murnauer'],
  },
  {
    id: 'STE', name: 'Steinfeld', skills: skills(65, 63, 68, 60), goalie: 62, tactic: 'offensive', style: { check: 0.7, shoot: 0.9, pass: 2 },
    kit: { jersey: 0x6b2f36, trim: 0xf2efe8, dark: 0x2a1216 }, motto: 'Schnelle Pässe',
    scouting: 'Der Favorit. Die Scheibe läuft bei denen schneller als du. Stell die Passwege zu, nicht den Mann.',
    players: ['J. Osterfelder', 'K. Plattner', 'L. Quellinger', 'M. Rotwand', 'N. Sonnleitner', 'O. Tannhauser', 'P. Ursprung'],
  },
  {
    id: 'MOR', name: 'Moorbach', skills: skills(60, 61, 52, 48), goalie: 53, tactic: 'offensive', style: { check: 1, shoot: 1.5, pass: 0.7 },
    kit: { jersey: 0x8a6a34, trim: 0xf2efe8, dark: 0x2b2113 }, motto: 'Alles nach vorn',
    scouting: 'Die schießen von überall und vergessen hinten die Tür. Da gehst du durch.',
    players: ['Q. Vogelsang', 'R. Wettersteiner', 'S. Zunterer', 'T. Alpbacher', 'U. Brandstetter', 'V. Dorfner', 'W. Erlacher'],
  },
  {
    // From the league below: only met in the relegation match.
    id: 'WIN', name: 'Wintersberg', skills: skills(56, 56, 53, 56), goalie: 58, tactic: 'balanced', style: { check: 1.7, shoot: 1.4, pass: 0.8 },
    kit: { jersey: 0xe4e2db, trim: 0x22262e, dark: 0x22262e }, motto: 'Nichts zu verlieren',
    scouting: 'Die wollen rauf, wir wollen nicht runter. Mehr musst du über Wintersberg nicht wissen.',
    players: ['X. Achleitner', 'Y. Buchwieser', 'Z. Demmel', 'A. Estermann', 'B. Fichtl', 'C. Gerold', 'D. Hinterseer'],
  },
];

/** The clubs of the regular season. */
export const LEAGUE = CLUBS.filter((c) => c.id !== 'WIN');

export const club = (id: ClubId) => CLUBS.find((c) => c.id === id)!;

export interface SquadPlayer extends Member {
  position: Role;
  wage: number; // per matchday
}

const player = (id: string, name: string, number: number, position: Role, level: number, wage: number): SquadPlayer => ({
  ...member(id, name, number, level),
  position,
  wage,
});

/** The SCR squad besides Christopher. */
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

export const ECONOMY = { budget: 60_000, homeGate: 14_000, awayShare: 5_000, winBonus: 4_000 };
