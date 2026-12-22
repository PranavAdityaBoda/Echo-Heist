import * as Phaser from '../vendor/phaser.esm.min.js';
import { playSound, unlockAudio } from './audio.js';
import { LEVELS } from './levels.js';
import { loadProgress, saveProgress } from './progress.js';
import { GameScene, TILE } from './scene.js';
import {
  LOOP_TICKS, TICK_MS, canAct, canSaveEcho, createState, endLoop, loopsUsed, resetLevel, retryLoop, starsFor, step,
  takeTicks, undoEcho,
} from './sim.js';

const KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};
const ACTION_KEYS = { Space: 'loop', KeyZ: 'undo', KeyR: 'reset', Escape: 'menu' };
const CAUGHT = {
  guard: 'A guard caught you.',
  police: 'The police caught you.',
  laser: 'You touched a laser.',
  camera: 'A camera saw you.',
  bullet: 'You were shot.',
};
const CAUGHT_PAUSE_MS = 700;
const HINT_MS = 7000;
const isMobile = document.documentElement.classList.contains('mobile'); // set in index.html

const ui = Object.fromEntries(
  ['level', 'echoes', 'time', 'bar', 'loot', 'notice', 'panel', 'title', 'text', 'play', 'levels', 'menu', 'mute']
    .map((id) => [id, document.getElementById(id)]),
);

const progress = loadProgress(LEVELS.length);
const held = []; // directions being held, newest last
let tapped = null; // keeps a quick tap until the thief can act on it
let levelIndex = firstUnfinished();
let onPlay = () => startLevel(levelIndex);

const session = {
  state: createState(LEVELS[levelIndex]),
  clock: { ms: 0 },
  endMs: 0, // time since the loop ended
  running: false,

  advance(deltaMs) {
    if (!this.running || document.hidden) return;
    if (this.state.status !== 'playing') {
      // Let the last glide finish before moving on.
      this.clock.ms = Math.min(TICK_MS, this.clock.ms + deltaMs);
      this.endMs += deltaMs;
      if (this.endMs >= (this.state.status === 'caught' ? CAUGHT_PAUSE_MS : TICK_MS)) this.finish();
      return;
    }
    for (let n = takeTicks(this.clock, deltaMs); n > 0; n--) {
      const before = snapshot(this.state);
      step(this.state, readInput(this.state));
      playSounds(before, snapshot(this.state));
    }
    drawHud(this.state);
  },

  // Starts a new loop from the given state.
  start(state, notice) {
    this.state = state;
    this.clock.ms = 0;
    this.endMs = 0;
    tapped = null;
    showNotice(notice);
    drawHud(this.state);
  },

  finish() {
    if (this.state.status === 'timeout') this.endLoop("Time's up. ");
    else if (this.state.status === 'caught') this.start(retryLoop(this.state), `${CAUGHT[this.state.caughtBy]} Try again.`);
    else showWin(this.state);
  },

  endLoop(reason = '') {
    const saved = canSaveEcho(this.state);
    const hasEchoes = this.state.level.echoLimit > 0;
    const result = saved ? 'Your run is now an echo.' : 'No echoes left, so this run was not saved.';
    if (saved) sound('echo');
    this.start(endLoop(this.state), reason + (hasEchoes ? result : 'The room has reset.'));
  },
};

const ACTIONS = {
  loop() {
    if (session.state.tick > 0) session.endLoop();
  },
  undo() {
    if (session.state.echoes.length > 0) session.start(undoEcho(session.state), 'Newest echo removed.');
  },
  reset() {
    session.start(resetLevel(session.state), 'Level reset.');
  },
  menu() {
    onPlay = resume;
    showPanel('Paused', 'Pick a level, or carry on where you left off.', 'Resume');
  },
};

function act(name) {
  if (session.running && session.state.status === 'playing') ACTIONS[name]();
}

function press(dir) {
  held.push(dir);
  tapped = dir;
}

function release(dir) {
  const i = held.indexOf(dir);
  if (i >= 0) held.splice(i, 1);
}

function readInput(state) {
  if (!canAct(state)) return null;
  const input = tapped ?? held.at(-1) ?? null;
  tapped = null;
  return input;
}

// Levels and progress

function isUnlocked(index) {
  return index === 0 || progress.stars[index - 1] > 0;
}

function firstUnfinished() {
  return Math.max(0, progress.stars.indexOf(0));
}

function startLevel(index) {
  levelIndex = index;
  const level = LEVELS[index];
  session.start(createState(level), level.hint);
  resume();
}

// Hides the browser bars where the browser allows it. iPhones do not, and the game works without it.
async function goFullscreen() {
  if (!isMobile || document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen();
    await screen.orientation.lock('landscape');
  } catch {
    // Not supported: style.css still draws the game sideways.
  }
}

function resume() {
  goFullscreen();
  ui.panel.hidden = true;
  session.running = true;
}

function showWin(state) {
  const { target } = state.level;
  const stars = starsFor(state);
  const isLast = levelIndex === LEVELS.length - 1;
  progress.stars[levelIndex] = Math.max(progress.stars[levelIndex], stars);
  saveProgress(progress);
  const next = isLast ? levelIndex : levelIndex + 1;
  onPlay = () => startLevel(next);
  showPanel(
    isLast ? 'The diamond is yours' : 'You got away',
    `${stars} of 3 stars. Loops used: ${loopsUsed(state)}. Target: ${target}.`,
    isLast ? 'Play again' : 'Next level',
  );
}

// Page

function showPanel(title, text, button) {
  session.running = false;
  held.length = 0;
  ui.title.textContent = title;
  ui.text.textContent = text;
  ui.play.textContent = button;
  ui.levels.replaceChildren(...LEVELS.map(levelButton));
  ui.panel.hidden = false;
  ui.play.focus();
}

// On phones the notice covers the paintings on the top wall, so it fades out.
function showNotice(text) {
  ui.notice.textContent = text;
  if (!isMobile) return;
  for (const animation of ui.notice.getAnimations()) animation.cancel();
  ui.notice.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: HINT_MS, fill: 'forwards' });
}

function levelButton(level, index) {
  const button = document.createElement('button');
  const stars = progress.stars[index];
  const status = isUnlocked(index) ? `${stars} of 3 stars` : 'locked';
  button.textContent = `${index + 1} ${isUnlocked(index) ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : 'locked'}`;
  button.title = level.name;
  button.setAttribute('aria-label', `Level ${index + 1}, ${level.name}, ${status}`);
  button.disabled = !isUnlocked(index);
  button.addEventListener('click', () => {
    unlockAudio();
    startLevel(index);
  });
  return button;
}

function drawHud({ tick, hasLoot, level, echoes }) {
  const left = LOOP_TICKS - tick;
  ui.level.textContent = `${levelIndex + 1}. ${level.name}`;
  ui.echoes.textContent = `Echoes ${echoes.length}/${level.echoLimit}`;
  ui.time.textContent = ((left * TICK_MS) / 1000).toFixed(1);
  ui.bar.value = left;
  const loot = level.loot ?? 'painting';
  ui.loot.textContent = hasLoot ? 'Got it. Get out!' : `Find the ${loot}`;
}

// Sound

function sound(name) {
  if (!progress.muted) playSound(name);
}

function snapshot({ player, switches, doors, guards, bullets, hasLoot, status }) {
  return {
    place: `${player.x},${player.y}`,
    switches: switches.map((sw) => sw.on).join(),
    doors: doors.map((door) => door.open).join(),
    police: guards.some((guard) => guard.kind === 'police' && guard.active),
    shots: bullets.filter((bullet) => bullet.isNew).length,
    hasLoot,
    status,
  };
}

function playSounds(before, after) {
  if (after.place !== before.place) sound('step');
  if (after.switches !== before.switches) sound('switch');
  if (after.doors !== before.doors) sound('door');
  if (after.police && !before.police) sound('alarm');
  if (after.shots > 0) sound('shot');
  if (after.hasLoot && !before.hasLoot) sound('loot');
  if (after.status === 'caught') sound('caught');
  if (after.status === 'won') sound('win');
}

function drawMute() {
  ui.mute.textContent = progress.muted ? '🔇' : '🔊';
  ui.mute.setAttribute('aria-label', progress.muted ? 'Turn sound on' : 'Turn sound off');
}

// Input

window.addEventListener('keydown', (event) => {
  const dir = KEYS[event.code];
  const action = session.running ? ACTION_KEYS[event.code] : null;
  if ((!dir && !action) || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  if (event.repeat) return;
  if (action) act(action);
  else press(dir);
});

window.addEventListener('keyup', (event) => release(KEYS[event.code]));

window.addEventListener('blur', () => {
  held.length = 0;
});

// One finger steers the whole pad, so it can slide from one direction to another.
const pad = document.getElementById('pad');
let padButton = null;

function steer(button) {
  if (button === padButton) return;
  if (padButton) release(padButton.dataset.dir);
  padButton?.classList.remove('pressed');
  padButton = button;
  padButton?.classList.add('pressed');
  if (padButton) press(padButton.dataset.dir);
}

for (const type of ['pointerdown', 'pointermove']) {
  pad.addEventListener(type, (event) => {
    if (event.buttons === 0) return;
    event.preventDefault();
    const button = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-dir]');
    if (button) steer(button); // between buttons, keep going the same way
  });
}
for (const type of ['pointerup', 'pointercancel']) pad.addEventListener(type, () => steer(null));
window.addEventListener('contextmenu', (event) => {
  if (isMobile) event.preventDefault();
});

for (const button of document.querySelectorAll('[data-action]')) {
  button.addEventListener('click', () => {
    act(button.dataset.action);
    button.blur(); // so Space ends the loop instead of pressing this button again
  });
}

ui.play.addEventListener('click', () => {
  unlockAudio();
  onPlay();
});

ui.mute.addEventListener('click', () => {
  progress.muted = !progress.muted;
  saveProgress(progress);
  drawMute();
  ui.mute.blur();
});

ui.bar.max = LOOP_TICKS;
drawMute();
drawHud(session.state);
showPanel(
  'Echo Heist',
  'Take the painting and reach the exit within 20 seconds. Each loop you finish comes back as an echo that repeats your moves.',
  levelIndex === 0 ? 'Start' : `Continue with level ${levelIndex + 1}`,
);

new Phaser.Game({
  parent: 'game',
  width: 16 * TILE,
  height: 10 * TILE,
  pixelArt: true,
  backgroundColor: '#14141f',
  scale: { mode: Phaser.Scale.NONE }, // style.css sizes the canvas
  audio: { noAudio: true },
  scene: new GameScene(session),
});
