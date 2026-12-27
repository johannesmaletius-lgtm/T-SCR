// Buttons carry data-action (and data-value); main.ts handles them in one place.
export const button = (action: string, label: string, cls = 'cta', value = '', disabled = false) =>
  `<button class="${cls}" data-action="${action}" data-value="${value}"${disabled ? ' disabled' : ''}>${label}</button>`;

export const choice = (action: string, current: string, options: [string, string][]) =>
  `<div class="choice">${options
    .map(([value, label]) => `<button data-action="${action}" data-value="${value}" aria-pressed="${value === current}">${label}</button>`)
    .join('')}</div>`;

export const entry = (action: string, title: string, text: string) =>
  `<button data-action="${action}" data-value=""><b>${title}</b><span>${text}</span></button>`;

export const screen = (cls: string, top: string, stack: string, bottom = '<p></p>') =>
  `<div class="screen ${cls}">${top}<div class="stack">${stack}</div>${bottom}</div>`;

/** Only seen on a touch device held upright (style.css). */
export const TURN = '<p class="fine turn">Quer gehalten siehst du mehr vom Eis. Hochkant geht auch.</p>';
