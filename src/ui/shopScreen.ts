import type { Profile } from '../career/profile';
import { skinImage } from '../cosmetics/skins';
import { SKINS, skinOf, type Kit } from '../career/skins';
import { button } from './html';

// Pictures by skin id (design/assets/skins/README.md); without one the shirt is drawn from the colours.
const files = import.meta.glob('../../design/assets/skins/*.{webp,png,jpg}', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;
const pictures = new Map(Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace(/\.\w+$/, ''), url]));

export const euro = (v: number) => `${v.toLocaleString('de-DE')} €`;
const hex = (v: number) => `#${v.toString(16).padStart(6, '0')}`;

const shirt = (kit: Kit) => `<svg viewBox="0 0 64 56" aria-hidden="true">
  <path d="M22 4 L6 13 L1 40 L11 43 L16 26 L16 53 L48 53 L48 26 L53 43 L63 40 L58 13 L42 4 Q32 11 22 4Z" fill="${hex(kit.jersey)}"/>
  <path d="M16 41H48V47H16Z M3.2 29 L14 31.5 L12.8 36 L2.4 33.5Z M60.8 29 L50 31.5 L51.2 36 L61.6 33.5Z" fill="${hex(kit.trim)}"/>
  <path d="M22 4 L6 13 L1 40 L11 43 L16 26 L16 53 L48 53 L48 26 L53 43 L63 40 L58 13 L42 4 Q32 11 22 4Z" fill="url(#dots)"/></svg>`;

const DOTS = `<svg class="defs" aria-hidden="true"><defs><pattern id="dots" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="1.5" cy="1.5" r=".55" fill="#06101f" opacity=".32"/></pattern></defs></svg>`;

export function shop(p: Profile, shown: string): string {
  const skin = skinOf(shown);
  const owned = p.owned.includes(skin.id);
  const missing = skin.price - p.money;
  const tile = (id: string) => {
    const s = skinOf(id);
    const mine = p.owned.includes(id);
    const picture = s.kit.pattern ? skinImage(id, 'preview') : pictures.get(id);
    return `<button data-action="look" data-value="${id}" aria-pressed="${id === skin.id}" aria-label="${s.name}">
      ${picture ? `<img src="${picture}" alt="">` : shirt(s.kit)}<strong>${s.name}</strong><span>${p.worn === id ? 'An' : !s.price ? 'Gratis' : mine ? 'Gekauft' : euro(s.price)}</span></button>`;
  };
  const deal = p.worn === skin.id
    ? '<p class="meta">Trägst du gerade</p>'
    : owned
      ? button('wear', 'Anziehen', 'cta', skin.id)
      : missing > 0
        ? `<p class="fine">${euro(skin.price)}. Dir fehlen noch ${euro(missing)}.</p>`
        : button('buy', `Kaufen · ${euro(skin.price)}`, 'cta', skin.id);
  return `<div class="screen shop">${DOTS}
    <div class="shop-top"><div class="row">${button('leave-shop', 'Zurück', 'link')}${button('awards', 'Erfolge', 'link')}</div><p class="wallet"><span class="meta">Spielgeld</span><b>${euro(p.money)}</b></p></div>
    <div class="shop-floor">
      <div class="shop-deal"><h2>${skin.name}</h2>${skin.kit.pattern ? `<p class="fine">${skin.kit.pattern.description}</p>` : ""}${deal}</div>
      <div class="rack-section"><p class="meta">Locker Room · 10 Originaldesigns + Heimtrikot</p>
        <div class="rack original-rack">${SKINS.filter((s) => !s.price).map(s => tile(s.id)).join('')}</div>
        <p class="fine">Nur kosmetisch. Keine spielerischen Vorteile. Spielgeld verdienst du auf dem Eis, echtes Geld gibt es hier nicht.</p>
      </div>
      <details class="rack-section legacy-rack"${skin.price ? ' open' : ''}><summary>Weitere Farben · Shop</summary>
        <div class="rack">${SKINS.filter((s) => s.price).map(s => tile(s.id)).join('')}</div>
      </details>
    </div>
  </div>`;
}
