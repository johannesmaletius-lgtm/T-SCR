import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import './ui/style.css';

import { crowdCue, cueFor, impactOf, panOf, type Cue } from './audio/cues';
import { Sound } from './audio/sound';
import {
  STAGE_NAMES, assign, attendance, christopherOf, commit, matchConfig, newCareer, nextFixture, opponentOf, placement, quickMatch as quickSetup, seasonDays, settle, sign, startMatch, train,
  type Career, type Focus,
} from './career/career';
import { nextOffice, proposal, type Renewals } from './career/closing';
import { coachName, seasonOver } from './career/chapters';
import { club, type ClubId } from './career/data';
import { DIFFICULTIES, withDifficulty, type Difficulty } from './career/difficulty';
import { awardsFor, seasonAwards, shootoutAwards, type Award } from './career/awards';
import { chooseGoalie, mentor, promote, rotate, scout, sell, type Step } from './career/office';
import { develop, overallOf, pointsLog } from './career/overall';
import { buy, earn, grant, loadProfile, payOnce, payStep, rememberCareer, storeProfile, wear, type Profile } from './career/profile';
import { skinOf } from './career/skins';
import { careerAwards, goalMoney, nextSeason, offersOf, recordOf, seasonsOf } from './career/seasons';
import { backupKey, loadBackup, loadCareer, parseSave, replaceCareer, saveKey, serialize, storeCareer, type Store } from './career/save';
import { decide, ending, review, rivalOf, sceneFor, surname, tasksFor } from './career/story';
import { checkTask, type TaskId } from './career/tasks';
import { actionFor, defaultBindings, hintText, keyName, rebind, type Action } from './input/bindings';
import { InputBuffer } from './input/buffer';
import { readGamepad } from './input/gamepad';
import { aimAid } from './render/aim';
import { turnStick } from './render/camera';
import { ENTRANCE, noise, standsOf, type Staged } from './render/director';
import { kitOf } from './render/playerMesh';
import { loadModels } from './render/modelLoader';
import { Recorder, replayLength, replayMoment } from './render/replay';
import { View, type Occasion } from './render/view';
import { createMatch, step, type MatchConfig } from './sim/match';
import { DRILLS, GATES, createPractice, drillsLeft, stepPractice, type Drill, type Practice } from './sim/practice';
import { createShootout, stepShootout, type Shootout } from './sim/shootout';
import { isBenched, windForward } from './sim/flow';
import { DT, PLAYER_ID, attackDir, skaterById } from './sim/state';
import { idleCommand, type Identity, type MatchState, type Position, type Handedness, type Tactic } from './sim/types';
import type { Vec } from './sim/vec';
import { awards } from './ui/awardScreen';
import * as hubs from './ui/careerScreens';
import { Hud, type HudExtra } from './ui/hud';
import * as office from './ui/officeScreens';
import * as screens from './ui/screens';
import * as seasons from './ui/seasonScreens';
import { shop } from './ui/shopScreen';
import * as story from './ui/storyScreens';
import { loadSettings, saveSettings } from './ui/settings';
import { createTouchControls } from './ui/touch';

type Screen =
  | 'title' | 'setup' | 'kickoff' | 'office' | 'opening' | 'locker' | 'drills' | 'drillsDone' | 'game' | 'break' | 'pause' | 'controls' | 'final'
  | 'scene' | 'aftermath' | 'dressingRoom' | 'brief' | 'ending' | 'review' | 'summer' | 'outlook' | 'history'
  | 'shootoutEnd'
  | 'about' | 'hub' | 'pick' | 'training' | 'market' | 'squad' | 'styles' | 'person' | 'books' | 'closing' | 'renew' | 'table' | 'data' | 'confirm' | 'replace' | 'broken' | 'shop' | 'awards';

const settings = loadSettings();
const input = new InputBuffer();
const screenRoot = document.getElementById('screen')!;
const hudRoot = document.getElementById('hud')!;
// The boards and the scoreboard are lettered once, so their font has to be there first.
await document.fonts.load('800 100px "Barlow Condensed"').catch(() => {});
const view = new View(document.getElementById('view')!);
const hud = new Hud(hudRoot);
const sound = new Sound();
sound.enabled = settings.sound;
let heard = 0; // match events that already made their sound
for (const gesture of ['pointerdown', 'keydown']) window.addEventListener(gesture, () => sound.unlock());
if (window.matchMedia('(pointer: coarse)').matches) createTouchControls(hudRoot, input);

const newSeed = () => (Date.now() ^ (Math.random() * 1e9)) >>> 0;
// Accessing localStorage itself can throw; the save functions catch that.
const store: Store = { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) };

let profile = loadProfile(store);
let looking = profile.worn; // skin on show in the shop
let beforeShop: Screen = 'title';
let showcase: MatchState | null = null;
let rating: HudExtra['rating'];
let rated = -1; // match events already in the rating

let screen: Screen = 'title';
let returnTo: Screen = 'title';
let match: MatchState | null = null;
let kind: 'quick' | 'career' | 'practice' | 'shootout' = 'quick';
let shootout: Shootout | null = null;
let prize = 0; // of the last shootout
let earned: Award[] = []; // new with the match or the season that just ended
let practice: Practice | null = null;
let career: Career | null = null;
let careerMode: Career['mode'] = 'player';
let level: Difficulty = settings.difficulty; // of the running match
let champions = false; // the match that just ended won the cup
let live = false; // the career match in memory can still be resumed
let opponent = club('NOR');
let notice = '';
let problem = '';
let incoming: Career | null = null; // a file or the backup, waiting for a yes
let slot = 0;
let waiting: Action | null = null;
let fastForward = false;
let benchToggled = false; // the player asked for the opposite of the setting, for this stay on the bench
let rested = 0; // period whose intermission was already shown
let asked: TaskId[] = []; // Carsten's tasks for the career match on the ice
let rival: string | undefined; // plays Christopher's position in the other line
let outcome: { after: string; changes: string[] } = { after: '', changes: [] };
let seconds = 0; // on the ending screen
let deal: ClubId = 'SCR'; // offer picked in summer
let long = false; // and the length of the next season
let who = ''; // person on the manager's desk
let term = 2; // seasons on offer
let renewals: Renewals = {};

/** A camera shot that interrupts the match. The simulation stands still until it is over. */
let staged: { shot: Staged; t: number; length: number; small: string; big: string; frames?: MatchState[]; then: () => void } | null = null;
const recorder = new Recorder();
const BENCH_SPEED = 6;
const SCORED: Screen[] = ['opening', 'locker', 'drills', 'scene', 'aftermath', 'brief', 'dressingRoom', 'ending', 'review', 'summer', 'outlook'];
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

let taskKey = '';
let taskCache: story.TaskLine[] = [];
/** Christopher's tasks of the running career match; the ledger is only read again when it has grown. */
function tasks(): story.TaskLine[] {
  if (kind !== 'career' || !match || match.config.mode !== 'player') return [];
  const key = `${match.config.seed}-${match.events.length}-${match.phase}`;
  if (key !== taskKey) {
    taskKey = key;
    taskCache = asked.map((id) => checkTask(id, match!));
  }
  return taskCache;
}

/** The team on the ice: his club in the career, SCR everywhere else. */
const ownId = (): ClubId => (kind === 'career' && career ? career.club : 'SCR');
const trainer = () => (career?.mode === 'player' ? coachName(career) : 'Carsten');

/** The plain club kit follows the club; everything from the shop stays his own. */
const outfit = () => (profile.worn === skinOf('').id && ownId() !== 'SCR' ? kitOf(club(ownId()).kit) : skinOf(profile.worn).kit);

function show(next: Screen) {
  screen = next;
  const html: Record<Screen, () => string> = {
    title: () => screens.title(profile.money),
    about: screens.about,
    setup: () => screens.setup(settings),
    kickoff: () => screens.kickoff(settings),
    office: () => screens.office(settings),
    opening: hubs.opening,
    locker: hubs.locker,
    drills: () => hubs.drills(settings.bindings, trainer()),
    drillsDone: () => hubs.drillsDone(trainer()),
    game: () => '',
    break: () => screens.intermission(match!, opponent, tasks(), ownId()),
    scene: () => story.scene(sceneFor(career!)!),
    aftermath: () => story.aftermath(outcome.after, outcome.changes),
    brief: () => story.brief(career!, settings.pace * 60),
    dressingRoom: () => story.dressingRoom(career!),
    ending: () => story.ending(ending(career!)!, !!match, earned),
    review: () => story.review(career!, review(career!), profile.best, recordOf(career!).moments),
    summer: () => seasons.summer(career!, deal, long),
    outlook: () => (career!.office ? office.managerOutlook(career!) : seasons.outlook(career!)),
    history: () => (career!.office ? office.managerHistory(seasonsOf(career!)) : seasons.history(seasonsOf(career!), profile.best)),
    shootoutEnd: () => screens.shootoutEnd(shootout!, opponent, prize, earned),
    pause: () => screens.pause(settings, kind, view.upright),
    controls: () => screens.controls(settings, waiting),
    final: () => screens.final(match!, opponent, kind === 'career', tasks(), earned, kind === 'career' ? career!.reports[career!.reports.length - 1] : undefined, ownId(), trainer()),
    hub: () => hubs.hub(career!, notice, profile.money),
    pick: () => office.pick(career!, slot),
    squad: () => office.squad(career!),
    styles: () => office.styles(career!),
    person: () => office.person(career!, who, term, problem),
    books: () => office.books(career!),
    closing: () => office.closing(career!),
    renew: () => office.renew(career!, renewals, long, problem),
    training: () => hubs.training(career!),
    market: () => office.market(career!),
    table: () => hubs.table(career!),
    data: () => hubs.data(notice, !!loadBackup(store, careerMode)),
    confirm: () => hubs.confirm(careerMode),
    replace: () => hubs.replace(career, incoming!),
    broken: () => hubs.broken(problem),
    shop: () => shop(profile, looking),
    awards: () => awards(profile),
  };
  screenRoot.innerHTML = html[next]();
  screenRoot.scrollTop = 0;
  sound.setCrowd(next === 'game');
  input.clearEdges();
  screenRoot.querySelector<HTMLButtonElement>('button.cta, .menu button, .keys button, .paths button, .list button:not(:disabled)')?.focus({ preventScroll: true });
}

function save(next: Career) {
  career = next;
  if (!storeCareer(store, next)) notice = 'Dieser Browser speichert nicht. Die Karriere gilt nur, bis du die Seite schließt.';
}

/** Books a match and pays Christopher for it, once. */
function book(next: Career) {
  if (!career || next === career) return;
  const report = next.reports[next.reports.length - 1];
  if (next.mode === 'player' && report.pay !== undefined) {
    const paid = payOnce(profile, next.seed, payStep(next.season, next.reports.length), report.pay, report.overall![1]);
    if (paid === profile) next = { ...next, reports: [...next.reports.slice(0, -1), { ...report, pay: 0 }] }; // an older save file played again
    save(next);
    return keep(paid);
  }
  save(next);
}

function keep(next: Profile) {
  profile = next;
  view.skin = outfit();
  if (!storeProfile(store, profile)) notice = 'Dieser Browser speichert nicht. Geld und Skins gelten nur, bis du die Seite schließt.';
}

/** Pays what is new; the screen that follows shows it. */
function reward(ids: string[]) {
  const result = grant(profile, ids);
  earned = result.fresh;
  if (!earned.length) return;
  keep(result.profile);
  if (kind === 'career' && career?.mode === 'player') save({ ...career, awards: [...career.awards, ...earned.map((a) => a.id)] });
}

/** One skater on empty ice, dressed in the skin on show. */
function openShop() {
  if (!showcase) {
    showcase = createMatch({ seed: 1, mode: 'player', periodSeconds: 60, periods: 1, player: career?.choice ?? settings.player });
    showcase.skaters = showcase.skaters.filter((s) => s.id === PLAYER_ID);
    Object.assign(showcase.skaters[0], { anim: 'idle', pos: { x: 0, z: 0 }, vel: { x: 0, z: 0 } });
    showcase.phase = 'play';
    showcase.puck.pos = { x: 0, z: 8 };
  }
  view.skin = skinOf(looking).kit;
  view.setMatch(showcase);
  show('shop');
}

function enter(config: MatchConfig | Shootout | null, occasion: Occasion, titles?: [string, string]) {
  shootout = config && 'match' in config ? config : null;
  match = shootout ? shootout.match : config ? createMatch(config as MatchConfig) : practice!.match;
  view.skin = outfit();
  view.setMatch(match, ownId() === 'SCR' ? occasion : { ...occasion, home: club(ownId()) });
  recorder.reset();
  champions = false;
  level = settings.difficulty;
  rested = 0;
  hud.reset();
  rated = -1;
  rating = undefined;
  heard = match.events.length;
  fastForward = benchToggled = false;
  staged = null;
  if (titles) stage('entrance', ENTRANCE, titles, () => {});
  show('game');
}

function stage(shot: Staged, length: number, [small, big]: [string, string], then: () => void, frames?: MatchState[]) {
  if (calm.matches) return then(); // reduced motion: no camera flights, no slow motion
  staged = { shot, t: 0, length, small, big, frames, then };
}

function endStage() {
  const done = staged;
  staged = null;
  input.clearEdges();
  accumulator = 0;
  if (match) view.snapshot(match);
  done?.then();
}

function quickMatch() {
  kind = 'quick';
  live = false;
  const { config, opponent: foe } = quickSetup(newSeed(), settings.player, settings.pace * 60, settings.format);
  opponent = club(foe);
  enter(withDifficulty(config, settings.difficulty), { kit: opponent.kit, fill: 0.7 }, ['Schnellspiel', `SCR – ${opponent.name}`]);
}

function careerMatch() {
  if (!career || career.playing) return;
  const fixture = nextFixture(career);
  if (!fixture) return;
  kind = 'career';
  asked = career.mode === 'player' ? tasksFor(career) : [];
  rival = career.mode === 'player' && career.lineup.includes(rivalOf(career).id) ? surname(rivalOf(career)) : undefined;
  opponent = club(opponentOf(career));
  const config = withDifficulty(matchConfig(career, settings.pace * 60), settings.difficulty);
  save(startMatch(career, { periodSeconds: config.periodSeconds, difficulty: settings.difficulty }));
  live = true;
  const where = fixture.home !== career.club ? opponent.name : career.club === 'SCR' ? 'Garmisch' : club(career.club).name;
  enter(config, { kit: opponent.kit, fill: attendance(fixture, career.club), ...(fixture.home !== career.club && { away: opponent }) }, [`${fixture.stage ? STAGE_NAMES[fixture.stage] : `Spieltag ${fixture.matchday}`} · ${where}`, `${club(fixture.home).name} – ${club(fixture.away).name}`]);
}

/** Christopher against another club, with the skills of the career if there is one. */
function startShootout() {
  kind = 'shootout';
  live = false;
  const mine = loadCareer(store, 'player').career;
  const player = mine?.choice ?? settings.player;
  const { config, opponent: foe } = quickSetup(newSeed(), player, 60);
  opponent = club(foe);
  const { seed, squads, reaction, pay } = withDifficulty(config, settings.difficulty);
  if (mine) for (const m of squads![0].lines.flat()) if (m.id === PLAYER_ID) m.skills = { ...christopherOf(mine).skills };
  const next = createShootout({ seed, squads, reaction, pay, player });
  enter(next, { kit: opponent.kit, fill: 0.9 }, ['Penaltyschießen', `SCR – ${opponent.name}`]);
}

function startPractice() {
  kind = 'practice';
  live = false;
  shootout = null;
  practice = createPractice(career?.choice ?? settings.player);
  enter(null, { kit: club('TAL').kit, fill: 0.02 });
}

/** Opens the player or manager career, resuming a match that is still in memory. */
function open(mode: Career['mode']) {
  notice = '';
  if (live && career?.mode === mode) return show('pause');
  live = false;
  careerMode = mode;
  const loaded = loadCareer(store, mode);
  // Without working storage the career of this visit is still in memory.
  const found = loaded.career ?? (career?.mode === mode && !loaded.problem ? career : null);
  if (loaded.problem) {
    problem = loaded.problem;
    return show('broken');
  }
  career = found;
  if (career) {
    const anchored = rememberCareer(profile, career);
    if (anchored !== profile) keep(anchored);
    return home();
  }
  show(mode === 'player' ? 'setup' : 'office');
}

/** The hub, or the ending once Christopher's season is over. */
function home() {
  if (career && career.mode === 'player' && seasonOver(career)) {
    if (screen !== 'final' && screen !== 'dressingRoom') match = null; // the hall stays behind the text only right after the match
    seconds = 0;
    kind = 'career';
    keep(payOnce(profile, career.seed, payStep(career.season, 'goals'), goalMoney(career), 0));
    reward(careerAwards(career));
    return show('ending');
  }
  match = null;
  show('hub');
}

/** Another career takes the place of the current one, which stays as the backup. */
function take(next: Career) {
  if (!replaceCareer(store, next, career)) {
    notice = 'Dieser Browser hat keinen Platz für die Sicherung. Es wurde nichts ersetzt.';
    return;
  }
  notice = 'Spielstand geladen.';
  live = false;
  const anchored = rememberCareer(career ? rememberCareer(profile, career) : profile, next);
  if (anchored !== profile) keep(anchored);
  career = next;
}

/** One step at the manager's desk; a refused one says why and changes nothing. */
function desk(result: Step, then: Screen = 'person') {
  problem = result.problem ?? '';
  if (result.career !== career) save(result.career);
  show(problem ? 'person' : then);
}

function leaveIce() {
  practice = null;
  live = false;
  notice = '';
}

function hubScreen() {
  leaveIce();
  home();
}

/** The one main button of the player career: training, scene, briefing, match, ending. */
function next() {
  leaveIce();
  if (!career || career.mode !== 'player' || career.playing || career.matchday > seasonDays(career)) return home();
  match = null;
  if (career.matchday > 1 && !career.trained && sceneFor(career)) return show('training');
  towardsMatch();
}

/** Scene, then briefing, then the match. */
function towardsMatch() {
  if (!career) return;
  if (career.mode === 'manager') return careerMatch();
  leaveIce();
  match = null;
  show(sceneFor(career) ? 'scene' : 'brief');
}

type Viewer = { claude?: { use(name: 'downloads'): Promise<{ save(file: { filename: string; data: string }): Promise<unknown> } | null> } };

async function download(name: string, text: string) {
  const { claude } = window as Window & Viewer;
  if (claude) {
    // Inside the claude.ai viewer only its own save dialog can hand over a file.
    try {
      await (await claude.use('downloads'))!.save({ filename: name, data: text });
    } catch {
      notice = 'Die Datei wurde nicht gespeichert.';
      if (screen === 'data') show('data');
    }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function pauseGame() {
  if (screen === 'game') show('pause');
}

const actions: Record<string, (value: string) => void> = {
  career: () => open('player'),
  manager: () => open('manager'),
  quick: () => show('kickoff'),
  drop: quickMatch,
  manage: () => {
    save(newCareer('manager', newSeed(), settings.player, settings.format));
    show('hub');
  },
  shootout: startShootout,
  create: () => {
    save(newCareer('player', newSeed(), settings.player, settings.format));
    show('opening');
  },
  about: () => show('about'),
  locker: () => show('locker'),
  drills: () => show('drills'),
  practice: startPractice,
  hub: hubScreen,
  next,
  scene: towardsMatch,
  play: towardsMatch,
  booked: () => (career!.mode === 'player' ? show('dressingRoom') : hubScreen()),
  brief: () => show('brief'),
  decide: (v) => {
    const made = decide(career!, v);
    if (!made) return show('brief');
    outcome = made;
    save(made.career);
    show('aftermath');
  },
  ending: () => {
    seconds = 0;
    show('ending');
  },
  review: () => show('review'),
  summer: () => {
    match = null;
    deal = offersOf(career!)[0].club;
    show('summer');
  },
  offer: (v) => {
    deal = v as ClubId;
    show('summer');
    screenRoot.querySelector<HTMLElement>(`[data-action="offer"][data-value="${deal}"]`)?.focus({ preventScroll: true });
  },
  length: (v) => {
    long = v === 'long';
    show(screen);
  },
  'sign-offer': () => {
    const next = nextSeason(career!, deal, long);
    if (next === career) return home();
    save(next);
    show('outlook');
  },
  history: () => show('history'),
  start: careerMatch,
  settle: () => actions.simulate(''),
  simulate: () => {
    notice = '';
    book(settle(career!, settings.pace * 60, settings.difficulty));
    match = null;
    if (career!.mode === 'player') show('dressingRoom');
    else home();
  },
  tactic: (v) => {
    save({ ...career!, tactic: v as Tactic });
    show('hub');
  },
  slot: (v) => {
    slot = Number(v);
    show('pick');
  },
  assign: (v) => {
    save(slot < 0 ? chooseGoalie(career!, v) : assign(career!, slot, v));
    show('hub');
  },
  training: () => show('training'),
  train: (v) => {
    save(train(career!, v as Focus));
    if (career!.mode === 'player') towardsMatch();
    else show('hub');
  },
  market: () => {
    problem = '';
    show('market');
  },
  squad: () => show('squad'),
  styles: () => show('styles'),
  style: (v) => {
    save({ ...career!, office: { ...career!.office!, style: v as Identity } });
    show('hub');
  },
  rotate: () => {
    save(rotate(career!));
    show('hub');
  },
  books: () => show('books'),
  person: (v) => {
    who = v;
    term = 2;
    problem = '';
    show('person');
  },
  years: (v) => {
    term = Number(v);
    show('person');
  },
  scout: (v) => desk(scout(career!, v)),
  sign: (v) => desk(sign(career!, v, term)),
  promote: (v) => desk(promote(career!, v)),
  sell: (v) => desk(sell(career!, v), 'squad'),
  mentor: (v) => desk({ career: mentor(career!, v) }),
  closing: () => show('closing'),
  renew: () => {
    renewals = proposal(career!);
    problem = '';
    show('renew');
  },
  keep: (v) => {
    const [id, n] = v.split(':');
    renewals = { ...renewals, [id]: Number(n) };
    const at = screenRoot.scrollTop;
    show('renew');
    screenRoot.scrollTop = at;
    screenRoot.querySelector<HTMLElement>(`[data-action="keep"][data-value="${v}"]`)?.focus({ preventScroll: true });
  },
  'next-season': () => {
    const result = nextOffice(career!, renewals, long);
    if (result.problem) {
      problem = result.problem;
      return show('renew');
    }
    save(result.career);
    show('outlook');
  },
  table: () => show('table'),
  awards: () => show('awards'),
  shop: () => {
    if (screen !== 'awards') beforeShop = screen;
    looking = profile.worn;
    showcase = null; // number and shooting side can have changed
    openShop();
  },
  look: (v) => {
    looking = skinOf(v).id;
    openShop();
    screenRoot.querySelector<HTMLElement>(`[data-action="look"][data-value="${looking}"]`)?.focus({ preventScroll: true });
  },
  buy: (v) => {
    keep(buy(profile, v));
    openShop();
  },
  wear: (v) => {
    keep(wear(profile, v));
    openShop();
  },
  'leave-shop': () => {
    view.skin = outfit();
    if (match) view.setMatch(match);
    show(beforeShop);
  },
  data: () => show('data'),
  export: () => download(`t-scr-${career!.mode}.json`, serialize(career!)),
  'export-raw': () => download(`t-scr-${careerMode}-defekt.json`, localStorage.getItem(saveKey(careerMode)) ?? ''),
  'ask-reset': () => show('confirm'),
  'ask-backup': () => {
    incoming = loadBackup(store, careerMode);
    show(incoming ? 'replace' : 'data');
  },
  'replace-ok': () => {
    if (incoming) take(incoming);
    incoming = null;
    show('data');
  },
  'replace-no': () => {
    incoming = null;
    show('data');
  },
  reset: () => {
    try {
      localStorage.removeItem(saveKey(careerMode));
      localStorage.removeItem(backupKey(careerMode));
    } catch {
      // nothing stored, nothing to remove
    }
    career = null;
    live = false;
    open(careerMode);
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
  pace: (v) => {
    settings.pace = Number(v);
    saveSettings(settings);
    show(screen);
  },
  level: (v) => {
    settings.difficulty = v as Difficulty;
    saveSettings(settings);
    show(screen);
  },
  format: (v) => {
    settings.format = v === '5' ? 5 : 3;
    saveSettings(settings);
    show(screen);
  },
  'next-level': () => {
    settings.difficulty = DIFFICULTIES[(DIFFICULTIES.indexOf(settings.difficulty) + 1) % DIFFICULTIES.length];
    saveSettings(settings);
    show('pause');
  },
  aim: () => {
    settings.aimAid = !settings.aimAid;
    saveSettings(settings);
    show('pause');
  },
  restart: quickMatch,
  resume: () => show('game'),
  home: () => {
    if (!live) {
      match = null;
      staged = null;
    }
    practice = null;
    show('title');
  },
  quality: () => {
    settings.highQuality = !settings.highQuality;
    view.setQuality(settings.highQuality);
    saveSettings(settings);
    show('pause');
  },
  sound: () => {
    settings.sound = sound.enabled = !settings.sound;
    saveSettings(settings);
    show('pause');
  },
  bench: () => {
    settings.skipBench = !settings.skipBench;
    benchToggled = false;
    saveSettings(settings);
    show('pause');
  },
  camera: () => {
    settings.camera = settings.camera === 'ice' ? 'tv' : 'ice';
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

screenRoot.addEventListener('change', async (e) => {
  const field = e.target as HTMLInputElement;
  const file = field.dataset.input === 'import' ? field.files?.[0] : null;
  if (!file) return;
  const loaded = file.size < 1_000_000 ? parseSave(await file.text()) : { career: null, problem: 'Die Datei ist zu groß.' };
  if (!loaded.career) notice = loaded.problem!;
  else if (loaded.career.mode !== careerMode) notice = 'Diese Datei gehört zur anderen Karriere.';
  else {
    notice = '';
    incoming = loaded.career;
  }
  show(incoming ? 'replace' : 'data');
});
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
window.addEventListener('pointerdown', (e) => {
  if (staged && screen === 'game' && !(e.target as HTMLElement).closest('.pause')) endStage();
});
hudRoot.addEventListener('pointerdown', (e) => {
  // Tapping the bench banner is the touch version of the skip key.
  if ((e.target as HTMLElement).closest('.banner') && match && isBenched(match)) benchToggled = !benchToggled;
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
  if (staged && screen === 'game' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    return endStage();
  }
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
// Turning the phone moves the controls away from under the fingers.
window.matchMedia('(orientation: portrait)').addEventListener('change', () => {
  input.releaseAll();
  if (screen === 'pause') show('pause');
});
document.addEventListener('visibilitychange', () => document.hidden && interrupt());

/** An embedded page can be refused the gamepad; that must not stop the game. */
function connectedPad(): Gamepad | null {
  try {
    return [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected) ?? null;
  } catch {
    return null;
  }
}

function pollGamepad() {
  const pad = connectedPad();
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

const DRILL_TEXT: Record<Drill, [string, string]> = {
  lanes: ['Gassen laufen', 'Fahr durch den blauen Ring. Dann kommt der nächste.'],
  receive: ['Pass annehmen', 'Halt den Schläger zur Scheibe, dein Mitspieler passt.'],
  shoot: ['Schießen', 'Schuss halten, zielen, loslassen.'],
  recover: ['Freie Scheibe holen', 'Hol dir eine Scheibe, die niemand hat.'],
  call: ['Nach der Scheibe rufen', 'Drück Pass, während dein Mitspieler die Scheibe hat.'],
  deke: ['Finte', 'Drück Check, während du die Scheibe hast. Das geht auch an Gegnern vorbei.'],
};

function hudExtra(): HudExtra {
  if (shootout) {
    const { results, turn, time, pause } = shootout;
    return { own: ownId(), opponent, tasks: [], hint: hintText(settings.bindings, turn === 0 ? 'shooter' : 'keeper'), caption: staged, shootout: { results, turn, time, over: pause > 0 } };
  }
  if (!practice) {
    if (kind === 'career' && career?.mode === 'player' && career.playing && match && rated !== match.events.length) {
      rated = match.events.length;
      const log = pointsLog(match.events);
      rating = { overall: overallOf(develop(christopherOf(career).skills, log)), log };
    }
    return { own: ownId(), opponent, hint: hintText(settings.bindings, match?.config.mode ?? 'player'), skipKey: keyName(settings.bindings.skip[0] ?? ''), tasks: tasks(), rating, rival: kind === 'career' ? rival : undefined, caption: staged };
  }
  const next = drillsLeft(practice)[0];
  return { own: ownId(), opponent, hint: hintText(settings.bindings, 'player'), tasks: [], drills: { tasks: DRILLS.map((d) => [DRILL_TEXT[d][0], !!practice!.done[d]]), tip: next ? DRILL_TEXT[next][1] : '' } };
}

/** Which way the camera on the ice looks, or null for the view from the stands. */
const chase = (m: MatchState) => (settings.camera === 'ice' && !shootout && skaterById(m, m.controlledId).onIce ? attackDir(m, 0) : null);

/** The player's command, with the stick turned to fit the camera. */
function steer(m: MatchState) {
  const command = input.command();
  const dir = chase(m) ?? (view.upright ? attackDir(m, 0) : null);
  if (dir) command.move = turnStick(command.move, dir);
  return command;
}

/** One tick of the running match and what follows from it. Returns false when something else takes over the screen. */
function tick(m: MatchState): boolean {
  if (shootout) {
    const command = input.command();
    // The camera looks along the rink here: up on the stick is towards the other goal.
    pointed = command.move = turnStick(command.move, 1);
    const { turn } = shootout;
    view.snapshot(m);
    stepShootout(shootout, command);
    if (shootout.turn !== turn) {
      view.snapshot(m);
      sound.play('whistle');
    }
    if (shootout.winner === null || shootout.pause > 0) return true;
    prize = Math.round((m.score[0] * 2 + (shootout.winner === 0 ? 10 : 0)) * (m.config.pay ?? 1)) * 10;
    keep(earn(profile, prize, 0));
    reward(shootoutAwards(shootout));
    show('shootoutEnd');
    return false;
  }
  const benched = isBenched(m);
  if (input.take('skip') && benched) benchToggled = !benchToggled;
  if (!benched) benchToggled = false;
  view.snapshot(m);
  if (practice) {
    const command = steer(m);
    pointed = command.move;
    stepPractice(practice, command);
    if (!drillsLeft(practice).length) {
      show('drillsDone');
      return false;
    }
    return true;
  }
  const before = m.phase;
  const loose = m.puck.owner ? null : { ...m.puck.vel };
  const command = steer(m);
  pointed = command.move;
  const braking = skaterById(m, m.controlledId).anim === 'stop';
  step(m, command);
  recorder.record(m);
  const wind = () => windForward(m, settings.skipBench, benchToggled);
  fastForward = wind();
  for (let i = 1; fastForward && i < BENCH_SPEED; i++) {
    step(m, idleCommand());
    recorder.record(m);
    fastForward = wind();
  }
  const me = skaterById(m, m.controlledId);
  if (!braking && !fastForward && me.anim === 'stop' && Math.hypot(me.vel.x, me.vel.z) > 3) hear('scrape', me.pos.x);
  if (loose && !fastForward && before === 'play' && m.phase === 'play' && !m.puck.owner) {
    const hit = impactOf(loose, m.puck.vel, m.puck.pos);
    if (hit) hear(hit, m.puck.pos.x);
    if (hit === 'post') sound.play('ooh');
  }

  const over = m.timer <= DT * 1.5; // the last tick of a pause
  if (m.phase === 'goal' && over) {
    const frames = recorder.cut(m);
    recorder.reset();
    if (frames) {
      view.setReplay(m.puck.pos);
      const last = m.events.findLast((e) => e.type === 'goal')!;
      const by = last.actor ? skaterById(m, last.actor) : null;
      stage('replay', replayLength(frames.length), [`Wiederholung · ${ownId()} ${m.score[0]} : ${m.score[1]} ${opponent.id}`, by ? `${by.number} ${by.name}` : 'Tor'], () => {}, frames);
      return !staged;
    }
  }
  if (m.phase === 'intermission' && over && rested !== m.period) {
    rested = m.period;
    show('break');
    return false;
  }
  if (m.phase === 'final') {
    if (kind === 'career' && career?.playing) book(commit(career, career.playing, m));
    champions = kind === 'career' && !!career && placement(career)?.place === 1;
    live = false;
    const overall = kind === 'career' ? career?.reports.at(-1)?.overall?.[1] : undefined;
    reward([...awardsFor(m, level), ...seasonAwards(overall ?? 0, false)]);
    const [us, them] = m.score;
    stage('final', 5, [`${ownId()} ${us} : ${them} ${opponent.name}`, champions ? 'Meister' : us > them ? 'Sieg' : us < them ? 'Niederlage' : 'Unentschieden'], () => show('final'));
    return false;
  }
  return true;
}

/** Draws the shot that is on stage and ends it when its time is up. */
function playStage(dt: number) {
  const s = staged!;
  if (screen === 'game') s.t += dt;
  if (s.t >= s.length || input.take('pass') || input.take('shoot')) return endStage();
  const options = { puckHalo: false, closeUps: false, calm: false, confetti: champions, staged: { shot: s.shot, t: s.t } };
  if (s.frames) {
    const { at, angle, t, speed } = replayMoment(s.frames.length, s.t);
    const i = Math.min(s.frames.length - 1, Math.floor(at) + 1);
    const path = s.frames.slice(Math.max(0, i - 45), i).map((f) => f.puck.pos);
    view.snapshot(s.frames[i - 1]);
    view.render(s.frames[i], Math.min(1, at - Math.floor(at)), screen === 'game' ? dt * speed : 0, { ...options, staged: { shot: s.shot, t, angle, path } });
  } else view.render(match!, 1, screen === 'game' ? dt : 0, options);
}

/** Plays a sound where it happens. */
const hear = (cue: Cue, x: number) => sound.play(cue, panOf(x, view.lookAt));

const clockOf = (m: MatchState) => `${Math.floor(Math.ceil(m.clock) / 60)}:${String(Math.ceil(m.clock) % 60).padStart(2, '0')}`;

let last = performance.now();
let accumulator = 0;
let pointed: Vec = { x: 0, z: 0 }; // stick of the last tick
function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 0.1); // a slow frame never triggers a catch-up spiral
  last = now;
  accumulator += dt;
  pollGamepad();
  if (input.take('pause')) {
    if (screen === 'game') show('pause');
    else if (screen === 'pause') show('game');
  }
  if (input.take('camera') && screen === 'game' && !shootout) {
    settings.camera = settings.camera === 'ice' ? 'tv' : 'ice';
    saveSettings(settings);
  }
  navigateMenus();
  sound.score(SCORED.includes(screen));

  while (accumulator >= DT) {
    accumulator -= DT;
    if (match && screen === 'game' && !staged && !tick(match)) accumulator = 0;
  }

  // Fast-forwarded shifts stay silent except for goals and whistles; otherwise every new entry is heard once.
  if (match) {
    for (const e of match.events.slice(heard)) {
      const cue = cueFor(e, view.hostTeam);
      if (fastForward && e.type !== 'goal' && e.type !== 'periodEnd') continue;
      if (cue) hear(cue, e.type === 'goal' ? view.lookAt : e.pos.x);
      const crowd = practice ? null : crowdCue(e, view.hostTeam);
      if (crowd) sound.play(crowd);
    }
    heard = match.events.length;
  }

  const covered = screen !== 'shop' && screen !== 'ending' && screen !== 'pause' && !!screenRoot.firstElementChild?.matches('.solid, .arena, .locker');
  if (covered) {
    // The page leaves nothing to see of the hall, so the battery gets a rest.
  } else if (screen === 'shop' && showcase) view.renderShowcase(showcase, dt, calm.matches);
  else if (match && screen === 'ending') {
    seconds += dt;
    view.render(match, 1, dt, { puckHalo: false, closeUps: false, calm: calm.matches, confetti: champions, staged: { shot: 'hall', t: calm.matches ? 0 : seconds } });
  } else if (match && staged) playStage(dt);
  else if (match) {
    const gate = practice && !practice.done.lanes ? GATES[practice.gate] : null;
    view.render(match, accumulator / DT, dt, { puckHalo: settings.puckHalo, gate, aim: settings.aimAid && screen === 'game' && !fastForward ? aimAid(match, pointed) : null, penalty: shootout?.turn, chase: chase(match), attack: attackDir(match, 0), closeUps: !practice && !fastForward && (!shootout || !!shootout.results[shootout.turn].at(-1)), calm: calm.matches });
  }
  if (match && screen === 'game') {
    view.setScore(ownId(), match.score, opponent.id, clockOf(match));
    const me = skaterById(match, match.controlledId);
    sound.follow(practice ? 0 : noise(standsOf(match, view.hostTeam, staged?.shot)), me.onIce && !staged && match.phase === 'play' ? Math.min(1, Math.hypot(me.vel.x, me.vel.z) / 7) : 0);
    hud.update(match, view, settings.skipBench !== benchToggled, hudExtra());
  } else hudRoot.hidden = true;
  requestAnimationFrame(frame);
}

view.setQuality(settings.highQuality);
view.skin = skinOf(profile.worn).kit;
void loadModels().then(({ models, problems }) => {
  view.models = models;
  if (screen === 'shop') openShop();
  else if (match) view.setMatch(match);
  for (const problem of problems) console.warn(problem);
});
show('title');
requestAnimationFrame(frame);
