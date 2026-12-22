import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/levels.js';
import {
  LOOP_TICKS, canAct, createState, endLoop, loopsUsed, resetLevel, retryLoop, starsFor, step, takeTicks,
  ticksToChange, undoEcho,
} from '../src/sim.js';

const DIRS = { U: 'up', D: 'down', L: 'left', R: 'right' };
const ROOM = { name: 'Test', map: ['#####', '#S.$#', '#.b.#', '###E#'] };

// Plays one letter per move; '-' waits one tick.
function play(state, moves) {
  for (const m of moves) {
    step(state, DIRS[m] ?? null);
    while (state.status === 'playing' && !canAct(state)) step(state, null);
  }
  return state;
}

const position = ({ player }) => [player.x, player.y];

test('a move takes two ticks and ignores input until it ends', () => {
  const state = createState(ROOM);
  step(state, 'right');
  assert.equal(canAct(state), false);
  step(state, 'down');
  assert.deepEqual(position(state), [2, 1]);
  assert.equal(canAct(state), true);
});

test('waiting leaves the thief in place', () => {
  const state = play(createState(ROOM), '---');
  assert.deepEqual(position(state), [1, 1]);
  assert.equal(state.tick, 3);
});

test('walls and plants block, and a blocked move still takes two ticks', () => {
  const wall = play(createState(ROOM), 'U');
  assert.deepEqual(position(wall), [1, 1]);
  assert.equal(wall.tick, 2);
  assert.equal(wall.player.dir, 'up');
  assert.deepEqual(position(play(createState(ROOM), 'RD')), [2, 1]);
});

test('the exit is shut until the painting is taken', () => {
  const room = { name: 'Test', map: ['#####', '#S.$#', '#E###'] };
  const state = play(createState(room), 'D');
  assert.deepEqual(position(state), [1, 1]);
  play(state, 'RR');
  assert.equal(state.hasLoot, true);
  assert.equal(state.status, 'playing');
  play(state, 'LLD');
  assert.equal(state.status, 'won');
});

test('the loop times out after 200 ticks and then stops', () => {
  const state = createState(ROOM);
  for (let i = 0; i < LOOP_TICKS - 1; i++) step(state, null);
  assert.equal(state.status, 'playing');
  step(state, null);
  assert.equal(state.status, 'timeout');
  step(state, 'right');
  assert.equal(state.tick, 200);
  assert.deepEqual(position(state), [1, 1]);
});

test('reaching the exit on the last tick wins', () => {
  const state = play(createState(ROOM), 'RRD');
  while (state.tick < LOOP_TICKS - 2) step(state, null);
  play(state, 'D');
  assert.equal(state.tick, LOOP_TICKS);
  assert.equal(state.status, 'won');
});

test('the same inputs give the same result at 30, 60 and 144 fps', () => {
  const inputs = Array.from({ length: LOOP_TICKS }, (_, i) => ['right', 'down', 'left', null, 'up'][(i * 7) % 5]);
  const run = (fps) => {
    const state = createState(LEVELS[0]);
    const clock = { ms: 0 };
    while (state.status === 'playing') {
      for (let n = takeTicks(clock, 1000 / fps); n > 0; n--) step(state, inputs[state.tick]);
    }
    return state;
  };
  assert.deepEqual(run(30), run(60));
  assert.deepEqual(run(144), run(60));
});

test('a long pause does not skip ahead', () => {
  assert.ok(takeTicks({ ms: 0 }, 60_000) <= 2);
});

const DOOR_ROOM = { name: 'Test', echoLimit: 2, map: ['########', '#xS..X$#', '######E#'] };

test('an echo holds a switch and its door stays open', () => {
  let state = play(createState(DOOR_ROOM), 'L');
  assert.equal(state.doors[0].open, true);
  state = endLoop(state);
  assert.equal(state.tick, 0);
  assert.equal(state.doors[0].open, false);
  play(state, 'RRRRD');
  assert.equal(state.echoes[0].x, 1);
  assert.equal(state.status, 'won');
  assert.equal(loopsUsed(state), 2);
});

test('a door shuts when its switch is released', () => {
  const state = play(createState(DOOR_ROOM), 'LR');
  assert.equal(state.doors[0].open, false);
  assert.deepEqual(position(play(state, 'RRR')), [4, 1]);
});

test('a door needs every switch with its letter', () => {
  const room = { name: 'Test', echoLimit: 1, map: ['########', '#xSx.X$#', '######E#'] };
  let state = play(createState(room), 'L');
  assert.equal(state.doors[0].open, false);
  state = play(endLoop(state), 'R');
  assert.equal(state.doors[0].open, true);
});

test('a door does not shut on a thief', () => {
  const room = { name: 'Test', echoLimit: 1, map: ['########', '#.xSX$E#', '########'] };
  const state = createState(room, [['left', null, 'left']]);
  play(state, 'RR');
  assert.equal(state.player.x, 4, 'bumps once, then enters');
  assert.equal(state.switches[0].on, false);
  assert.equal(state.doors[0].open, true);
  play(state, 'R');
  assert.equal(state.doors[0].open, false);
});

test('an echo repeats inputs, so it can bump into a door that is now shut', () => {
  const recorded = ['right', null, 'right', null, 'right', null, 'left', null];
  const state = play(createState(DOOR_ROOM, [recorded]), '--------');
  assert.equal(state.echoes[0].x, 3, 'two steps, one bump, one step back');
});

test('an echo repeats a run exactly, then stands still', () => {
  const first = play(createState(DOOR_ROOM), 'R-RL-');
  const end = position(first);
  const ticks = first.tick;
  const second = endLoop(first);
  for (let i = 0; i < ticks + 10; i++) step(second, null);
  assert.deepEqual([second.echoes[0].x, second.echoes[0].y], end);
});

test('echoes cannot take the painting or win', () => {
  const room = { name: 'Test', echoLimit: 1, map: ['#####', '#S$E#', '#####'] };
  const state = play(createState(room, [['right', null, 'right', null]]), '------');
  assert.equal(state.hasLoot, false);
  assert.equal(state.status, 'playing');
});

test('a run past the echo limit is not saved', () => {
  let state = createState(DOOR_ROOM);
  for (let i = 0; i < 3; i++) state = endLoop(play(state, 'R'));
  assert.equal(state.echoes.length, 2);
  assert.equal(state.tick, 0);
});

test('a run that times out can be kept as an echo', () => {
  const state = createState(DOOR_ROOM);
  while (state.status === 'playing') step(state, null);
  assert.equal(endLoop(state).echoes[0].inputs.length, LOOP_TICKS);
});

test('undo removes the newest echo and reset removes them all', () => {
  let state = endLoop(play(createState(DOOR_ROOM), 'L'));
  state = endLoop(play(state, 'R'));
  const undone = undoEcho(state);
  assert.deepEqual(undone.echoes.map((e) => e.inputs[0]), ['left']);
  assert.equal(undone.tick, 0);
  assert.equal(resetLevel(state).echoes.length, 0);
  assert.equal(undoEcho(createState(DOOR_ROOM)).echoes.length, 0);
});

// Rooms below need S, and sometimes other tiles, only to be valid.
const wait = (state, ticks) => play(state, '-'.repeat(ticks));
const guardPosition = ({ guards }) => [guards[0].x, guards[0].y];

test('a patrol guard walks its route at four ticks per tile', () => {
  const room = { name: 'Test', map: ['#####', '#...#', '#####', '#S..#', '#####'], guards: [{ kind: 'patrol', route: [[1, 1], [3, 1]] }] };
  const state = createState(room);
  const seen = [1, 5, 9, 13].map((tick) => guardPosition(wait(state, tick - state.tick))[0]);
  assert.deepEqual(seen, [2, 3, 2, 1]);
});

test('a guard catches a thief it touches or swaps places with', () => {
  const guards = [{ kind: 'patrol', route: [[4, 1], [1, 1]] }];
  const touched = wait(createState({ name: 'Test', map: ['######', '#S...#', '######'], guards }), 20);
  assert.equal(touched.status, 'caught');
  assert.equal(touched.caughtBy, 'guard');
  const swap = createState({ name: 'Test', map: ['######', '#..S.#', '######'], guards });
  step(swap, 'right');
  assert.equal(swap.status, 'caught');
});

test('a patrol guard ignores thieves it can see', () => {
  const room = { name: 'Test', map: ['#######', '#....S#', '#######'], guards: [{ kind: 'patrol', route: [[1, 1]], dir: 'right' }] };
  assert.equal(wait(createState(room), 30).status, 'playing');
});

test('a chaser sees five tiles ahead but not six, and not through walls', () => {
  const guards = [{ kind: 'chaser', route: [[1, 1]], dir: 'right' }];
  const mode = (row) => createState({ name: 'Test', map: ['#########', row, '#########'], guards }).guards[0].mode;
  assert.equal(mode('#.....S.#'), 'chase');
  assert.equal(mode('#......S#'), 'patrol');
  assert.equal(mode('#..#S...#'), 'patrol');
});

test('a chaser picks the nearest thief when several come into view at once', () => {
  const room = {
    name: 'Test',
    echoLimit: 2,
    map: ['########', '#.X..S.#', '#####x##', '########'],
    guards: [{ kind: 'chaser', route: [[1, 1]], dir: 'right' }],
  };
  const state = createState(room, [['left', null], ['down', null]]); // the second echo opens the door
  step(state, null);
  assert.equal(state.guards[0].target, state.echoes[0]);
});

test('a chaser returns to its post after a catch', () => {
  const room = {
    name: 'Test',
    echoLimit: 1,
    map: ['#########', '#......S#', '#######.#', '#########'],
    guards: [{ kind: 'chaser', route: [[1, 1]], dir: 'right' }],
  };
  const state = createState(room, [['left', null]]);
  play(state, 'D');
  while (!state.echoes[0].out) step(state, null);
  wait(state, 40);
  assert.deepEqual(guardPosition(state), [1, 1]);
  assert.equal(state.guards[0].dir, 'right');
  assert.equal(state.status, 'playing');
});

test('a caught echo is out and releases its switch', () => {
  const room = {
    name: 'Test',
    echoLimit: 1,
    map: ['########', '#x.....#', '#S######', '########'],
    guards: [{ kind: 'patrol', route: [[6, 1], [1, 1]] }],
  };
  const state = createState(room, [['up', null]]);
  wait(state, 4);
  assert.equal(state.switches[0].on, true);
  wait(state, 20);
  assert.equal(state.echoes[0].out, true);
  assert.equal(state.switches[0].on, false);
  assert.equal(retryLoop(state).echoes[0].out, false);
});

const LASER_ROOM = {
  name: 'Test',
  echoLimit: 1,
  map: ['######', '#....#', '#S...#', '#x...#', '######'],
  lasers: [{ x: 2, y: 0, dir: 'down', switch: 'x' }],
};

test('a laser catches the player unless its switch is held', () => {
  const state = play(createState(LASER_ROOM), 'R');
  assert.equal(state.caughtBy, 'laser');
  const safe = createState(LASER_ROOM, [['down', null]]);
  assert.equal(play(safe, '--R').status, 'playing');
});

test('an echo survives a laser and shields the tiles behind it', () => {
  const inputs = ['up', null, 'right', null];
  const state = play(createState(LASER_ROOM, [inputs]), '----');
  assert.equal(state.echoes[0].out, false);
  assert.deepEqual(state.lasers[0].beam, []);
  assert.equal(play(state, 'R').status, 'playing');
});

test('a camera turns clockwise every ten ticks and catches what it sees', () => {
  const room = {
    name: 'Test',
    echoLimit: 1,
    map: ['#####', '#...#', '#.#.#', '#..S#', '#####'],
    cameras: [{ x: 2, y: 2, dir: 'up' }],
  };
  const state = createState(room, [['up', null]]);
  const dirs = [state.cameras[0].dir];
  for (let i = 0; i < 4; i++) dirs.push(wait(state, 10).cameras[0].dir);
  assert.deepEqual(dirs, ['up', 'right', 'down', 'left', 'up']);
  assert.equal(state.echoes[0].out, true);
  assert.equal(state.status, 'playing');
  assert.equal(play(createState(room), 'UUL').caughtBy, 'camera');
});

test('a timed door follows its timer and does not shut on a thief', () => {
  const room = { name: 'Test', map: ['#####', '#ST.#', '#####'], timer: [[4, 8]] };
  const state = createState(room);
  assert.equal(ticksToChange(room, 0), 4);
  assert.equal(ticksToChange(room, 5), 3);
  assert.equal(ticksToChange(room, 8), null);
  assert.equal(wait(state, 3).doors[0].open, false);
  assert.equal(wait(state, 1).doors[0].open, true);
  play(state, 'R');
  assert.equal(wait(state, 10).doors[0].open, true);
  assert.equal(play(state, 'R').doors[0].open, false);
});

test('an alarm sends the officer after whoever set it off, and the police door stays open until they return', () => {
  const room = { name: 'Test', echoLimit: 1, map: ['##########', '#S.....!.#', '#.########', '#P########'] };
  const state = createState(room, [Array.from({ length: 12 }, (_, i) => (i % 2 ? null : 'right'))]);
  const police = () => state.doors.find((door) => door.char === 'P').open;
  assert.equal(police(), false);
  play(state, 'RRR');
  wait(state, 6);
  assert.equal(state.guards[0].active, true);
  assert.equal(state.guards[0].target, state.echoes[0]);
  assert.equal(police(), true);
});

test('the officer goes home after a catch and the police door shuts', () => {
  const room = { name: 'Test', echoLimit: 1, map: ['#######', '#P.S.!#', '###.###', '###.###', '###.###', '#######'] };
  const state = createState(room, [['right', null, 'right', null]]);
  play(state, 'DDD');
  while (!state.echoes[0].out) step(state, null);
  assert.equal(state.guards[0].active, true);
  wait(state, 30);
  assert.equal(state.status, 'playing');
  assert.equal(state.guards[0].active, false);
  assert.equal(state.doors[0].open, false);
});

const GUN_ROOM = {
  name: 'Test',
  echoLimit: 1,
  map: ['########', '#......#', '#S.x...#', '########'],
  guns: [{ x: 0, y: 1, dir: 'right', first: 2, every: 10 }],
};

test('a gun fires on schedule and its bullet takes two ticks per tile', () => {
  const state = createState(GUN_ROOM);
  const columns = [];
  for (let i = 0; i < 12; i++) {
    step(state, null);
    columns.push(state.bullets.map((bullet) => bullet.x).join());
  }
  assert.deepEqual(columns, ['', '1', '1', '2', '2', '3', '3', '4', '4', '5', '5', '6,1']);
});

test('a bullet catches the player, and a held switch silences its gun', () => {
  assert.equal(wait(play(createState(GUN_ROOM), 'U'), 4).caughtBy, 'bullet');
  const room = { ...GUN_ROOM, guns: [{ ...GUN_ROOM.guns[0], first: 6, switch: 'x' }] };
  const state = play(createState(room, [['right', null, 'right', null]]), '----U');
  assert.equal(wait(state, 20).status, 'playing');
});

test('a bullet cannot pass through a thief moving toward it', () => {
  const room = { ...GUN_ROOM, map: ['########', '#..S...#', '########'] };
  const state = createState(room);
  wait(state, 5);
  assert.equal(state.bullets[0].x, 2);
  step(state, 'left');
  assert.equal(state.caughtBy, 'bullet');
});

test('an echo stops a bullet and is out', () => {
  const state = createState({ ...GUN_ROOM, map: ['########', '#.S....#', '########'] }, [['left', null]]);
  play(state, 'RR');
  wait(state, 5);
  assert.equal(state.echoes[0].out, true);
  assert.equal(state.status, 'playing');
  assert.deepEqual(state.bullets, []);
});

test('an armed guard shoots three ticks after seeing a thief, then every eight', () => {
  const room = {
    name: 'Test',
    echoLimit: 2,
    map: ['#########', '#......S#', '#########'],
    guards: [{ kind: 'armed', route: [[1, 1]], dir: 'right' }],
  };
  // Both echoes step into view on tick 1, five tiles from the guard. Each takes one bullet.
  const state = createState(room, [['left', null], ['left', null]]);
  const shots = [];
  for (let i = 0; i < 20; i++) {
    step(state, null);
    if (state.bullets.some((bullet) => bullet.isNew)) shots.push(state.tick);
  }
  assert.deepEqual(shots, [3, 11, 19]);
  assert.deepEqual(state.echoes.map((echo) => echo.out), [true, true]);
  assert.equal(state.status, 'playing');
});

test('stars drop by one for each loop over the target, down to one', () => {
  const stars = (echoes) => starsFor(createState({ ...DOOR_ROOM, target: 2 }, Array(echoes).fill([])));
  assert.deepEqual([0, 1, 2, 3, 4].map(stars), [3, 3, 2, 1, 1]);
});

test('level 2 cannot be won without an echo', () => {
  const seen = new Set();
  let edge = [createState(LEVELS[1])];
  while (edge.length > 0) {
    const next = [];
    for (const state of edge) {
      for (const move of 'UDLR') {
        const after = play(structuredClone(state), move);
        assert.notEqual(after.status, 'won');
        const key = [position(after), after.hasLoot, after.doors[0].open].join();
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ ...after, tick: 0, inputs: [] });
      }
    }
    edge = next;
  }
  assert.ok(seen.size > 30);
});

// One entry per loop. Every run but the last becomes an echo.
const SOLUTIONS = [
  ['DDDRRRRRUURRRDDRRRRRUUUDDDLLLLLDDDDLLD'],
  ['DDDDR', 'DRRRRRRRRRRUDDDDDDLD'],
  ['UULLLLLLUUU', 'UURRRRRUUU', 'UUL----------------UUUUDDDDDDD'],
  ['DDDDD', 'DRR----RRRRDDDD', 'DRR----RRRRR--------RRRRUDDDDDDD'],
  ['DDDD', '--UDUDDRRRDDDRRRUURLDDRRDDRRRRD'],
  ['DDLDDD', 'DRUUULL', 'RRRD-D-URRRRURRRRULDLLL-DDRDRRDDD'],
  ['DDDDD', 'DDDDDRRRRRR', '--UDRRRRRRRRRRRDDDDDDD'],
  [
    'DDDDDDRL--------------R--------------------------L----------R--------------------------L----------R',
    'DD-----RRRR--------------RRRRUU------RRDD--DDDDD',
  ],
  ['DDDDD', 'UDUDUDUDUDUDDRRRRDDDDRR', 'UDUDUDUDUDUDUDUDUDDRRRRUUDUDUDUDDRRRRRURRDDDLDDDRD'],
  ['DDDDRRRRRDD', '------------LDDDDDD', 'RRRRRDDD--------U-DRRRRUURULDDDLLLLLLDLDDD'],
  [
    'DDDDD', '-UDRRRRDDDRDDDL', '--UDUDUDUDUDUDUDUDUDRRRRDDDRRRRRRRUUUUL',
    'UDUDUDUDUDUDUDUDUDUDRRRRDDDRRRRRRRUUULDRDDDDDD',
  ],
  ['DDDDD', 'RRD---RRRRDDRDD--RRRRDLLLLLLLD'],
  ['RRDDRRRRR', 'RRDDRRRRRRLRRURRUDRDDLDDDD'],
  ['DDDDD', 'RR-----RRDDDDDD', 'RR-----RRD-RRRRRRRUDDDDDDD'],
  [
    'RUURRRRRRURDRURRDDRDD', 'RDDDDRRRRRRR', 'LDDDD',
    'RUURRRRR-----UDRRU-D-L-L-DDDUUURURRRRDDDDDDDLD',
  ],
];

LEVELS.forEach((level, i) => {
  test(`level ${i + 1} is well formed and its solution meets the target`, () => {
    assert.equal(level.map.length, 10);
    assert.ok(level.map.every((row) => row.length === 16));
    for (const c of 'S$E') assert.equal(level.map.join('').split(c).length, 2, c);
    const runs = SOLUTIONS[i];
    let state = createState(level);
    for (const run of runs.slice(0, -1)) {
      play(state, run);
      assert.equal(state.status, 'playing', 'only a run that was not caught can become an echo');
      state = endLoop(state);
    }
    play(state, runs.at(-1));
    assert.equal(state.status, 'won');
    assert.ok(loopsUsed(state) <= level.target);
    assert.ok(level.echoLimit >= level.target - 1);
    assert.equal(starsFor(state), 3);
  });
});
