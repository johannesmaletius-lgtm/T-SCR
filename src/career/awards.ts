import { playerStats } from '../sim/report';
import type { Shootout } from '../sim/shootout';
import { PLAYER_ID } from '../sim/state';
import type { MatchState, TeamId } from '../sim/types';
import type { Difficulty } from './difficulty';

/** Something worth doing once. Each pays a single time, whatever the career. */
export interface Award {
  id: string;
  name: string;
  how: string;
  money: number;
}

const award = (id: string, name: string, how: string, money: number): Award => ({ id, name, how, money });

export const AWARDS: Award[] = [
  award('goal', 'Erster Treffer', 'Schieß ein Tor', 300),
  award('oneTimer', 'Direkt genommen', 'Triff mit einem Direktschuss', 600),
  award('hattrick', 'Dreierpack', 'Drei Tore in einem Spiel', 1_500),
  award('helper', 'Auge für die anderen', 'Drei Vorlagen in einem Spiel', 1_500),
  award('dancer', 'Tänzer', 'Fünf Gegner in einem Spiel ausgespielt', 800),
  award('thief', 'Taschendieb', 'Acht Scheiben in einem Spiel erobert', 800),
  award('star', 'Erster Stern', 'Sei der beste Spieler auf dem Eis', 800),
  award('fair', 'Sauber', 'Gewinn ohne eine einzige Strafe im Team', 400),
  award('shutout', 'Zu null', 'Gewinn ohne Gegentor', 1_000),
  award('comeback', 'Noch nicht vorbei', 'Lieg zwei Tore zurück und gewinn', 1_500),
  award('overtime', 'Der letzte Schuss', 'Triff in der Verlängerung', 1_500),
  award('hard', 'Gegen die Großen', 'Gewinn auf Schwer', 1_500),
  award('shootout', 'Nervensache', 'Gewinn ein Penaltyschießen', 500),
  award('wall', 'Die Wand', 'Gewinn ein Penaltyschießen ohne Gegentor', 2_000),
  award('overall80', 'Achtzig', 'Bring dein Overall auf 80', 2_000),
  award('champion', 'Meister', 'Hol mit Christopher den Pokal', 4_000),
  award('summit', 'Ganz oben', 'Werd Meister der Gipfelliga', 6_000),
  award('veteran', 'Drei Winter', 'Spiel drei Saisons mindestens zur Hälfte selbst', 2_000),
];

/** What a finished match on the ice earned, read from the event ledger. */
export function awardsFor(m: MatchState, level: Difficulty = 'normal'): string[] {
  if (m.phase !== 'final') return [];
  const me = playerStats(m.events, PLAYER_ID);
  const goals = m.events.filter((e) => e.type === 'goal');
  const mine = goals.filter((e) => e.actor === PLAYER_ID);
  const won = m.score[0] > m.score[1];
  let lead = 0;
  let behind = 0;
  for (const e of goals) behind = Math.min(behind, (lead += e.team === 0 ? 1 : -1));
  const earned: Record<string, boolean> = {
    goal: mine.length > 0,
    oneTimer: mine.some((e) => e.oneTimer),
    hattrick: mine.length >= 3,
    helper: me.assists >= 3,
    dancer: m.events.filter((e) => e.type === 'evade' && e.actor === PLAYER_ID).length >= 5,
    thief: me.takeaways >= 8,
    star: starsOf(m)[0].id === PLAYER_ID,
    fair: won && !m.events.some((e) => e.type === 'penalty' && e.team === 0),
    shutout: won && m.score[1] === 0,
    comeback: won && behind <= -2,
    overtime: mine.some((e) => e.period > m.config.periods),
    hard: won && level === 'schwer',
  };
  return Object.keys(earned).filter((id) => earned[id]);
}

export const shootoutAwards = (s: Shootout): string[] =>
  s.winner !== 0 ? [] : s.results[1].some(Boolean) ? ['shootout'] : ['shootout', 'wall'];

export const seasonAwards = (overall: number, champion: boolean): string[] => [
  ...(champion ? ['champion'] : []),
  ...(overall >= 80 ? ['overall80'] : []),
];

export interface Star {
  id: string;
  name: string;
  team: TeamId;
  why: string;
}

const times = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The three best of the match, both teams, goalies included. */
export function starsOf(m: MatchState): Star[] {
  return m.skaters
    .map((s) => {
      const won = m.score[s.team] > m.score[1 - s.team] ? 1.5 : 0;
      const star = { id: s.id, name: s.name, team: s.team };
      if (s.role === 'G') {
        const saves = m.events.filter((e) => e.type === 'save' && e.actor === s.id).length;
        return { ...star, why: times(saves, 'Parade', 'Paraden'), worth: won + saves * 0.5 - m.score[1 - s.team] * 1.5 };
      }
      const p = playerStats(m.events, s.id, s.team);
      const why = [
        p.goals && times(p.goals, 'Tor', 'Tore'),
        p.assists && times(p.assists, 'Vorlage', 'Vorlagen'),
      ].filter(Boolean).join(', ') || (p.takeaways ? `${times(p.takeaways, 'Scheibe', 'Scheiben')} erobert` : 'Viel gearbeitet');
      const worth = won + p.goals * 4 + p.assists * 2.5 + p.shotsOnGoal * 0.3 + p.takeaways * 0.4 - p.turnovers * 0.2 - p.penalties + p.plusMinus * 0.5;
      return { ...star, why, worth };
    })
    .sort((a, b) => b.worth - a.worth)
    .slice(0, 3)
    .map(({ worth: _, ...star }) => star);
}
