import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import './ui/style.css';

import { actionFor, defaultBindings, rebind, type Action } from './input/bindings';
import { InputBuffer } from './input/buffer';
import { readGamepad } from './input/gamepad';
import { View } from './render/view';
import { think } from './sim/ai';
import { createMatch, step } from './sim/match';
import { DT, PLAYER_ID, skaterById } from './sim/state';
import { idleCommand, type MatchState, type Mode, type Position, type Handedness } from './sim/types';
import { Hud } from './ui/hud';
import * as screens from './ui/screens';
import { loadSettings, saveSettings } from './ui/settings';
import { createTouchControls } from './ui/touch';

type Screen = 'title' | 'setup' | 'intro' | 'game' | 'pause' | 'controls' | 'final';

const settings = loadSettings();
const input = new InputBuffer();
const screenRoot = document.getElementById('screen')!;
const hudRoot = document.getElementById('hud')!;
const view = new View(document.getElementById('view')!);
const hud = new Hud(hudRoot);
if (window.matchMedia('(pointer: coarse)').matches) createTouchControls(hudRoot, input);

const newSeed = () => (Date.now() ^ (Math.random() * 1e9)) >>> 0;
const demo = () => createMatch({ seed: newSeed(), mode: 'team', periodSeconds: 90, periods: 3 });

let screen: Screen = 'title';
let returnTo: Screen = 'title';
let mode: Mode = 'player';
let demoMatch = demo();
let match: MatchState | null = null;
let shown: MatchState | null = null;
let waiting: Action | null = null;
let fastForward = false;

function show(next: Screen) {
  screen = next;
  const html = {
    title: () => screens.title(),
    setup: () => screens.setup(settings),
    intro: () => screens.intro(),
    pause: () => screens.pause(settings),
    controls: () => screens.controls(settings, waiting),
    final: () => screens.final(match!),
    game: () => '',
  }[next]();
  screenRoot.innerHTML = html;
  input.releaseAll();
  screenRoot.querySelector<HTMLButtonElement>('button.cta, .menu button, .keys button')?.focus({ preventScroll: true });
}

function startMatch() {
  match = createMatch({
    seed: newSeed(),
    mode,
    periodSeconds: settings.minutes * 60,
    periods: 3,
    player: settings.player,
  });
  view.setMatch(match);
  shown = match;
  fastForward = false;
  show('game');
}

function pauseGame() {
  if (screen === 'game') show('pause');
}

const actions: Record<string, (value: string) => void> = {
  career: () => {
    mode = 'player';
    show('setup');
  },
  quick: () => {
    mode = 'team';
    startMatch();
  },
  controls: () => {
    returnTo = screen;
    show('controls');
  },
  back: () => {
    waiting = null;
    show(returnTo);
  },
  position: (v) => {
    settings.player.position = v as Position;
    saveSettings(settings);
    show('setup');
  },
  hand: (v) => {
    settings.player.handedness = v as Handedness;
    saveSettings(settings);
    show('setup');
  },
  minutes: (v) => {
    settings.minutes = Number(v);
    saveSettings(settings);
    show('setup');
  },
  intro: () => show('intro'),
  start: startMatch,
  restart: startMatch,
  resume: () => show('game'),
  home: () => {
    match = null;
    show('title');
  },
  quality: () => {
    settings.highQuality = !settings.highQuality;
    view.setQuality(settings.highQuality);
    saveSettings(settings);
    show('pause');
  },
  halo: () => {
    settings.puckHalo = !settings.puckHalo;
    saveSettings(settings);
    show('pause');
  },
  rebind: (v) => {
    waiting = v as Action;
    show('controls');
  },
  defaults: () => {
    settings.bindings = defaultBindings();
    saveSettings(settings);
    show('controls');
  },
};

screenRoot.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (target) actions[target.dataset.action!]?.(target.dataset.value ?? '');
});
screenRoot.addEventListener('input', (e) => {
  const field = e.target as HTMLInputElement;
  const value = Number(field.value);
  if (field.dataset.input === 'number' && Number.isInteger(value) && value >= 1 && value <= 99) {
    settings.player.number = value;
    saveSettings(settings);
  }
});
hud.onPause(pauseGame);
hudRoot.addEventListener('pointerdown', (e) => {
  // Tapping the bench banner is the touch version of the skip key.
  if ((e.target as HTMLElement).closest('.banner') && match && !skaterById(match, PLAYER_ID).onIce) fastForward = !fastForward;
});

window.addEventListener('keydown', (e) => {
  if (waiting) {
    e.preventDefault();
    if (e.code !== 'Escape') settings.bindings = rebind(settings.bindings, waiting, e.code);
    waiting = null;
    saveSettings(settings);
    show('controls');
    return;
  }
  if ((e.target as HTMLElement).tagName === 'INPUT') return;
  const action = actionFor(settings.bindings, e.code);
  if (!action) return;
  if (screen === 'game') e.preventDefault();
  if (!e.repeat) input.press('keys', action);
});
window.addEventListener('keyup', (e) => {
  const action = actionFor(settings.bindings, e.code);
  if (action) input.release('keys', action);
});
const interrupt = () => {
  input.releaseAll();
  pauseGame();
};
window.addEventListener('blur', interrupt);
window.addEventListener('gamepaddisconnected', interrupt);
document.addEventListener('visibilitychange', () => document.hidden && interrupt());

function pollGamepad() {
  const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
  if (!pad) return;
  const state = readGamepad(pad);
  input.set('pad', state.actions, state.stick);
}

/** D-pad and A move through menus. */
function navigateMenus() {
  if (screen === 'game') return;
  const step = Number(input.take('down')) - Number(input.take('up'));
  const press = input.take('pass');
  const items = [...screenRoot.querySelectorAll<HTMLElement>('button, input')];
  const index = items.indexOf(document.activeElement as HTMLElement);
  if (step && items.length) items[(index + step + items.length) % items.length].focus();
  if (press && index >= 0) items[index].click();
}

let last = performance.now();
let accumulator = 0;
function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 0.1); // a slow frame never triggers a catch-up spiral
  last = now;
  accumulator += dt;
  pollGamepad();
  if (input.take('pause')) {
    if (screen === 'game') show('pause');
    else if (screen === 'pause') show('game');
  }
  navigateMenus();

  const attract = !match;
  if (attract && shown !== demoMatch) {
    view.setMatch(demoMatch);
    shown = demoMatch;
  }

  while (accumulator >= DT) {
    accumulator -= DT;
    if (!match) {
      view.snapshot(demoMatch);
      step(demoMatch, think(demoMatch, skaterById(demoMatch, demoMatch.controlledId)));
      if (demoMatch.phase === 'final') demoMatch = demo();
    } else if (screen === 'game') {
      const me = skaterById(match, PLAYER_ID);
      const benched = match.config.mode === 'player' && !me.onIce;
      if (input.take('skip') && benched) fastForward = !fastForward;
      if (!benched) fastForward = false;
      view.snapshot(match);
      step(match, input.command());
      for (let i = 1; fastForward && i < 8 && !me.onIce; i++) step(match, idleCommand());
      if (match.phase === 'final') show('final');
    }
  }

  const state = match ?? demoMatch;
  if (shown === state) view.render(state, accumulator / DT, dt, { attract, puckHalo: settings.puckHalo });
  if (match && screen === 'game') hud.update(match, view, fastForward);
  else hudRoot.hidden = true;
  requestAnimationFrame(frame);
}

view.setQuality(settings.highQuality);
view.setMatch(demoMatch);
shown = demoMatch;
show('title');
requestAnimationFrame(frame);
