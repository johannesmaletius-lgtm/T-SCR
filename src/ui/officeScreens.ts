import { leagueDays, leagueOf, opponentOf, placement, seasonDays, standings, type Career, type SeasonRecord } from '../career/career';
import { account, cashAfter, demand, expiring, plan, retires, type Renewals } from '../career/closing';
import { IDENTITIES, LEAGUE_NAMES, SLOT_POSITIONS, club, type SquadPlayer } from '../career/data';
import {
  KIND_NAMES, SCOUT_FEE, YEARS, YOUTH_WAGE, canGrow, find, incomeOf, lineOfSlot, marketOf, marketOpen, matchesLeft, offerFor, opponentRating, promote, range, rating, reportsOn, saleOf, squadLimit,
  teamRating, today, traitOf, wageBill, whyNotSell, youthOf, type Kind,
} from '../career/office';
import { aims, moves, nextTiers } from '../career/seasons';
import type { Identity, Skills } from '../sim/types';
import { fixtureText, lastReport, progress, stats } from './careerScreens';
import { clubMark } from './clubMark';
import { button, choice, screen } from './html';
import { aimList } from './seasonScreens';
import { euro } from './shopScreen';
import { playStyle } from './storyScreens';

/** The manager's pages. Every price stands on the page before the button that spends it. */

const ROLE = { C: 'Center', W: 'Flügel', D: 'Verteidiger', G: 'Torwart' };
const TRAIT: Record<keyof Skills, string> = { skating: 'Tempo', shooting: 'Schuss', passing: 'Pass', defence: 'Defensive' };
const STYLE: Record<Identity, string> = {
  balanced: 'Keine Schwäche, keine Überraschung', forecheck: 'Zwei stören früh, hinten wird es offen', trap: 'Eng stehen und auf Fehler warten',
  counter: 'Einer lauert immer vorn', combination: 'Lieber ein Pass mehr als ein Schuss zu früh', powerplay: 'Aufs Überzahlspiel eingestellt',
};
const years = (n: number) => (n === 1 ? '1 Saison' : `${n} Saisons`);
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('de-DE')} €`;
const span = ([low, high]: [number, number]) => (low === high ? `${low}` : `${low}–${high}`);
const bill = (rows: [string, string][]) => `<table class="bill">${rows.map(([name, v]) => `<tr${name.startsWith('Kasse') ? ' class="sum"' : ''}><td>${name}</td><td>${v}</td></tr>`).join('')}</table>`;
const energy = (p: SquadPlayer) => 100 - Math.round(p.load ?? 0);
const back = (to = 'hub') => button(to, 'Zurück', 'link');
const note = (text: string) => (text ? `<p class="fine notice">${text}</p>` : '');
const OFFICE = 'arena career-photo career-office';
const DESK = 'arena tight career-photo career-desk';

/** Slots as they stand on the ice: the first line, then the second. */
const order = (c: Career) => c.lineup.map((_, i) => i).sort((a, b) => lineOfSlot(a) - lineOfSlot(b) || a - b);

export function managerHub(c: Career): string {
  const tile = (slot: number) => {
    const p = c.squad.find((x) => x.id === c.lineup[slot])!;
    const now = today(c, p, slot);
    const strange = p.position !== SLOT_POSITIONS[slot];
    return `<button data-action="slot" data-value="${slot}"><i>${SLOT_POSITIONS[slot]}${strange ? ' · fremd' : ''}</i><b>${now}</b><span>${p.name.replace(/^\S+\. /, '')}</span><span class="bar"><i style="width:${energy(p)}%"></i></span></button>`;
  };
  const goalie = c.squad.find((p) => p.id === c.goalie)!;
  const foe = club(opponentOf(c));
  return `<div class="manager">
    <div class="stack">
      <h2>Manager</h2>
      <p class="meta">${fixtureText(c)} · ${foe.motto}</p>
      ${progress(c)}
      ${stats([['Heute', teamRating(c, (p, slot) => today(c, p, slot))], ['Gegner', opponentRating(c)!], ['Kasse', euro(c.budget)], ['Vorstand', c.trust]])}
      ${playStyle(foe)}
      <div class="row">${button('play', 'Spiel leiten')}${button('simulate', 'Simulieren', 'ghost')}</div>
      <div class="row">${button('training', c.trained ? 'Trainiert' : 'Training', 'link')}${button('squad', 'Kader', 'link')}${button('market', 'Transfers', 'link')}${button('books', 'Kasse', 'link')}</div>
      ${lastReport(c)}
    </div>
    <div class="stack panel">
      <div class="lineup${c.format === 5 ? ' full' : ''}">${order(c).map(tile).join('')}</div>
      <button class="goalie" data-action="slot" data-value="-1"><i>Tor</i><b>${today(c, goalie)}</b><span>${goalie.name}</span></button>
      <p class="fine">Oben die erste Reihe. Zahl: Stärke heute, mit Form und Kraft. Balken: Energie.</p>
      <div class="row">${button('rotate', 'Beste Beine', 'link')}${button('styles', `Stil · ${IDENTITIES[c.office!.style].name}`, 'link')}</div>
      ${choice('tactic', c.tactic, [['defensive', 'Defensiv'], ['balanced', 'Ausgewogen'], ['offensive', 'Offensiv']])}
    </div>
  </div>`;
}

export function managerOver(c: Career): string {
  const end = placement(c)!;
  return `<h2>${end.relegated ? 'Abgestiegen' : end.place === 1 ? 'Meister' : `Platz ${end.place}`}</h2><p class="fine">Die Saison ist gespielt. Jetzt kommt die Abrechnung.</p>${lastReport(c)}
    ${button('closing', 'Abrechnung')}`;
}

/** Who plays here: the slot, or the goal for -1. */
export function pick(c: Career, slot: number): string {
  const goal = slot < 0;
  const place = (id: string) => {
    const at = c.lineup.indexOf(id);
    return goal ? (c.goalie === id ? 'spielt' : 'Bank') : at < 0 ? 'Bank' : `Reihe ${lineOfSlot(at)} · ${SLOT_POSITIONS[at]}`;
  };
  const list = c.squad
    .filter((p) => (p.position === 'G') === goal)
    .sort((a, b) => today(c, b, slot) - today(c, a, slot))
    .map((p) => button('assign', `<b>${p.name}</b><span>${ROLE[p.position]} · heute ${today(c, p, goal ? undefined : slot)} · Energie ${energy(p)} · ${place(p.id)}</span>`, '', p.id));
  return screen('solid', back(), `<h2>${goal ? 'Tor' : `Reihe ${lineOfSlot(slot)} · ${ROLE[SLOT_POSITIONS[slot]]}`}</h2>
    ${goal ? '' : '<p class="fine">Auf fremder Position fehlen acht Punkte. Wer aussetzt, erholt sich.</p>'}<div class="list">${list.join('')}</div>`);
}

export const styles = (c: Career) =>
  screen('solid', back(), `<h2>Spielstil</h2><p class="fine">So verhält sich die Mannschaft auf dem Eis, auch ohne dich.</p>
    <div class="list">${(Object.keys(IDENTITIES) as Identity[]).map((id) => `<button data-action="style" data-value="${id}" aria-pressed="${id === c.office!.style}"><b>${IDENTITIES[id].name}</b><span>${STYLE[id]}</span></button>`).join('')}</div>`);

export function squad(c: Career): string {
  const rows = [...c.squad].sort((a, b) => 'CWDG'.indexOf(a.position) - 'CWDG'.indexOf(b.position) || rating(b) - rating(a)).map((p) =>
    button('person', `<b>${p.name}</b><span>${ROLE[p.position]} · ${Math.round(rating(p))} · ${p.age} J. · ${years(p.deal!)}${p.id === c.office!.mentee ? ' · gefördert' : ''}</span>`, '', p.id));
  return screen('solid', back(), `<h2>Kader</h2><p class="meta">${c.squad.length} von ${squadLimit(c)} · Gehälter ${euro(wageBill(c))} je Spieltag</p><div class="list">${rows.join('')}</div>`);
}

export function market(c: Career): string {
  const row = (p: SquadPlayer, price: string) =>
    button('person', `<b>${p.name}</b><span>${ROLE[p.position]} · Stärke ${span(range(c, p, 'now'))} · ${p.age} J. · ${price}</span>`, '', p.id);
  const boys = youthOf(c);
  const people = marketOf(c);
  const closed = !marketOpen(c) ? 'Der Transfermarkt ist bis zum Sommer geschlossen.' : c.office!.frozen ? 'Der Vorstand hat im Sommer ausgeglichen. Diese Saison kauft der Verein niemanden.' : '';
  return screen(DESK, back(), `<h2>Transfers</h2><p class="meta">Kasse ${euro(c.budget)} · Kader ${c.squad.length} von ${squadLimit(c)}</p>${note(closed)}
    ${people.length ? `<div class="list">${people.map((a) => row(a, euro(a.fee))).join('')}</div>` : '<p class="fine">Diese Saison ist niemand mehr zu haben.</p>'}
    ${boys.length ? `<p class="meta">Eigener Nachwuchs · einer darf hoch</p><div class="list">${boys.map((p) => row(p, `bis ${span(range(c, p, 'top'))}`)).join('')}</div>` : ''}
    <p class="fine">Alle Spieler und Beträge sind erfunden.</p>`);
}

/** One person: on the market, in the youth or in the own squad. */
export function person(c: Career, id: string, chosen: number, problem: string): string {
  const p = find(c, id);
  if (!p) return market(c);
  const own = c.squad.some((x) => x.id === id);
  const trait = traitOf(c, p);
  const facts: [string, string | number][] = [['Stärke', span(range(c, p, 'now'))]];
  if (p.age! <= 23) facts.push(['Kann werden', span(range(c, p, 'top'))]);
  if (own) facts.push(['Energie', energy(p)]);
  const seen = reportsOn(c, id);
  const watch = own ? '' : `<p class="fine">${seen === 2 ? 'Zweimal beobachtet. Genauer wird es nicht.' : `${seen ? 'Einmal beobachtet.' : 'Nur vom Hörensagen.'} Der wahre Wert liegt in der Spanne, nicht unbedingt in der Mitte.`}</p>
    ${seen < 2 ? button('scout', `Beobachten · ${euro(SCOUT_FEE)}`, 'link', id, c.budget < SCOUT_FEE) : ''}`;
  let deal: string;
  if (own) {
    const why = whyNotSell(c, id);
    const price = saleOf(p);
    deal = `${bill([['Vertrag', `noch ${years(p.deal!)}`], ['Gehalt je Spieltag', euro(p.wage)], ['Verkaufswert', euro(price)], ...(why ? [] : [['Kasse nach Verkauf', euro(c.budget + price)] as [string, string]])])}
      ${why ? `<p class="fine">Verkauf nicht möglich: ${why}</p>` : ''}
      <div class="row">${canGrow(p) ? button('mentor', c.office!.mentee === id ? 'Förderung beenden' : 'Fördern', 'cta', id) : ''}${why ? '' : button('sell', `Verkaufen · ${euro(price)}`, 'ghost', id)}</div>
      ${canGrow(p) ? '<p class="fine">Einer bekommt Extraschichten und wächst doppelt so schnell. Spielzeit hilft auch.</p>' : ''}`;
  } else {
    const offer = offerFor(c, id, chosen);
    if (offer) {
      deal = `<div class="field"><span class="meta">Vertrag</span>${choice('years', String(chosen), YEARS.map((y) => [String(y), years(y)]))}</div>
        ${bill([['Ablöse, einmalig', euro(offer.fee)], ['Gehalt je Spieltag', euro(offer.wage)], [`Gehalt bis Saisonende (${matchesLeft(c)} Spiele)`, euro(offer.untilSummer)], ['Kasse jetzt', euro(c.budget)], ['Kasse nach Unterschrift', offer.after < 0 ? 'reicht nicht' : euro(offer.after)]])}
        ${note(offer.problem ?? '')}${button('sign', 'Verpflichten', 'cta', id, !!offer.problem)}`;
    } else {
      const why = promote(c, id).problem;
      deal = `${bill([['Ablöse', 'keine'], ['Vertrag', years(p.deal!)], ['Gehalt je Spieltag', euro(YOUTH_WAGE)]])}${note(why ?? '')}
        ${button('promote', 'Hochziehen', 'cta', id, !!why)}<p class="fine">Nur einer von beiden kommt diese Saison hoch.</p>`;
    }
  }
  return screen(own ? 'solid' : DESK, back(own ? 'squad' : 'market'), `<h2>${p.name}</h2><p class="meta">${ROLE[p.position]} · ${p.age} Jahre${trait ? ` · Stark: ${TRAIT[trait]}` : ''}</p>
    ${note(problem)}${stats(facts)}${watch}${deal}`);
}

const sums = (c: Career): [string, string][] => (Object.entries(account(c)) as [Kind, number][]).map(([kind, v]) => [KIND_NAMES[kind], signed(v)]);

export function books(c: Career): string {
  return screen('solid', back(), `<h2>Kasse</h2><p class="meta">Saison ${c.season}</p>
    ${bill([['Übertrag', euro(c.office!.opening)], ...sums(c), ['Kasse', euro(c.budget)]])}
    <p class="fine">Ein Spiel bringt im Schnitt etwa ${euro(incomeOf(c))}, die Gehälter kosten ${euro(wageBill(c))}. Am Saisonende kommen Platzprämie, Saisonziele und ein Zuschuss dazu, der mit dem Vertrauen des Vorstands wächst.</p>
    <div class="field"><span class="meta">Das will der Vorstand</span>${aimList(aims(c))}</div>`);
}

/** The season is over: table, leagues, goals and money on one page. */
export function closing(c: Career): string {
  const end = placement(c)!;
  const to = nextTiers(c)[c.club];
  const from = c.tiers[c.club];
  const rows = standings(c).map((r, i) => `<tr class="${r.club === c.club ? 'own' : ''}"><td>${i + 1}. ${clubMark(r.club)}${club(r.club).name}</td><td>${r.scored}:${r.conceded}</td><td>${r.points}</td></tr>`).join('');
  return screen(to < from ? 'arena career-photo career-promotion' : to > from ? 'arena career-photo career-relegation' : OFFICE, back(), `<h2>${to < from ? 'Aufstieg' : to > from ? 'Abstieg' : `Platz ${end.place}`}</h2>
    <p class="meta">Saison ${c.season} · ${LEAGUE_NAMES[from]}${to === from ? '' : ` → ${LEAGUE_NAMES[to]}`}</p>
    <div class="looking"><div class="stack">${bill([['Übertrag', euro(c.office!.opening)], ...sums(c), ['Kasse im Sommer', euro(cashAfter(c))]])}
      ${account(c).cover ? '<p class="fine notice">Der Vorstand gleicht aus. Nächste Saison kauft der Verein deshalb niemanden.</p>' : ''}</div>
    <div class="stack plate"><div class="field"><span class="meta">Saisonziele</span>${aimList(aims(c))}</div>
      <table><tr><th>Hauptrunde</th><th>Tore</th><th>Pkt</th></tr>${rows}</table>
      <p class="fine">${moves(c).map((m) => `${club(m.up).name} steigt auf, ${club(m.down).name} steigt ab.`).join('<br>')}</p></div></div>
    ${button('renew', 'Verträge')}`);
}

/** Contracts that end, what they cost, and the way into the next season. */
export function renew(c: Career, renewals: Renewals, long: boolean, problem: string): string {
  const p = plan(c, renewals);
  const rows = expiring(c).map((x) => {
    if (retires(x)) return `<li><span><b>${x.name}</b><span class="fine">${ROLE[x.position]} · ${x.age} Jahre · hört auf</span></span></li>`;
    const n = renewals[x.id] ?? 0;
    const d = demand(c, x, n || 2);
    return `<li><span><b>${x.name}</b><span class="fine">${ROLE[x.position]} · Stärke ${Math.round(rating(x))} · ${x.age} J. · ${n ? `${euro(d.wage)} je Spiel, Handgeld ${euro(d.bonus)}` : 'verlässt den Verein'}</span></span>
      <span class="choice">${[0, ...YEARS].map((y) => `<button data-action="keep" data-value="${x.id}:${y}" aria-pressed="${n === y}" aria-label="${x.name}: ${y ? years(y) : 'gehen lassen'}">${y || 'Geht'}</button>`).join('')}</span></li>`;
  });
  return screen(DESK, back('closing'), `<h2>Verträge</h2>
    ${rows.length ? `<p class="fine">Diese Verträge enden. 1, 2 oder 3 Saisons: Wer länger unterschreibt, nimmt etwas weniger Gehalt.</p><ul class="renewals">${rows.join('')}</ul>` : '<p class="fine">Kein Vertrag endet in diesem Sommer.</p>'}
    ${bill([['Kasse im Sommer', euro(p.cash)], ['Handgelder', signed(-p.bonus)], ['Kasse zum Saisonstart', p.after < 0 ? 'reicht nicht' : euro(p.after)], ['Gehälter je Spieltag', euro(p.wages)], ['Einnahmen je Spieltag, etwa', euro(p.income)]])}
    ${note(problem || (p.problem ?? ''))}
    <p class="fine">Fehlt danach jemand auf einer Position, rückt ein Junger aus der zweiten Mannschaft nach.</p>
    <div class="row"><div class="field"><span class="meta">Saisonlänge</span>${choice('length', long ? 'long' : 'short', [['short', '6 Spiele'], ['long', '10 Spiele']])}</div>
      ${button('next-season', 'Neue Saison', 'cta', '', !!p.problem)}</div>`);
}

export function managerOutlook(c: Career): string {
  const foes = leagueOf(c).filter((id) => id !== c.club);
  return screen(OFFICE, `<p class="meta">Saison ${c.season} · ${club(c.club).name}</p>`, `<h2>${LEAGUE_NAMES[c.tiers[c.club]]}</h2>
    <p class="told">${foes.map((id) => club(id).name).join(', ')}. ${seasonDays(c)} Spiele.</p>
    ${stats([['Mannschaft', teamRating(c)], ['Kasse', euro(c.budget)], ['Vorstand', c.trust]])}
    <div class="field"><span class="meta">Das will der Vorstand</span>${aimList(aims(c))}</div>
    <p class="fine">Zwei Neue aus dem Nachwuchs warten. Der Transfermarkt ist bis Spieltag ${leagueDays(c)} offen.</p>
    ${button('hub', 'Weiter')}`);
}

/** All seasons of the club under this manager. */
export function managerHistory(list: SeasonRecord[]): string {
  const rows = [...list].reverse().map((h) => `<tr class="${h.place === 1 ? 'own' : ''}"><td>${h.season}. ${LEAGUE_NAMES[h.tier]}</td><td>${h.place}.${h.move === 'up' ? ' ▲' : h.move === 'down' ? ' ▼' : ''}</td><td>${h.wins}/${h.matches}</td><td>${Math.round(h.overall[1])}</td><td>${euro(h.cash ?? 0)}</td></tr>`).join('');
  const kept = [...list].reverse().flatMap((h) => h.moments.map((m) => `<li><span class="meta">Saison ${h.season}</span><br>${m}</li>`)).slice(0, 12);
  const best = [...list].sort((a, b) => a.tier - b.tier || a.place - b.place)[0];
  return screen('solid', back(), `<h2>Chronik</h2>${list.length ? `${stats([['Saisons', list.length], ['Siege', list.reduce((n, h) => n + h.wins, 0)], ['Titel', list.filter((h) => h.place === 1).length], ['Aufstiege', list.filter((h) => h.move === 'up').length]])}
    <div class="looking"><div><table class="years"><tr><th>Saison</th><th>Platz</th><th>Siege</th><th>Stärke</th><th>Kasse</th></tr>${rows}</table></div>
    <div><p class="fine">Beste Platzierung: Platz ${best.place} in der ${LEAGUE_NAMES[best.tier]}</p>${kept.length ? `<ul class="feedback">${kept.join('')}</ul>` : ''}</div></div>`
    : '<p class="fine">Nach der ersten Saison steht hier, was davon bleibt.</p>'}`);
}
