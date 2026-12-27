import { PLAYER_ID } from './state';
import type { Format, Member, PlayerChoice, Position, Role, Skater, Skills, Squad, TeamId } from './types';

// All names are invented; no real club roster is used.
const HOME = ['J. Almsteiner', 'T. Gratwohl', 'L. Kargsattel', 'F. Lawinger', 'N. Firnhaber', 'M. Zirbler'];
const HOME_DEPTH = ['R. Klammert', 'A. Partnach', 'E. Wankner', 'D. Loisachner'];
const AWAY = ['A. Nordkamm', 'P. Schrofner', 'D. Wildbacher', 'S. Eisgruber', 'K. Talheim', 'R. Moorhuber', 'V. Steinach'];
const AWAY_DEPTH = ['G. Tiefental', 'H. Querbach', 'J. Hochreut', 'M. Felsinger'];

/** Slot order inside every line. */
export const SLOTS: Position[] = ['C', 'W', 'D'];
/** The full game adds a second winger and a second defender to every line. */
export const DEPTH: Position[] = ['W', 'D'];
export const slotsOf = (format: Format = 3): Position[] => (format === 5 ? [...SLOTS, ...DEPTH] : SLOTS);

export const evenSkills = (level = 60): Skills => ({ skating: level, shooting: level, passing: level, defence: level });

export const member = (id: string, name: string, number: number, level = 60): Member => ({
  id, name, number,
  handedness: number % 3 === 0 ? 'R' : 'L',
  skills: evenSkills(level),
});

/** Rosters for a match without a career behind it. */
export function defaultSquads(player: PlayerChoice, format: Format = 3): [Squad, Squad] {
  const lines = (): [Member[], Member[]] => [[], []];
  const home = lines();
  const away = lines();
  let h = 0;
  let a = 0;
  for (const line of [0, 1] as const) {
    for (const role of SLOTS) {
      if (line === 0 && role === player.position) {
        home[line].push({ ...member(PLAYER_ID, 'Christopher', player.number), handedness: player.handedness });
      } else {
        let number = 7 + h * 4;
        if (number === player.number) number += 1;
        home[line].push(member(`h-${h + 2}`, HOME[h], number));
        h++;
      }
      away[line].push(member(`a-${a + 1}`, AWAY[a], 8 + a * 5));
      a++;
    }
  }
  if (format === 5) {
    for (const line of [0, 1] as const) {
      DEPTH.forEach((_, i) => {
        const k = line * 2 + i;
        home[line].push(member(`h-d${k + 1}`, HOME_DEPTH[k], [61, 62, 64, 65][k] + (player.number === [61, 62, 64, 65][k] ? 10 : 0)));
        away[line].push(member(`a-d${k + 1}`, AWAY_DEPTH[k], [61, 62, 64, 65][k]));
      });
    }
  }
  return [
    { lines: home, goalie: member('h-g', HOME[h], 30) },
    { lines: away, goalie: member('a-g', AWAY[a], 35) },
  ];
}

function skater(m: Member, team: TeamId, role: Role, line: 0 | 1 | null, slot = 0): Skater {
  return {
    id: m.id, team, role, line, slot, name: m.name, number: m.number,
    handedness: m.handedness,
    skills: { ...m.skills },
    pos: { x: 0, z: 0 },
    vel: { x: 0, z: 0 },
    facing: 0,
    onIce: line !== 1,
    leaving: -1,
    energy: 1,
    stun: 0,
    checkCooldown: 0,
    pickupLock: 0,
    charge: -1,
    calling: 0,
    deke: 0,
    armed: false,
    oneTimer: false,
    anim: 'idle',
    animTime: 0,
    ai: { wait: 0, move: { x: 0, z: 0 }, sprint: false, wantCharge: 0, held: 0, guess: 0, seal: 1, slap: false },
  };
}

export function createRoster(squads: [Squad, Squad], format: Format = 3): Skater[] {
  const skaters: Skater[] = [];
  for (const line of [0, 1] as const) {
    slotsOf(format).forEach((role, slot) => {
      for (const team of [0, 1] as const) skaters.push(skater(squads[team].lines[line][slot], team, role, line, slot));
    });
  }
  return [...skaters, skater(squads[0].goalie, 0, 'G', null), skater(squads[1].goalie, 1, 'G', null)];
}
