import { PLAYER_ID } from './state';
import type { PlayerChoice, Position, Role, Skater, TeamId } from './types';

// All names are invented; no real club roster is used.
const HOME = ['J. Almsteiner', 'T. Gratwohl', 'L. Kargsattel', 'F. Lawinger', 'N. Firnhaber', 'M. Zirbler'];
const AWAY = ['A. Nordkamm', 'P. Schrofner', 'D. Wildbacher', 'S. Eisgruber', 'K. Talheim', 'R. Moorhuber', 'V. Steinach'];

function skater(id: string, team: TeamId, role: Role, line: 0 | 1 | null, name: string, number: number): Skater {
  return {
    id, team, role, line, name, number,
    handedness: number % 3 === 0 ? 'R' : 'L',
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
    anim: 'idle',
    animTime: 0,
    ai: { wait: 0, move: { x: 0, z: 0 }, sprint: false, wantCharge: 0, held: 0, guess: 0, seal: 1 },
  };
}

export function createRoster(player: PlayerChoice): Skater[] {
  const order: Position[] = ['C', 'W', 'D'];
  const skaters: Skater[] = [];
  let home = 0;
  let away = 0;
  for (const line of [0, 1] as const) {
    for (const role of order) {
      if (line === 0 && role === player.position) {
        const me = skater(PLAYER_ID, 0, role, line, 'Christopher', player.number);
        me.handedness = player.handedness;
        skaters.push(me);
      } else {
        let number = 7 + home * 4;
        if (number === player.number) number += 1;
        skaters.push(skater(`h-${home + 2}`, 0, role, line, HOME[home], number));
        home++;
      }
      skaters.push(skater(`a-${away + 1}`, 1, role, line, AWAY[away], 8 + away * 5));
      away++;
    }
  }
  const homeGoalie = skater('h-g', 0, 'G', null, HOME[home], 30);
  const awayGoalie = skater('a-g', 1, 'G', null, AWAY[away], 35);
  return [...skaters, homeGoalie, awayGoalie];
}
