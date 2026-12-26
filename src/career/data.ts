import { member } from '../sim/roster';
import type { Member, Position, Role } from '../sim/types';

/** Everything here is invented and provisional until James delivers season and balance data. */
export type ClubId = 'SCR' | 'NOR' | 'TAL' | 'STE' | 'MOR';

export interface Club {
  id: ClubId;
  name: string;
  level: number;
  players: string[]; // six skaters and a goalie
}

export const CLUBS: Club[] = [
  { id: 'SCR', name: 'SC Riessersee', level: 60, players: [] },
  { id: 'NOR', name: 'Nordtal', level: 60, players: ['A. Nordkamm', 'P. Schrofner', 'D. Wildbacher', 'S. Eisgruber', 'K. Talheim', 'R. Moorhuber', 'V. Steinach'] },
  { id: 'TAL', name: 'Talheim', level: 55, players: ['B. Ahornleitner', 'C. Rieder', 'E. Gschwend', 'F. Hollerbach', 'G. Kitzsteiner', 'H. Lechtaler', 'I. Murnauer'] },
  { id: 'STE', name: 'Steinfeld', level: 64, players: ['J. Osterfelder', 'K. Plattner', 'L. Quellinger', 'M. Rotwand', 'N. Sonnleitner', 'O. Tannhauser', 'P. Ursprung'] },
  { id: 'MOR', name: 'Moorbach', level: 52, players: ['Q. Vogelsang', 'R. Wettersteiner', 'S. Zunterer', 'T. Alpbacher', 'U. Brandstetter', 'V. Dorfner', 'W. Erlacher'] },
];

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
