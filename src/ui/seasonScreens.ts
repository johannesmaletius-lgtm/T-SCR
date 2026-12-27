import { leagueOf, seasonDays, standings, type Career, type RoleId, type SeasonRecord } from '../career/career';
import { coachName } from '../career/chapters';
import { LEAGUE_NAMES, club, type ClubId } from '../career/data';
import { aims, goalMoney, moves, offersOf, totals, type Aim, type Offer } from '../career/seasons';
import { button, choice, screen } from './html';
import { euro } from './shopScreen';
import { clubMark } from './clubMark';

const ROLE: Record<RoleId, [string, string]> = {
  starter: ['Erste Reihe', 'Der Platz gehört dir, solange du ihn nicht verspielst'],
  rotation: ['Offener Platz', 'Wer besser ist, fängt an'],
  challenger: ['Herausforderer', 'Du kommst aus der zweiten Reihe'],
};
const years = (n: number) => (n === 1 ? 'eine Saison' : `${n} Saisons`);
const place = (h: Pick<SeasonRecord, 'place' | 'move'>) => `${h.place}.${h.move === 'up' ? ' ▲' : h.move === 'down' ? ' ▼' : ''}`;
const stats = (items: [string, string | number][]) => `<dl class="stats">${items.map(([name, v]) => `<div><dt class="meta">${name}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

export const aimList = (list: Aim[]) =>
  `<ul class="tasks">${list.map((a) => `<li class="${a.done ? 'done' : ''}">${a.text}${a.count ? ` · ${a.count}` : ''}</li>`).join('')}</ul>`;

/** What the season meant for the leagues and for his goals; part of the look back. */
export function closing(c: Career, moments: string[]): string {
  const rows = standings(c).map((r, i) => `<tr class="${r.club === c.club ? 'own' : ''}"><td>${i + 1}. ${clubMark(r.club)}${club(r.club).name}</td><td>${r.scored}:${r.conceded}</td><td>${r.points}</td></tr>`).join('');
  const change = moves(c).map((m) => `${club(m.up).name} steigt auf, ${club(m.down).name} steigt ab.`);
  const money = goalMoney(c);
  return `${moments.length ? `<ul class="feedback">${moments.map((m) => `<li>${m}</li>`).join('')}</ul>` : ''}
    ${c.goals.length ? `<div class="field"><span class="meta">Saisonziele${money ? ` · ${euro(money)}` : ''}</span>${aimList(aims(c))}${money ? '' : '<p class="fine">Geld gibt es für erreichte Ziele, wenn du mindestens die halbe Saison selbst zu Ende spielst.</p>'}</div>` : ''}
    <table><tr><th>${LEAGUE_NAMES[c.tiers[c.club]]}</th><th>Tore</th><th>Pkt</th></tr>${rows}</table>
    ${change.length ? `<p class="fine">${change.join('<br>')}</p>` : ''}`;
}

const offerCard = (c: Career, o: Offer, chosen: ClubId) => {
  const from = c.tiers[c.club];
  const league = `${LEAGUE_NAMES[o.tier]}${o.tier < from ? ' ▲' : o.tier > from ? ' ▼' : ''}`;
  return `<button data-action="offer" data-value="${o.club}" aria-pressed="${o.club === chosen}">
    <span class="meta">${o.kind === 'own' ? 'Bleiben' : o.kind === 'loan' ? 'Leihe' : o.kind === 'home' ? 'Zurück' : 'Wechseln'} · ${league}</span>
    <b>${clubMark(o.club)}${club(o.club).name}</b>
    <span>${ROLE[o.contract.role][0]} · ${years(o.contract.years)} · Lohn ${Math.round(o.contract.pay * 100)} %</span>
  </button>`;
};

/** Summer: pick a club, pick the length, sign. */
export function summer(c: Career, chosen: ClubId, long: boolean): string {
  const offers = offersOf(c);
  const o = offers.find((x) => x.club === chosen) ?? offers[0];
  return screen('arena summer career-photo career-summer', button('review', 'Zurück', 'link'), `<h2>Sommer</h2>
    <div class="offers">${offers.map((x) => offerCard(c, x, o.club)).join('')}</div>
    <p class="quote">„${o.says}“</p>
    <p class="fine">${ROLE[o.contract.role][1]}. ${o.club === c.club ? 'Dein Vertrauen nimmst du zur Hälfte mit.' : 'Neuer Trainer, neue Kabine. Overall, Geld und Skins bleiben dir.'}</p>
    <div class="row">
      <div class="field"><span class="meta">Saisonlänge</span>${choice('length', long ? 'long' : 'short', [['short', '6 Spiele'], ['long', '10 Spiele']])}</div>
      ${button('sign-offer', 'Unterschreiben')}
    </div>`, '<p class="fine">Die Ligen, Vereine und Verträge gibt es nur in diesem Spiel.</p>');
}

/** The first look at a new season: opponents, coach, goals. */
export function outlook(c: Career): string {
  const foes = leagueOf(c).filter((id) => id !== c.club);
  const back = c.history[c.history.length - 1];
  return screen(back && back.club !== c.club ? 'arena scene career-photo career-new-locker' : 'arena scene', `<p class="meta">Saison ${c.season} · ${club(c.club).name}</p>`, `<h2>${LEAGUE_NAMES[c.tiers[c.club]]}</h2>
    <p class="told">Trainer ${coachName(c)}. ${foes.map((id) => club(id).name).join(', ')}. ${seasonDays(c)} Spiele.</p>
    <div class="field"><span class="meta">Deine Saisonziele</span>${aimList(aims(c))}</div>
    <p class="fine">Erreichte Ziele zahlen sich am Saisonende aus. ${c.season === 2 ? 'Dein Overall wächst ab jetzt langsamer: Je besser du bist, desto mehr zählt Erfahrung.' : `Letzte Saison: Platz ${back.place}.`}</p>
    ${button('hub', 'Weiter')}`);
}

/** All seasons so far. */
export function history(list: SeasonRecord[], best: number): string {
  const t = totals(list);
  const rows = [...list].reverse().map((h) => `<tr class="${h.place === 1 ? 'own' : ''}"><td>${h.season}. ${clubMark(h.club)}${club(h.club).name}<br><span class="meta">${LEAGUE_NAMES[h.tier]}</span></td><td>${place(h)}</td><td>${h.goals}+${h.assists}</td><td>${Math.floor(h.overall[0])}–${Math.floor(h.overall[1])}</td></tr>`).join('');
  const kept = [...list].reverse().flatMap((h) => h.moments.map((m) => `<li><span class="meta">Saison ${h.season}</span><br>${m}</li>`)).slice(0, 12);
  return screen('solid', button('hub', 'Zurück', 'link'), `<h2>Dein Weg</h2>
    ${list.length ? `${stats([['Saisons', t.seasons], ['Spiele', t.matches], ['Tore', t.goals], ['Vorlagen', t.assists], ['Titel', t.titles], ['Vereine', t.clubs]])}
    <div class="looking"><div><table class="years"><tr><th>Saison</th><th>Platz</th><th>T+V</th><th>Overall</th></tr>${rows}</table></div>
    <div>${t.bestPoints?.points ? `<p class="fine">Beste Ausbeute: ${t.bestPoints.points} Punkte in Saison ${t.bestPoints.season}</p>` : ''}
      ${t.bestPlace ? `<p class="fine">Beste Platzierung: Platz ${t.bestPlace.place} in der ${LEAGUE_NAMES[t.bestPlace.tier]}</p>` : ''}
      <p class="fine">Höchster Overall: ${Math.floor(Math.max(best, ...list.map((h) => h.overall[1])))}</p>
      ${kept.length ? `<ul class="feedback">${kept.join('')}</ul>` : ''}</div></div>`
    : '<p class="fine">Nach der ersten Saison steht hier, was davon bleibt.</p>'}`);
}
