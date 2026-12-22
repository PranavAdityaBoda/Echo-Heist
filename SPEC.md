# Spec: Echo Heist

Status: approved. All six milestones are built except the Vercel deployment and the check on a real phone.

## Objective

Echo Heist is a 2D pixel-art stealth puzzle for the browser. The player robs a museum in 20-second loops, and each finished loop comes back as an echo that repeats the player's inputs. It is for people who like short puzzle games on a laptop or phone.

The first version is done when all 15 levels can be won on desktop and mobile, progress is saved, and the game is live on Vercel.

## Decisions

| Decision | Choice |
|---|---|
| Engine | Phaser 4.3.0 (MIT), committed as `vendor/phaser.esm.min.js`, 1.56 MB or about 410 KB gzipped |
| Language and build | Plain JavaScript modules, no build step |
| Movement | Rules work tile by tile; sprites glide between tiles with walk frames |
| Levels | 15 |
| Devices | Desktop with keyboard, mobile with touch buttons, always in landscape |
| Game rules | `src/sim.js`, with no Phaser or browser code, so Node can test it |
| HUD, menus and touch buttons | HTML and CSS around the canvas |
| Physics | None. Phaser's physics is not used because its results depend on frame timing |

## Requirements

### Loop and echoes

- R1. The simulation runs at 10 ticks per second. A loop is 200 ticks (20 seconds).
- R2. The same level and inputs always give the same result, at any frame rate.
- R3. A move takes 2 ticks. A blocked move also takes 2 ticks, so echoes stay in time.
- R4. When a loop ends by timeout or Space, its inputs are saved as an echo and the room resets. If Space ended it early, the echo stands still for the remaining ticks.
- R5. Echoes replay inputs, not positions. They can bump into doors that were open before.
- R6. Each level has an echo limit. Once it is reached, ending a loop restarts it without saving, and the HUD shows "No echoes left".
- R7. Undo removes the newest echo and restarts the loop. Reset removes all echoes.
- R8. The simulation pauses while the browser tab is hidden.

### Goal and score

- R9. Only the current player can pick up the painting. Echoes walk past it.
- R10. The exit opens when the painting is picked up. Reaching it wins the level.
- R11. Loops used is the number of echoes on the level plus one. Caught runs don't count.
- R12. Three stars for meeting the target, two for one loop over, one for any other win.

### Objects

- R13. Thieves can share a tile. Walls and closed doors block movement.
- R14. A switch is on while any thief stands on it. A linked door is open while all its switches are on.
- R15. A timed door is open between set ticks, which the level defines.
- R16. No door closes on a tile while someone is standing in it.
- R17. A patrol guard walks a fixed route at 4 ticks per tile. It catches a thief by sharing a tile or swapping tiles with them.
- R18. A chaser guard also sees 5 tiles straight ahead, up to a wall or closed door. It chases the first thief it sees at 3 ticks per tile. If it loses sight, it goes to the last place it saw them, then returns to its route.
- R19. A laser is a straight beam that a switch can turn off. It catches the current player. An echo survives it and blocks the beam behind them.
- R20. A camera turns 90 degrees clockwise every 10 ticks and sees 5 tiles straight ahead, up to a wall or closed door.
- R21. If the current player is caught, the loop restarts and the run is not saved. If an echo is caught, it is out until the next loop and releases its switch.
- R22. Ties are settled in a fixed order. If several thieves come into view on the same tick, the nearest is chased, then the current player, then the oldest echo.
- R28. Stepping onto an alarm tile sends an officer out of the police door after whoever stepped on it. The officer knows where they are without seeing them and runs at 3 ticks per tile.
- R29. The police door is open while the officer is out. After a catch the officer walks back, chasing any thief seen on the way, and the door shuts. An alarm does nothing while the officer is out.
- R30. A wall gun fires on a fixed schedule set by the level and glows for 3 ticks before each shot. A gun can have a switch that silences it while held.
- R31. A bullet flies at 2 ticks per tile, the same speed as a thief, until it hits a wall, a closed door or a thief. It catches the current player. An echo it hits is out and stops the bullet, and takes it first if both share a tile.
- R32. An armed guard sees 5 tiles ahead. While a thief is in view it stands still, shoots after 3 ticks and then every 8 ticks.
- R33. The last level's target is a diamond. It follows the same rules as a painting.

Each tick runs in this order: thieves move, switches and alarms update, doors and lasers update, guards move, cameras turn, bullets fly, catches are checked, then painting and exit.

### Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move | Arrow keys or WASD | D-pad |
| End the loop and keep the echo | Space | Loop button |
| Undo the last echo | Z | Undo button |
| Reset the level | R | Reset button |
| Pause and pick a level | Esc | Levels button |

### Display

- R23. Rooms are at most 16 by 10 tiles (256 by 160 pixels). They scale to fit the screen with sharp pixels.
- R24. The HUD shows time left, echoes used and allowed, the level name, and whether the player has the painting.
- R25. The current player is fully opaque and echoes are at 50% opacity.
- R26. Switches, doors and lasers show their state by shape as well as colour. Links between a switch and its doors are marked with a matching symbol.
- R34. On phones and tablets the game is always landscape: D-pad on the right, Loop on the left, Undo and Reset top left, Levels and a sound icon top right. If the device is held upright, the game is drawn sideways. The room is as large as the screen allows, walls fill the rest, and no control covers a tile you can walk on.
- R27. The game holds 60 frames per second on a mid-range phone.

## Milestones

Each milestone ends with a game you can open and play from start to finish. Work on the next one starts after you have played the current one.

### Milestone 1: First heist

You walk through the museum, take the painting and leave before time runs out.

- Contents: Phaser setup, level 1, gliding movement, 20-second timer, painting, exit, win message with replay
- Requirements: R1 to R3, R9, R10, walls from R13, R23, and the timer, level name and painting parts of R24. A timeout just restarts the room.
- Art: thief, floor, walls, paintings, exit, plant
- Done when:
  - Level 1 can be won and replayed with the keyboard.
  - Tests cover movement, walls, painting, exit and timeout.
  - The same inputs give the same result at simulated 30, 60 and 144 frames per second.

### Milestone 2: Echoes

You work with your earlier selves to get through doors. This shows whether the main idea is fun, so playtest it before continuing.

- Contents: levels 2 to 4, echoes, switches, doors, undo, reset, moving on to the next level
- Requirements: R4 to R8, R11, R14, R16, R25, R26 and the rest of R13 and R24
- Art: echoes, switch up and pressed, switch door open and closed
- Done when:
  - Levels 1 to 4 can be played in a row.
  - Level 2 cannot be won without an echo.
  - Tests cover replay, blocked echoes, the echo limit, undo and reset.

### Milestone 3: Guards

You avoid guards and use echoes as bait.

- Contents: levels 5 and 6, patrol guards, chaser guards, getting caught
- Requirements: R17, R18, R21, R22
- Art: guard with four-direction walk, an alert mark drawn in code
- Done when:
  - Levels 1 to 6 can be played in a row.
  - A caught echo releases its switch.
  - Tests cover patrols, sight, chasing, swapping tiles and catches.

### Milestone 4: Security systems

You get past lasers, cameras, timed doors and the police.

- Contents: levels 7 to 10, lasers, cameras, timed doors, alarms and police
- Requirements: R15, R19, R20, R28, R29
- Art: timed door and police door open and closed, plus the laser, camera, alarm and police light drawn in code
- Done when:
  - Levels 1 to 10 can be played in a row.
  - An echo standing in a beam makes the tiles behind it safe.
  - Tests cover beams, camera turns, door times and police.

### Milestone 5: The Vault

The complete game, live on the web.

- Contents: level 11, level select, stars, saved progress, touch controls, sound, Vercel deployment
- Requirements: R12, R27, touch controls
- Sound: step, switch, door, painting, alarm, caught, new echo and win, made with Web Audio, plus a mute button
- Done when:
  - All 11 levels can be won with a keyboard and on a real phone.
  - Stars and unlocked levels survive a page reload. The game still runs if `localStorage` is unavailable.
  - The public Vercel link works.

### Milestone 6: The Diamond

You get past guns and use echoes as shields.

- Contents: levels 12 to 15, wall guns, bullets, armed guards, the diamond
- Requirements: R30 to R33
- Art: guns, bullets and the diamond drawn in code
- Sound: gunshot
- Done when:
  - Levels 1 to 15 can be played in a row.
  - Tests cover gun schedules, bullets, armed guards and echoes that stop bullets.

## Levels

Targets and limits are starting values, to be tuned by playtesting.

| # | Name | New idea | Milestone | Target loops | Echo limit |
|---|---|---|---|---|---|
| 1 | After Hours | Movement, painting, exit | 1 | 1 | 0 |
| 2 | Hold the Door | One switch, one door | 2 | 2 | 2 |
| 3 | Two Hands | Two switches held together | 2 | 3 | 3 |
| 4 | Relay | An echo opens the way for another echo | 2 | 3 | 3 |
| 5 | Night Shift | Two patrol guards | 3 | 2 | 2 |
| 6 | Decoy | Chaser guard | 3 | 3 | 3 |
| 7 | Red Light | Lasers | 4 | 3 | 3 |
| 8 | Blind Spot | Rotating cameras | 4 | 2 | 3 |
| 9 | Split Second | Timed doors | 4 | 3 | 4 |
| 10 | Call the Police | Alarm, officer and police door | 4 | 3 | 4 |
| 11 | The Vault | Everything so far, together | 5 | 4 | 5 |
| 12 | Crossfire | Wall guns | 6 | 2 | 3 |
| 13 | Human Shield | Armed guard, echoes as shields | 6 | 2 | 5 |
| 14 | Kill Zone | Guns, camera and armed patrol | 6 | 3 | 5 |
| 15 | The Diamond | The final job | 6 | 4 | 6 |

## Pixel art assets

All sheets are already in `assets/`, use 16x16 tiles and are CC0. `assets/README.md` has the sources and tile coordinates. Frame numbers below are the ones Phaser uses after loading the sheet.

| Sheet | Load settings | Columns |
|---|---|---|
| `thief.png` | `frameWidth: 16, frameHeight: 16` | 3 |
| `guard.png` | `frameWidth: 16, frameHeight: 16` | 4 |
| `urban.png` | `frameWidth: 16, frameHeight: 16` | 27 |
| `roguelike.png` | `frameWidth: 16, frameHeight: 16, spacing: 1` | 57 |
| `indoor.png` | `frameWidth: 16, frameHeight: 16, spacing: 1` | 26 |

### Characters

| Character | Direction | Idle frame | Walk frames |
|---|---|---|---|
| Thief and echo | Left | 0 | 0, 1, 2 |
| Thief and echo | Right | 15 | 15, 16, 17 |
| Thief and echo | Up | 3 | 9, 10 |
| Thief and echo | Down | 6 | 12, 13 |
| Guard | Left | 0 | 4, 8 |
| Guard | Down | 1 | 5, 9 |
| Guard | Up | 2 | 6, 10 |
| Guard | Right | 3 | 7, 11 |

### Tiles and objects

| Object | Sheet | Frame | First used |
|---|---|---|---|
| Floor | `urban.png` | 117 | Milestone 1 |
| Wall, top | `roguelike.png` | 705 | Milestone 1 |
| Wall, front | `roguelike.png` | 876 | Milestone 1 |
| Target painting | `indoor.png` | 357 | Milestone 1 |
| Other paintings | `indoor.png` | 331, 383 | Milestone 1 |
| Plant | `indoor.png` | 16 | Milestone 1 |
| Exit, closed / open | `urban.png` | 283 / 310 | Milestone 1 |
| Switch, up / pressed | `roguelike.png` | 961 / 962 | Milestone 2 |
| Switch door, closed / open | `urban.png` | 339 / 366 | Milestone 2 |
| Timed door, closed / open | `roguelike.png` | 264 / 265 | Milestone 4 |
| Police door, closed / open | `urban.png` | 282 / 309 | Milestone 4 |

### Drawn in code

| Object | Look | First used |
|---|---|---|
| Alert mark | Yellow `!` above a guard that has seen someone | Milestone 3 |
| Laser | 2-pixel red beam from a small emitter on the wall | Milestone 4 |
| Camera | Grey 16x16 body with a red lens that points where it looks | Milestone 4 |
| Alarm tile | Dark red tile with a white `!`, brighter when pressed | Milestone 4 |
| Police light | Red and blue light above the officer, who uses the guard sprite | Milestone 4 |
| Wall gun | Dark block with a barrel that glows yellow before a shot | Milestone 6 |
| Bullet | Small yellow dash with a dark outline | Milestone 6 |
| Diamond | Blue gem with four facets | Milestone 6 |
| Sight area | Faint yellow tiles in front of chaser guards and cameras | Milestones 3 and 4 |

## Project structure

```
serve.py                    local server without caching
index.html                  page, HUD, menus and touch buttons
style.css                   layout and retro styling
package.json                marks the code as ES modules; no dependencies
vendor/phaser.esm.min.js    Phaser 4.3.0, with its licence next to it
assets/                     sprite sheets, tile list and licences
src/sim.js                  game rules, no browser code
src/levels.js               the 15 level maps
src/scene.js                Phaser scene: loading, sprites, animation
src/audio.js                sound effects
src/progress.js             saved stars and mute setting
src/main.js                 Phaser setup, input, HUD, menus
test/sim.test.js            rule tests and a recorded solution per level
```

Files are created in the milestone that first needs them.

## Commands

```bash
python3 serve.py              # run, then open http://localhost:8001
node --test                   # test
```

## Code style

Small functions, plain objects, named exports, two-space indent, single quotes. The scene reads the simulation state and never changes it.

```js
export function isSwitchOn(state, sw) {
  return activeThieves(state).some((t) => t.x === sw.x && t.y === sw.y);
}
```

## Testing

- Rules are tested in Node with the built-in test runner. Write the test before the rule.
- Every level has a recorded solution that wins within its target loops.
- At the end of each milestone, play every level so far in a browser and check that the console has no errors.
- Whether a level is fun or too hard is decided by playing it.

## Boundaries

- Always: run `node --test` before a commit, keep `src/sim.js` free of Phaser, and update this spec when a decision changes.
- Ask first: adding a dependency or build step, changing a rule above, adding art from a new source.
- Never: use randomness or the clock in the rules, edit `vendor/`, add art without a clear licence, or remove a failing test to make the suite pass.

## Not in the first version

Level editor, daily puzzle, online leaderboard, shareable replays, music.

## Rules added to the original design

The original design left these open. The answers below were approved with this spec:

1. Echoes survive lasers and block them (R19). The design said both that echoes block lasers and that a caught echo is out.
2. Only the current player can take the painting (R9).
3. Patrol guards catch by touch and have no sight. Only chasers see ahead (R17, R18).
4. Timed doors follow a fixed schedule and have no switch (R15).
5. Guard speeds, sight distance and camera timing are first guesses for playtesting.
