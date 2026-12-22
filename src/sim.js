// Game rules. No browser or Phaser code, no randomness and no clock,
// so the same inputs always give the same result.

export const TICK_MS = 100;
export const LOOP_TICKS = 200;
export const CAMERA_TURN_TICKS = 10;

const MOVE_TICKS = 2;
const PATROL_TICKS = 4;
const CHASE_TICKS = 3;
const SIGHT_TILES = 5;
const AIM_TICKS = 3; // an armed guard's first shot comes this long after seeing a thief
const RELOAD_TICKS = 8;
const GUN_WARNING_TICKS = 3;
const BULLET_TICKS = 2; // per tile, the same as a thief
const MAX_FRAME_MS = 250;
const WALLS = '#pq';
const STEPS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
const CLOCKWISE = Object.keys(STEPS);

// echoInputs holds one list of inputs per echo, oldest first.
export function createState(level, echoInputs = []) {
  const start = findTile(level, 'S');
  const state = {
    level,
    tick: 0,
    status: 'playing', // playing, won, caught or timeout
    caughtBy: null, // guard, police, laser, camera or bullet
    hasLoot: false,
    player: createThief(start),
    inputs: [], // the player's input on each tick so far
    echoes: echoInputs.map((inputs) => ({ ...createThief(start), inputs })),
    switches: findTiles(level, 'xyz').map((tile) => ({ ...tile, on: false })),
    doors: findTiles(level, 'XYZTP').map((tile) => ({ ...tile, open: false })),
    alarms: findTiles(level, '!').map((tile) => ({ ...tile, on: false })),
    lasers: (level.lasers ?? []).map((laser) => ({ ...laser, beam: [] })),
    cameras: (level.cameras ?? []).map((camera) => ({ ...camera, startDir: camera.dir, sight: [] })),
    guards: (level.guards ?? []).map(createGuard),
    guns: (level.guns ?? []).map((gun) => ({ ...gun, warning: false })),
    bullets: [],
  };
  for (const { x, y } of findTiles(level, 'P')) state.guards.push(createGuard({ kind: 'police', route: [[x, y]] }));
  updateRoom(state);
  updateCameras(state);
  for (const guard of state.guards) look(state, guard);
  return state;
}

// Restarts the room with the finished run as a new echo, if the level allows another.
export function endLoop(state) {
  const saved = canSaveEcho(state) ? [state.inputs] : [];
  return createState(state.level, [...echoInputs(state), ...saved]);
}

export function canSaveEcho(state) {
  return state.echoes.length < state.level.echoLimit;
}

// Restarts the loop without saving the current run.
export function retryLoop(state) {
  return createState(state.level, echoInputs(state));
}

export function undoEcho(state) {
  return createState(state.level, echoInputs(state).slice(0, -1));
}

export function resetLevel(state) {
  return createState(state.level);
}

export function loopsUsed(state) {
  return state.echoes.length + 1;
}

export function starsFor(state) {
  return Math.min(3, Math.max(1, 3 + state.level.target - loopsUsed(state)));
}

export function findTile(level, char) {
  return findTiles(level, char)[0];
}

export function findTiles({ map }, chars) {
  return map.flatMap((row, y) => [...row].flatMap((char, x) => (chars.includes(char) ? [{ x, y, char }] : [])));
}

export function canAct(state) {
  return state.player.busy === 0;
}

// Ticks until a timed door next opens or shuts, or null if it stays as it is.
export function ticksToChange(level, tick) {
  return level.timer.flat().find((t) => t > tick) - tick || null;
}

// Advances the room by one tick. input is a direction or null.
export function step(state, input) {
  if (state.status !== 'playing') return;
  moveThief(state, state.player, input);
  for (const echo of state.echoes) {
    if (!echo.out) moveThief(state, echo, echo.inputs[state.tick] ?? null);
  }
  state.inputs.push(input);
  state.tick++;
  updateRoom(state);
  for (const guard of state.guards) {
    moveGuard(state, guard);
    look(state, guard);
  }
  updateCameras(state);
  updateBullets(state);
  checkCatches(state);
  if (state.status !== 'playing') return;
  updateGoal(state);
  if (state.status === 'playing' && state.tick === LOOP_TICKS) state.status = 'timeout';
}

// Turns frame time into whole ticks. The cap stops a long pause from skipping ahead.
export function takeTicks(clock, deltaMs) {
  clock.ms += Math.min(deltaMs, MAX_FRAME_MS);
  const ticks = Math.floor(clock.ms / TICK_MS);
  clock.ms -= ticks * TICK_MS;
  return ticks;
}

function echoInputs(state) {
  return state.echoes.map((echo) => echo.inputs);
}

function activeThieves({ player, echoes }) {
  return [player, ...echoes.filter((echo) => !echo.out)];
}

const sameTile = (a, b) => a.x === b.x && a.y === b.y;
const justLeft = (mover) => mover.busy === mover.moveTicks - 1;

// Movement. fromX and fromY are where the current move began, for drawing the glide.

function createThief({ x, y }) {
  return { x, y, fromX: x, fromY: y, dir: 'down', busy: 0, moveTicks: MOVE_TICKS, out: false };
}

function moveThief(state, thief, input) {
  if (thief.busy === 0) {
    settle(thief);
    if (!input) return;
    const [dx, dy] = STEPS[input];
    thief.dir = input;
    thief.busy = MOVE_TICKS;
    if (!isBlocked(state, thief.x + dx, thief.y + dy)) {
      thief.x += dx;
      thief.y += dy;
    }
  }
  thief.busy--;
}

function settle(mover) {
  mover.fromX = mover.x;
  mover.fromY = mover.y;
}

function isBlocked(state, x, y) {
  return state.level.map[y]?.[x] === 'b' || blocksSight(state, x, y);
}

function blocksSight(state, x, y) {
  const tile = state.level.map[y]?.[x] ?? '#';
  const door = state.doors.find((d) => d.x === x && d.y === y);
  if (door) return !door.open;
  return WALLS.includes(tile) || (tile === 'E' && !state.hasLoot);
}

// Switches, doors, alarms and lasers

function updateRoom(state) {
  const thieves = activeThieves(state);
  for (const sw of state.switches) sw.on = thieves.some((thief) => sameTile(thief, sw));
  updateAlarms(state, thieves);
  for (const door of state.doors) door.open = isDoorHeldOpen(state, door) || isOccupied(state, door);
  for (const laser of state.lasers) {
    const off = laser.switch && areSwitchesOn(state, laser.switch);
    laser.beam = off ? [] : beamTiles(state, laser);
  }
}

function isDoorHeldOpen(state, door) {
  if (door.char === 'T') return state.level.timer.some(([from, to]) => from <= state.tick && state.tick < to);
  if (door.char === 'P') return state.guards.some((guard) => guard.kind === 'police' && guard.active);
  return areSwitchesOn(state, door.char.toLowerCase());
}

function areSwitchesOn({ switches }, char) {
  return switches.filter((sw) => sw.char === char).every((sw) => sw.on);
}

function isOccupied(state, tile) {
  const guards = state.guards.filter((guard) => guard.active);
  return [...activeThieves(state), ...guards].some((someone) => sameTile(someone, tile));
}

// Stepping onto an alarm sends the officer after whoever set it off.
function updateAlarms(state, thieves) {
  const officer = state.guards.find((guard) => guard.kind === 'police');
  for (const alarm of state.alarms) {
    const thief = thieves.find((t) => sameTile(t, alarm));
    if (thief && !alarm.on && !officer.active) {
      Object.assign(officer, { active: true, mode: 'chase', target: thief, tracking: true });
    }
    alarm.on = Boolean(thief);
  }
}

// An echo survives the beam and stops it, so its own tile and those behind it are safe.
function beamTiles(state, laser) {
  const tiles = tilesAhead(state, laser, Infinity);
  const echoes = state.echoes.filter((echo) => !echo.out);
  const end = tiles.findIndex((tile) => echoes.some((echo) => sameTile(echo, tile)));
  return end < 0 ? tiles : tiles.slice(0, end);
}

function tilesAhead(state, { x, y, dir }, limit) {
  const [dx, dy] = STEPS[dir];
  const tiles = [];
  for (let i = 1; i <= limit && !blocksSight(state, x + dx * i, y + dy * i); i++) {
    tiles.push({ x: x + dx * i, y: y + dy * i });
  }
  return tiles;
}

function updateCameras(state) {
  const turns = Math.floor(state.tick / CAMERA_TURN_TICKS);
  for (const camera of state.cameras) {
    camera.dir = CLOCKWISE[(CLOCKWISE.indexOf(camera.startDir) + turns) % 4];
    camera.sight = tilesAhead(state, camera, SIGHT_TILES);
  }
}

// Guns and bullets. A bullet flies until it hits something.

function updateBullets(state) {
  state.bullets = state.bullets.flatMap((bullet) => (
    bullet.busy > 0 ? [{ ...bullet, busy: bullet.busy - 1, isNew: false }] : fire(state, bullet, false)
  ));
  for (const gun of state.guns) {
    const off = Boolean(gun.switch) && areSwitchesOn(state, gun.switch);
    const wait = ticksToShot(gun, state.tick);
    gun.warning = !off && wait <= GUN_WARNING_TICKS;
    if (!off && wait === 0) state.bullets.push(...fire(state, gun));
  }
  for (const guard of state.guards) {
    if (guard.aim >= AIM_TICKS && (guard.aim - AIM_TICKS) % RELOAD_TICKS === 0) state.bullets.push(...fire(state, guard));
  }
}

// A gun fires on tick first, then on every multiple of every ticks after it.
function ticksToShot({ first, every }, tick) {
  return tick <= first ? first - tick : (every - ((tick - first) % every)) % every;
}

// The bullet one tile ahead of a gun, guard or bullet, or nothing if a wall is in the way.
function fire(state, { x, y, dir }, isNew = true) {
  return tilesAhead(state, { x, y, dir }, 1).map((tile) => (
    { ...tile, fromX: x, fromY: y, dir, isNew, busy: BULLET_TICKS - 1, moveTicks: BULLET_TICKS }
  ));
}

function isHit(bullet, thief) {
  const passed = justLeft(bullet) && justLeft(thief)
    && bullet.x === thief.fromX && bullet.y === thief.fromY && bullet.fromX === thief.x && bullet.fromY === thief.y;
  return sameTile(bullet, thief) || passed;
}

// Guards. kind is patrol, chaser, armed or police; the route is a list of corners walked in a circle.

function createGuard({ kind, route, dir = 'down' }) {
  const [x, y] = route[0];
  return {
    kind,
    x, y, fromX: x, fromY: y, dir, busy: 0, moveTicks: PATROL_TICKS,
    postDir: dir,
    route,
    leg: 0,
    active: kind !== 'police', // the officer waits behind the police door
    mode: 'patrol', // patrol, chase or return
    target: null,
    tracking: false, // true when the officer knows where the target is without seeing it
    seen: null, // where the target was last seen
    sawTarget: false,
    aim: 0, // ticks an armed guard has had a thief in sight
    sight: [],
  };
}

function moveGuard(state, guard) {
  if (!guard.active) return;
  if (guard.busy === 0) {
    settle(guard);
    if (guard.aim > 0) return; // armed guards stand still to shoot
    const goal = nextGoal(guard);
    const dir = goal && directionTo(state, guard, goal);
    if (!dir) return;
    guard.dir = dir;
    guard.x += STEPS[dir][0];
    guard.y += STEPS[dir][1];
    guard.moveTicks = guard.mode === 'chase' ? CHASE_TICKS : PATROL_TICKS;
    guard.busy = guard.moveTicks;
  }
  guard.busy--;
}

function nextGoal(guard) {
  if (guard.mode === 'chase') {
    const goal = guard.tracking ? guard.target : guard.seen;
    if (!guard.target.out && !sameTile(guard, goal)) return goal;
    Object.assign(guard, { mode: 'return', target: null, tracking: false, sawTarget: false });
  }
  const corner = toTile(guard.route[guard.leg]);
  if (!sameTile(guard, corner)) return corner;
  if (guard.kind === 'police') {
    guard.active = false;
    return null;
  }
  guard.mode = 'patrol';
  if (guard.route.length === 1) {
    guard.dir = guard.postDir;
    return null;
  }
  guard.leg = (guard.leg + 1) % guard.route.length;
  return toTile(guard.route[guard.leg]);
}

function toTile([x, y]) {
  return { x, y };
}

// First step of a shortest path, or null if there is none. Ties go up, right, down, left.
function directionTo(state, from, goal) {
  const seen = new Set([`${from.x},${from.y}`]);
  let edge = [{ x: from.x, y: from.y, first: null }];
  while (edge.length > 0) {
    const next = [];
    for (const tile of edge) {
      for (const dir of CLOCKWISE) {
        const x = tile.x + STEPS[dir][0];
        const y = tile.y + STEPS[dir][1];
        if (seen.has(`${x},${y}`) || isBlocked(state, x, y) || state.level.map[y][x] === 'E') continue;
        const first = tile.first ?? dir;
        if (goal.x === x && goal.y === y) return first;
        seen.add(`${x},${y}`);
        next.push({ x, y, first });
      }
    }
    edge = next;
  }
  return null;
}

// Tiles run from near to far and the player is checked first, so ties are settled the same way every time.
function look(state, guard) {
  guard.sight = guard.active && guard.kind !== 'patrol' ? tilesAhead(state, guard, SIGHT_TILES) : [];
  if (guard.tracking) return;
  if (guard.kind === 'armed') {
    const seesThief = guard.sight.some((tile) => activeThieves(state).some((thief) => sameTile(thief, tile)));
    guard.aim = seesThief ? guard.aim + 1 : 0;
    return;
  }
  if (guard.mode === 'chase') {
    const visible = guard.sight.some((tile) => sameTile(tile, guard.target));
    // One extra look as the target leaves view, so the guard follows it round a corner.
    if (visible || guard.sawTarget) guard.seen = { x: guard.target.x, y: guard.target.y };
    guard.sawTarget = visible;
    return;
  }
  for (const tile of guard.sight) {
    const thief = activeThieves(state).find((t) => sameTile(t, tile));
    if (thief) {
      Object.assign(guard, { mode: 'chase', target: thief, seen: { x: thief.x, y: thief.y }, sawTarget: true });
      return;
    }
  }
}

// Catches and goal

function checkCatches(state) {
  const { player, echoes, guards, lasers, cameras } = state;
  // Echoes are checked first, so one sharing the player's tile takes the bullet.
  state.bullets = state.bullets.filter((bullet) => {
    const echo = echoes.find((e) => !e.out && isHit(bullet, e));
    if (echo) echo.out = true;
    return !echo;
  });
  const catcher = (thief) => {
    const guard = guards.find((g) => g.active && (sameTile(g, thief) || haveSwapped(g, thief)));
    if (guard) return guard.kind === 'police' ? 'police' : 'guard';
    return cameras.some((camera) => camera.sight.some((tile) => sameTile(tile, thief))) ? 'camera' : null;
  };
  for (const echo of echoes) echo.out ||= Boolean(catcher(echo));
  const inBeam = lasers.some((laser) => laser.beam.some((tile) => sameTile(tile, player)));
  const isShot = state.bullets.some((bullet) => isHit(bullet, player));
  state.caughtBy = catcher(player) ?? (inBeam ? 'laser' : null) ?? (isShot ? 'bullet' : null);
  if (state.caughtBy) state.status = 'caught';
}

// True when both began their move on this tick and passed through each other.
function haveSwapped(guard, thief) {
  return justLeft(guard) && justLeft(thief)
    && guard.x === thief.fromX && guard.y === thief.fromY && thief.x === guard.fromX && thief.y === guard.fromY;
}

// The painting and exit count once the thief has finished moving onto them.
function updateGoal(state) {
  const { player, level } = state;
  if (player.busy > 0) return;
  const tile = level.map[player.y][player.x];
  if (tile === '$') state.hasLoot = true;
  if (tile === 'E') state.status = 'won';
}
