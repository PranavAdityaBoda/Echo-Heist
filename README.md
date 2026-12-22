# Echo Heist

A 2D pixel-art stealth puzzle for the browser. You rob a museum in 20-second loops. Each time the loop restarts, your earlier selves repeat exactly what you did, so you solve each room by working with your own past.

Status: all 15 levels are built and playable with keyboard or touch. The game is not deployed yet. [SPEC.md](SPEC.md) has the full requirements, milestones and asset list.

## How it plays

1. You have 20 seconds to grab the painting and reach the exit.
2. When time runs out, or when you end the loop early, the room resets and your last run comes back as an echo.
3. Echoes hold switches, block lasers and distract guards while you do something else.
4. You win when the current you reaches the exit with the painting.

An example with one switch and one door:

```
 ##############
 #  S    |  $ #    S = start      $ = painting
 #       |    #    | = door       _ = switch (door is open while someone stands on it)
 #    _  |  E #    E = exit
 ##############
```

In loop 1 you walk to the switch and stay there. In loop 2 your echo holds the switch, and you go through the door, take the painting and leave.

## Rules

- Movement is on a grid, one tile at a time, in four directions. Waiting is allowed.
- An echo repeats your recorded inputs, not your recorded positions. If a door that was open is now closed, the echo bumps into it and carries on with its next input.
- Thieves can share a tile, so you never get stuck behind an echo.
- If a guard, camera or laser catches the current you, the loop restarts and that run is not saved.
- An echo survives a laser and blocks the beam behind it. Guards, police and cameras do catch echoes.
- An alarm sends an officer after whoever steps on it. The police door stays open until the officer is back.
- A bullet stops at the first thief it hits. It catches you, or takes an echo out.
- If an echo is caught, it is out for the rest of that loop and any switch it was holding is released.
- Each level limits how many echoes you can have. Undo removes the newest one, and Reset clears them all.
- Stars: three for finishing within the level's target number of loops, two for one loop over, one for any finish.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move | Arrow keys or WASD | On-screen D-pad |
| End the loop and keep the echo | Space | Loop button |
| Undo the last echo | Z | Undo button |
| Reset the level | R | Reset button |
| Pause and pick a level | Esc | Levels button |

Standing still needs no input.

## Levels

The first version has 15 levels. Each new object gets a simple level before it is combined with others.

| # | Name | New idea |
|---|---|---|
| 1 | After Hours | Movement, painting and exit, no echoes needed |
| 2 | Hold the Door | One switch, one door, one echo |
| 3 | Two Hands | Two switches that must be held together |
| 4 | Relay | An echo opens the way for another echo |
| 5 | Night Shift | A guard on a fixed patrol |
| 6 | Decoy | A guard who chases the first thief it sees |
| 7 | Red Light | Lasers that a switch turns off |
| 8 | Blind Spot | A rotating camera |
| 9 | Split Second | Doors on a timer, so echoes must arrive on time |
| 10 | Call the Police | An alarm that sends an officer out and leaves the police door open |
| 11 | The Vault | Everything so far, together |
| 12 | Crossfire | Wall guns that fire to a rhythm |
| 13 | Human Shield | An armed guard, and echoes that take bullets for you |
| 14 | Kill Zone | Guns, a camera and an armed patrol |
| 15 | The Diamond | The final job, for a diamond instead of a painting |

## Technical design

| Decision | Reason |
|---|---|
| Phaser 4.3.0 with plain JavaScript modules and no build step | Phaser handles sprites, animation and scaling, and a static folder deploys to Vercel as it is |
| Fixed simulation at 10 ticks per second, 200 ticks per loop, with one tile of movement every 2 ticks | Echoes must replay identically on every device, whatever its frame rate |
| Game rules kept separate from drawing and input | The rules can be tested in Node without a browser |
| An echo is stored as a list of 200 inputs | Small, easy to save, and enough to replay a full solution |
| No randomness in the rules | The same inputs always give the same result |
| Levels stored as text maps | Easy to read and edit by hand |
| CC0 sprite sheets in `assets/`, with lasers and cameras drawn in code and sounds made with Web Audio | The sheets are free to use and small, and `assets/README.md` lists which tile is which |
| Progress saved in `localStorage` | No accounts or backend |

### Planned structure

```
vendor/           Phaser, committed as one file
serve.py          local server without caching
index.html        page, canvas and touch buttons
style.css         layout and retro styling
assets/           sprite sheets, tile list and licences
src/sim.js        game rules, no browser code
src/levels.js     the 15 level maps
src/scene.js      Phaser scene: loading, sprites, animation
src/audio.js      sound effects
src/progress.js   saved stars and mute setting
src/main.js       game loop, input, HUD and menus
test/sim.test.js  rule tests and a recorded solution for each level
```

## Running it

JavaScript modules need a local server, so opening `index.html` directly won't work.

```bash
cd ~/Project/games/echo_heist
python3 serve.py
```

Then open http://localhost:8001. To play on a phone, use the laptop's Wi-Fi address instead of `localhost`.

`serve.py` tells browsers not to cache, so a refresh always shows the latest version.

## Testing

Tests use Node's built-in test runner, so there is nothing to install:

```bash
node --test
```

They cover:

- The same inputs give the same result every time.
- Switches, doors, guards, lasers and cameras follow the rules above.
- Every level has a recorded solution that wins within its target number of loops.

Whether a level is fun or too hard has to be judged by playing it.

## Deploying

The game is a static site. In Vercel, import the repo, set the root directory to this folder, choose "Other" as the framework preset and leave the build command empty.

## Build order

Each milestone is playable. Details are in [SPEC.md](SPEC.md#milestones).

1. First heist: level 1 with movement, painting and exit.
2. Echoes: levels 2 to 4 with switches and doors. Playtest here before going further, because this shows whether the echo idea is fun.
3. Guards: levels 5 and 6.
4. Security systems: levels 7 to 10 with lasers, cameras, timed doors and police.
5. The Vault: level 11, stars, saved progress, touch controls, sound and deployment.
6. The Diamond: levels 12 to 15 with guns, bullets and armed guards.

## Left out of the first version

Level editor, daily puzzle, online leaderboard and shareable replays.
