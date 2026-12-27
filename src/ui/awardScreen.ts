import { AWARDS, type Award } from '../career/awards';
import type { Profile } from '../career/profile';
import { button, screen } from './html';
import { euro } from './shopScreen';

/** What a match just earned. Nothing new: nothing shown. */
export const fresh = (list: Award[]) => list.length
  ? `<ul class="fresh">${list.map((a) => `<li><span class="meta">Neuer Erfolg</span><b>${a.name}</b><i>+${euro(a.money)}</i></li>`).join('')}</ul>`
  : '';

export const awards = (p: Profile) => screen('solid', button('shop', 'Zurück', 'link'), `
    <h2>Erfolge</h2>
    <p class="meta">${p.awards.length} von ${AWARDS.length} geholt</p>
    <ul class="awards">${AWARDS.map((a) => {
      const done = p.awards.includes(a.id);
      return `<li class="${done ? 'done' : ''}"><div><b>${a.name}</b><span>${a.how}</span></div><i>${done ? 'Geholt' : euro(a.money)}</i></li>`;
    }).join('')}</ul>`, '<p class="fine">Jeder Erfolg zahlt einmal. Es zählen nur Spiele, die du selbst spielst.</p>');
