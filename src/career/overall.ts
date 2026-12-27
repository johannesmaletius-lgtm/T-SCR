import { PLAYER_ID } from '../sim/state';
import type { MatchEvent, Skills } from '../sim/types';
import { clamp } from '../sim/vec';

/**
 * The Overall is the mean of the four skills. Everything Christopher does on the ice is worth points,
 * and the points raise (or lower) the skill they belong to: 50 points are one Overall.
 */
export interface PointEntry {
  label: string;
  points: number;
  skill: keyof Skills;
}

const ENTRIES = {
  goal: { label: 'Tor', points: 60, skill: 'shooting' },
  assist: { label: 'Vorlage', points: 40, skill: 'passing' },
  shot: { label: 'Schuss aufs Tor', points: 8, skill: 'shooting' },
  pass: { label: 'Pass angekommen', points: 3, skill: 'passing' },
  takeaway: { label: 'Scheibe erobert', points: 8, skill: 'defence' },
  evade: { label: 'Ausgespielt', points: 5, skill: 'skating' },
  check: { label: 'Check', points: 4, skill: 'defence' },
  goalFor: { label: 'Tor deiner Reihe', points: 10, skill: 'defence' },
  shift: { label: 'Kurzer Wechsel', points: 5, skill: 'skating' },
  win: { label: 'Sieg', points: 30, skill: 'skating' },
  penalty: { label: 'Strafe', points: -15, skill: 'defence' },
  turnover: { label: 'Scheibe verloren', points: -4, skill: 'passing' },
  lateHit: { label: 'Check ohne Scheibe', points: -8, skill: 'defence' },
  goalAgainst: { label: 'Gegentor', points: -10, skill: 'defence' },
  longShift: { label: 'Zu langer Wechsel', points: -8, skill: 'skating' },
} satisfies Record<string, PointEntry>;

const PER_OVERALL = 50;
const LONG_SHIFT = 55; // as in the coach's report
const SKILLS = ['skating', 'shooting', 'passing', 'defence'] as const;

/** Everything Christopher earned so far, in order. Read from the event ledger only. */
export function pointsLog(events: MatchEvent[], id = PLAYER_ID): PointEntry[] {
  const log: PointEntry[] = [];
  let lead = 0;
  let sentOff = -1; // when he last went to the box
  for (const e of events) {
    const mine = e.actor === id;
    switch (e.type) {
      case 'goal':
        lead += e.team === 0 ? 1 : -1;
        if (e.team === 1) {
          if (e.onIce?.includes(id)) log.push(ENTRIES.goalAgainst);
        } else if (mine) log.push(ENTRIES.goal);
        else if (e.assists?.includes(id)) log.push(ENTRIES.assist);
        else if (e.onIce?.includes(id)) log.push(ENTRIES.goalFor);
        break;
      case 'save':
        if (e.target === id) log.push(ENTRIES.shot);
        break;
      case 'passComplete':
        if (mine) log.push(ENTRIES.pass);
        break;
      case 'takeaway':
      case 'interception':
        if (mine) log.push(ENTRIES.takeaway);
        else if (e.target === id) log.push(ENTRIES.turnover);
        break;
      case 'check':
        if (mine) log.push(e.onCarrier === false ? ENTRIES.lateHit : ENTRIES.check);
        break;
      case 'evade':
        if (mine) log.push(ENTRIES.evade);
        break;
      case 'penalty':
        if (mine) {
          log.push(ENTRIES.penalty);
          sentOff = e.time;
        }
        break;
      case 'shiftEnd':
        // The final horn and a penalty also end a shift, but nobody skated to the bench for it.
        if (mine && e.seconds !== undefined && e.time !== sentOff) log.push(e.seconds > LONG_SHIFT ? ENTRIES.longShift : ENTRIES.shift);
        break;
      case 'matchEnd':
        if (lead > 0) log.push(ENTRIES.win);
        break;
    }
  }
  return log;
}

export const totalPoints = (log: PointEntry[]) => log.reduce((sum, e) => sum + e.points, 0);

/**
 * The same rule during the match (display) and after it (booking). After the first season the steps
 * get smaller the better he already is, up and down, so that there is something left to learn for years.
 */
export function develop(skills: Skills, log: PointEntry[], experienced = false): Skills {
  const next = { ...skills };
  for (const key of SKILLS) {
    const points = totalPoints(log.filter((e) => e.skill === key));
    const pace = experienced ? clamp((0.5 * (99 - next[key])) / 41, 0.04, 0.6) : 1;
    next[key] = Math.round(clamp(next[key] + (pace * points * SKILLS.length) / PER_OVERALL, 1, 99) * 100) / 100;
  }
  return next;
}

/** With decimals; they are the way to the next point. */
export const overallOf = (s: Skills) => Math.round(((s.skating + s.shooting + s.passing + s.defence) / 4) * 10_000) / 10_000;

/** Same entries added up, biggest first. */
export function breakdown(log: PointEntry[]): { label: string; count: number; points: number }[] {
  const rows = new Map<string, { label: string; count: number; points: number }>();
  for (const { label, points } of log) {
    const row = rows.get(label) ?? { label, count: 0, points: 0 };
    row.count++;
    row.points += points;
    rows.set(label, row);
  }
  return [...rows.values()].sort((a, b) => b.points - a.points);
}

export function verdict(overall: number): string {
  if (overall >= 90) return 'Legende';
  if (overall >= 81) return 'Star';
  if (overall >= 73) return 'Leistungsträger';
  if (overall >= 65) return 'Stammkraft';
  return 'Talent';
}

/** What a match pays: a better Overall means a better wage, points and wins come on top. */
export const matchPay = (overall: number, points: number, won: boolean, factor = 1) =>
  Math.round((Math.floor(overall) + Math.max(0, points) + (won ? 30 : 0)) * factor) * 10;
