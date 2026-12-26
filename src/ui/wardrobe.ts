import { DEFAULT_SKIN, SKINS, skinImage, skinName } from '../cosmetics/skins';
import { button } from './html';

export const wardrobe = (selected: string): string => {
  const original = `<button class="skin-card skin-original" data-action="skin-select" data-value="${DEFAULT_SKIN}" aria-pressed="${selected === DEFAULT_SKIN}"><div class="skin-shot original-shot"><b>SCR</b><span>ORIGINAL</span></div><div class="skin-copy"><span class="skin-series">Club Edition</span><strong>SCR Original</strong><small>Das klassische blau-weiße Trikot.</small><span class="skin-state">${selected === DEFAULT_SKIN ? 'AUSGEWÄHLT' : 'AUSWÄHLEN'}</span></div></button>`;
  const cards = SKINS.map((s, i) => {
    const preview = skinImage(s.id, 'preview');
    return `<button class="skin-card" data-action="skin-select" data-value="${s.id}" aria-pressed="${selected === s.id}" style="--skin-accent:${s.accent};--skin-base:${s.base}">
      <div class="skin-shot"><span class="skin-index">${String(i+1).padStart(2,'0')}</span>${preview ? `<img src="${preview}" alt="${s.name} – 3D-Ausrüstung" loading="lazy">` : `<img src="${skinImage(s.id, 'jersey') ?? ''}" alt="${s.name} – Trikotgrafik" loading="lazy">`}</div>
      <div class="skin-copy"><span class="skin-series">${s.tag}</span><strong>${s.name}</strong><small>${s.description}</small><span class="skin-state">${selected === s.id ? 'AUSGEWÄHLT' : 'AUSWÄHLEN'}</span></div>
    </button>`;
  }).join('');
  return `<div class="screen solid wardrobe-screen">
    <div class="wardrobe-top">${button('back', 'Zurück', 'link')}<span class="meta">Christopher · Locker Room</span></div>
    <div class="wardrobe-heading"><div><p class="meta">SCR / Collection 01</p><h2>Ausrüstung</h2></div><div class="wardrobe-selected"><span class="meta">Dein Look</span><b>${skinName(selected)}</b></div></div>
    <p class="wardrobe-intro">Zehn neue Designs. Alle frei auswählbar, nur kosmetisch. Christopher trägt deinen Look ab dem nächsten Eisauftritt. Keine Werte oder Fähigkeiten ändern sich.</p>
    <div class="skin-grid">${original}${cards}</div>
  </div>`;
};
