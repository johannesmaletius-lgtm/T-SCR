import type { MatchEvent, TeamId } from './types';
import { clamp } from './vec';

export interface PlayerStats {
  goals: number;
  assists: number;
  shots: number;
  shotsOnGoal: number;
  passes: number;
  passesCompleted: number;
  takeaways: number;
  turnovers: number;
  checks: number;
  hitsWithoutPuck: number;
  penalties: number;
  plusMinus: number;
  shifts: number;
  iceTime: number;
  longShifts: number;
  longestShift: number;
}

const LONG_SHIFT = 55;

export function playerStats(events: MatchEvent[], id: string, team: TeamId = 0): PlayerStats {
  const count = (test: (e: MatchEvent) => boolean) => events.filter(test).length;
  const by = (type: MatchEvent['type']) => count((e) => e.type === type && e.actor === id);
  const shifts = events.filter((e) => e.type === 'shiftEnd' && e.actor === id).map((e) => e.seconds ?? 0);
  const goals = by('goal');
  return {
    goals,
    assists: count((e) => e.type === 'goal' && !!e.assists?.includes(id)),
    shots: by('shot'),
    shotsOnGoal: goals + count((e) => e.type === 'save' && e.target === id),
    passes: by('pass'),
    passesCompleted: by('passComplete'),
    takeaways: by('takeaway') + by('interception'),
    turnovers: count((e) => (e.type === 'takeaway' || e.type === 'interception') && e.target === id),
    checks: by('check'),
    hitsWithoutPuck: count((e) => e.type === 'check' && e.actor === id && e.onCarrier === false),
    penalties: by('penalty'),
    plusMinus: events
      .filter((e) => e.type === 'goal' && e.onIce?.includes(id))
      .reduce((sum, e) => sum + (e.team === team ? 1 : -1), 0),
    shifts: shifts.length,
    iceTime: Math.round(shifts.reduce((a, b) => a + b, 0)),
    longShifts: shifts.filter((s) => s > LONG_SHIFT).length,
    longestShift: Math.round(Math.max(0, ...shifts)),
  };
}

export interface Grades {
  offence: number;
  defence: number;
  teamwork: number;
  discipline: number;
}

const grade = (v: number) => Math.round(clamp(v, 1, 10) * 10) / 10;

export function grades(s: PlayerStats): Grades {
  return {
    offence: grade(4 + s.goals * 2 + s.assists * 1.5 + s.shotsOnGoal * 0.4),
    defence: grade(5 + s.takeaways * 0.7 + (s.checks - s.hitsWithoutPuck) * 0.4 - s.turnovers * 0.35 + s.plusMinus * 0.8),
    teamwork: grade(s.passes ? 2.5 + (7 * s.passesCompleted) / s.passes + Math.min(s.assists, 2) * 0.5 : 4),
    discipline: grade(9 - s.hitsWithoutPuck * 0.8 - s.penalties * 1.5 - s.longShifts),
  };
}

/** Carsten only says what the event ledger can back up. */
export function coachFeedback(s: PlayerStats): string[] {
  const lines: string[] = [];
  if (!s.passes) lines.push('Kein einziger Pass von dir. Lauf dich frei und ruf nach der Scheibe.');
  else if (s.passesCompleted / s.passes >= 0.7) lines.push(`${s.passesCompleted} von ${s.passes} Pässen sind angekommen. Das gibt deiner Reihe Ruhe.`);
  else lines.push(`Nur ${s.passesCompleted} von ${s.passes} Pässen sind angekommen. Erst schauen, dann spielen.`);

  if (s.goals || s.assists) lines.push(`Tore ${s.goals}, Vorlagen ${s.assists}. Merk dir, wo du dabei gestanden bist.`);
  else if (s.shots) lines.push(`Schüsse ${s.shots}, davon aufs Tor ${s.shotsOnGoal}. Such die Ecke, die der Torwart offen lässt.`);

  if (s.turnovers > s.takeaways) lines.push(`Scheibe verloren: ${s.turnovers}, erobert: ${s.takeaways}. Unter Druck früher abgeben.`);
  else if (s.takeaways) lines.push(`Scheibe erobert: ${s.takeaways}. So fängt unser Angriff an.`);

  if (s.penalties) lines.push(`Strafen: ${s.penalties}. In der Zeit spielen die anderen für dich mit.`);
  if (s.hitsWithoutPuck) lines.push(`Checks gegen Spieler ohne Scheibe: ${s.hitsWithoutPuck}. Geh auf den Puckführenden, sonst fehlst du hinten.`);
  if (s.longShifts) lines.push(`Dein längster Wechsel ging ${s.longestShift} Sekunden. Fahr früher zur Bank.`);
  return lines;
}

/** One sentence in the break, about the period that just ended. */
export function periodTalk(events: MatchEvent[], id: string, period: number): string {
  const s = playerStats(events.filter((e) => e.period === period), id);
  if (s.goals) return 'Das Tor war gut. Jetzt nicht ausruhen.';
  if (s.penalties) return 'Von der Strafbank aus hilfst du uns nicht.';
  if (s.hitsWithoutPuck) return 'Lass die Leute ohne Scheibe in Ruhe.';
  if (s.turnovers > s.takeaways + 1) return 'Du verlierst die Scheibe zu oft. Früher abgeben.';
  if (!s.passes) return 'In diesem Drittel kam kein Pass von dir. Ruf nach der Scheibe.';
  if (s.passesCompleted / s.passes < 0.5) return 'Erst schauen, dann passen.';
  if (s.takeaways >= 2) return `${s.takeaways} Scheiben erobert. Genau so.`;
  if (!s.shots) return 'Die Pässe kommen an. Jetzt trau dich mal zu schießen.';
  return 'Ordentlich. Kurze Wechsel, weiter so.';
}
