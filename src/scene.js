import * as Phaser from '../vendor/phaser.esm.min.js';
import { TICK_MS, findTile, ticksToChange } from './sim.js';

export const TILE = 16;

// Frame numbers are listed in SPEC.md.
const FLOOR = ['urban', 117];
const WALL_TOP = ['roguelike', 705];
const WALL_FRONT = ['roguelike', 876];
const DECOR = { p: ['indoor', 331], q: ['indoor', 383], b: ['indoor', 16] };
const PAINTING = ['indoor', 357];
const SWITCH = { up: 961, pressed: 962 };
const SWITCH_DOOR = { sheet: 'urban', closed: 339, open: 366 };
const DOORS = {
  X: SWITCH_DOOR,
  Y: SWITCH_DOOR,
  Z: SWITCH_DOOR,
  T: { sheet: 'roguelike', closed: 264, open: 265 },
  P: { sheet: 'urban', closed: 282, open: 309 },
};
const GUARD = {
  left: { idle: 0, walk: [4, 8] },
  down: { idle: 1, walk: [5, 9] },
  up: { idle: 2, walk: [6, 10] },
  right: { idle: 3, walk: [7, 11] },
};
const LENS = { up: [0, -4], right: [4, 0], down: [0, 4], left: [-4, 0] };
const [DARK, YELLOW, PINK, GREEN, RED, BLUE] = [0x14141f, 0xffd34d, 0xff8ad8, 0x7dff9a, 0xff4d4d, 0x4d8dff];
const BAR_TICKS = 50; // a timed door's bar is full at five seconds or more
const ECHO_ALPHA = 0.5;
const EXIT_CLOSED = 283;
const EXIT_OPEN = 310;
const THIEF = {
  left: { idle: 0, walk: [0, 1, 2] },
  right: { idle: 15, walk: [15, 16, 17] },
  up: { idle: 3, walk: [9, 10] },
  down: { idle: 6, walk: [12, 13] },
};

// Draws the session's state. It never changes the state itself.
export class GameScene extends Phaser.Scene {
  constructor(session) {
    super('game');
    this.session = session;
  }

  preload() {
    const size = { frameWidth: TILE, frameHeight: TILE };
    this.load.setPath('assets/');
    this.load.spritesheet('thief', 'thief.png', size);
    this.load.spritesheet('guard', 'guard.png', size);
    this.load.spritesheet('urban', 'urban.png', size);
    this.load.spritesheet('roguelike', 'roguelike.png', { ...size, spacing: 1 });
    this.load.spritesheet('indoor', 'indoor.png', { ...size, spacing: 1 });
  }

  create() {
    const { level, switches, doors, guards } = this.session.state;
    this.level = level;
    this.drawRoom(level.map);
    this.loot = level.loot === 'diamond' ? this.addDiamond(findTile(level, '$')) : this.addTile(findTile(level, '$'), PAINTING);
    this.exit = this.addTile(findTile(level, 'E'), ['urban', EXIT_CLOSED]);
    this.switches = switches.map((sw) => this.addTile(sw, ['roguelike', SWITCH.up]));
    this.doors = doors.map((door) => this.addTile(door, [DOORS[door.char].sheet, DOORS[door.char].closed]));
    for (const sw of switches) this.addSymbol(sw, 7);
    for (const door of doors) this.addSymbol(door, 3);
    for (const { x, y, switch: char } of level.lasers ?? []) {
      if (char) this.addSymbol({ x, y, char }, 4);
    }
    this.floorMarks = this.add.graphics();
    this.echoes = Array.from({ length: level.echoLimit }, () => (
      this.addTile(findTile(level, 'S'), ['thief', THIEF.down.idle]).setAlpha(ECHO_ALPHA)
    ));
    this.thief = this.addTile(findTile(level, 'S'), ['thief', THIEF.down.idle]);
    this.guards = guards.map((guard) => this.addTile(guard, ['guard', GUARD[guard.dir].idle]));
    this.topMarks = this.add.graphics();
    this.addWalks('thief', THIEF);
    this.addWalks('guard', GUARD);
  }

  addWalks(sheet, looks) {
    for (const [dir, { walk }] of Object.entries(looks)) {
      const key = `${sheet}-${dir}`;
      if (this.anims.exists(key)) continue; // kept from the previous level
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(sheet, { frames: walk }),
        frameRate: 10,
        repeat: -1,
      });
    }
  }

  update(_time, delta) {
    this.session.advance(delta);
    const { state, clock } = this.session;
    if (state.level !== this.level) {
      this.scene.restart();
      return;
    }
    const tickPart = clock.ms / TICK_MS;
    this.loot.setVisible(!state.hasLoot);
    this.exit.setFrame(state.hasLoot ? EXIT_OPEN : EXIT_CLOSED);
    state.switches.forEach((sw, i) => this.switches[i].setFrame(sw.on ? SWITCH.pressed : SWITCH.up));
    state.doors.forEach((door, i) => this.doors[i].setFrame(DOORS[door.char][door.open ? 'open' : 'closed']));
    this.echoes.forEach((sprite, i) => {
      const echo = state.echoes[i];
      sprite.setVisible(Boolean(echo) && !echo.out);
      if (echo) this.drawMover(sprite, echo, THIEF, tickPart);
    });
    this.guards.forEach((sprite, i) => {
      sprite.setVisible(state.guards[i].active);
      this.drawMover(sprite, state.guards[i], GUARD, tickPart);
    });
    this.drawMover(this.thief, state.player, THIEF, tickPart);
    this.drawFloorMarks(state);
    this.drawTopMarks(state, tickPart);
  }

  // Alarm tiles, sight areas and lasers, drawn under the thieves.
  drawFloorMarks({ alarms, guards, cameras, lasers }) {
    const g = this.floorMarks.clear();
    for (const { x, y, on } of alarms) {
      g.fillStyle(on ? RED : 0x8a2f3b).fillRect(x * TILE + 1, y * TILE + 1, 14, 14);
      drawAlert(g, x * TILE + 8, y * TILE + 4, 0xffffff);
    }
    g.fillStyle(YELLOW, 0.3);
    for (const { sight } of [...guards, ...cameras]) {
      for (const { x, y } of sight) g.fillRect(x * TILE, y * TILE, TILE, TILE);
    }
    for (const { beam, dir } of lasers) {
      const isVertical = dir === 'up' || dir === 'down';
      g.fillStyle(RED);
      for (const { x, y } of beam) {
        if (isVertical) g.fillRect(x * TILE + 7, y * TILE, 2, TILE);
        else g.fillRect(x * TILE, y * TILE + 7, TILE, 2);
      }
    }
  }

  // Cameras, laser emitters, guns, bullets, door bars and warnings, drawn over everything else.
  drawTopMarks(state, tickPart) {
    const g = this.topMarks.clear();
    for (const { x, y, dir } of state.cameras) {
      const [dx, dy] = LENS[dir];
      g.fillStyle(DARK).fillRect(x * TILE + 2, y * TILE + 2, 12, 12);
      g.fillStyle(0x9a9aad).fillRect(x * TILE + 4, y * TILE + 4, 8, 8);
      g.fillStyle(RED).fillRect(x * TILE + 6 + dx, y * TILE + 6 + dy, 4, 4);
    }
    for (const { x, y, dir, beam } of state.lasers) {
      const [dx, dy] = LENS[dir];
      g.fillStyle(DARK).fillRect(x * TILE + 4 + dx, y * TILE + 4 + dy, 8, 8);
      g.fillStyle(beam.length > 0 ? RED : 0x6b6b7d).fillRect(x * TILE + 6 + dx, y * TILE + 6 + dy, 4, 4);
    }
    for (const { x, y, dir, warning } of state.guns) {
      const [dx, dy] = LENS[dir];
      g.fillStyle(DARK).fillRect(x * TILE + 3, y * TILE + 3, 10, 10);
      g.fillStyle(0x6b6b7d).fillRect(x * TILE + 6 + dx, y * TILE + 6 + dy, 4, 4);
      g.fillStyle(warning ? YELLOW : DARK).fillRect(x * TILE + 7 + dx * 1.5, y * TILE + 7 + dy * 1.5, 2, 2);
    }
    for (const { x, y, fromX, fromY, dir, busy, moveTicks } of state.bullets) {
      const done = (moveTicks - busy - 1 + tickPart) / moveTicks;
      const [w, h] = dir === 'up' || dir === 'down' ? [2, 5] : [5, 2];
      const cx = Math.round((fromX + (x - fromX) * done) * TILE) + 8;
      const cy = Math.round((fromY + (y - fromY) * done) * TILE) + 8;
      g.fillStyle(DARK).fillRect(cx - w / 2 - 1, cy - h / 2 - 1, w + 2, h + 2);
      g.fillStyle(YELLOW).fillRect(cx - w / 2, cy - h / 2, w, h);
    }
    for (const { x, y, char } of state.doors) {
      const ticks = char === 'T' && ticksToChange(state.level, state.tick);
      if (!ticks) continue;
      g.fillStyle(DARK).fillRect(x * TILE + 1, y * TILE, 14, 4);
      g.fillStyle(YELLOW).fillRect(x * TILE + 2, y * TILE + 1, Math.ceil(12 * Math.min(1, ticks / BAR_TICKS)), 2);
    }
    state.guards.forEach((guard, i) => {
      if (!guard.active) return;
      const { x, y } = this.guards[i];
      if (guard.kind === 'police') {
        const isRed = state.tick % 6 < 3;
        g.fillStyle(isRed ? RED : BLUE).fillRect(x + 4, y - 2, 4, 3);
        g.fillStyle(isRed ? BLUE : RED).fillRect(x + 8, y - 2, 4, 3);
      }
      if (guard.mode === 'chase' || guard.aim > 0) drawAlert(g, x + 8, y - 11, YELLOW);
    });
    if (state.status === 'caught') drawAlert(g, this.thief.x + 8, this.thief.y - 9, RED);
  }

  drawRoom(map) {
    map.forEach((row, y) => {
      [...row].forEach((char, x) => {
        const isWall = isWallTile(char);
        const isFront = isWall && map[y + 1] && !isWallTile(map[y + 1][x]);
        this.addTile({ x, y }, isWall ? (isFront ? WALL_FRONT : WALL_TOP) : FLOOR);
        if (DECOR[char]) this.addTile({ x, y }, DECOR[char]);
      });
    });
  }

  // tickPart is how far we are into the next tick, from 0 to 1.
  drawMover(sprite, mover, looks, tickPart) {
    const { x, y, fromX, fromY, dir, busy, moveTicks } = mover;
    const moving = x !== fromX || y !== fromY;
    const done = moving ? (moveTicks - busy - 1 + tickPart) / moveTicks : 1;
    sprite.setPosition(
      Math.round((fromX + (x - fromX) * done) * TILE),
      Math.round((fromY + (y - fromY) * done) * TILE),
    );
    if (moving && this.session.running) sprite.play(`${sprite.texture.key}-${dir}`, true);
    else sprite.stop().setFrame(looks[dir].idle);
  }

  // Marks a switch and its doors with the same shape. top is the shape's middle within the tile.
  addSymbol({ x, y, char }, top) {
    const [cx, cy] = [x * TILE + TILE / 2, y * TILE + top];
    const symbol = char.toLowerCase();
    if (!'xyz'.includes(symbol)) return;
    this.add.rectangle(cx, cy, 8, 6, DARK);
    if (symbol === 'x') this.add.circle(cx, cy, 2, YELLOW);
    if (symbol === 'y') this.add.triangle(cx, cy, 0, 4, 6, 4, 3, 0, PINK);
    if (symbol === 'z') this.add.rectangle(cx, cy, 4, 4, GREEN);
  }

  // No sheet has a diamond that fits, so this one is drawn in code: a dark outline and four facets.
  addDiamond({ x, y }) {
    const g = this.add.graphics({ x: x * TILE, y: y * TILE });
    const shape = (colour, points) => g.fillStyle(colour).fillPoints(points.map(([px, py]) => ({ x: px, y: py })), true);
    shape(DARK, [[4, 1], [12, 1], [16, 6], [8, 15], [0, 6]]);
    shape(0x7fe3ff, [[5, 2], [11, 2], [14, 6], [2, 6]]);
    shape(0x3fb4ea, [[2, 6], [6, 6], [8, 13]]);
    shape(0xd8f8ff, [[6, 6], [10, 6], [8, 13]]);
    shape(0x2a86c8, [[10, 6], [14, 6], [8, 13]]);
    return g;
  }

  addTile({ x, y }, [sheet, frame]) {
    return this.add.sprite(x * TILE, y * TILE, sheet, frame).setOrigin(0);
  }
}

function isWallTile(char) {
  return '#pqEXYZTP'.includes(char);
}

function drawAlert(graphics, cx, top, colour) {
  graphics.fillStyle(DARK).fillRect(cx - 2, top - 1, 4, 10);
  graphics.fillStyle(colour).fillRect(cx - 1, top, 2, 5).fillRect(cx - 1, top + 6, 2, 2);
}
