# Echo Heist

A 2D pixel-art stealth puzzle for the browser. Rob a museum in 20-second loops, where your past runs return as echoes that help you.

**Play it: https://echo-heist-chi.vercel.app**

15 levels, playable with a keyboard or on a phone. Built with [Phaser](https://phaser.io).

## How to play

1. Grab the painting and reach the exit within 20 seconds.
2. When the loop ends, the room resets and your last run comes back as an echo that repeats your moves.
3. Use echoes to hold switches, block lasers, distract guards and take bullets.
4. Finish in as few loops as you can to earn three stars.

If you get caught, the loop restarts and that run is not saved.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move | Arrow keys or WASD | D-pad |
| End the loop and keep the echo | Space | Loop |
| Undo the last echo | Z | Undo |
| Reset the level | R | Reset |
| Pause and pick a level | Esc | Levels |

## Run locally

Needs Python 3. There is nothing to install or build.

```bash
git clone https://github.com/PranavAdityaBoda/Echo-Heist.git
cd Echo-Heist
python3 serve.py
```

Open http://localhost:8001.

## Tests

Needs Node.js 20 or later.

```bash
node --test
```

## Project structure

```
index.html        page and touch buttons
style.css         layout
src/main.js       game loop, input and menus
src/scene.js      Phaser scene
src/sim.js        game rules
src/levels.js     level maps
src/audio.js      sound effects
src/progress.js   saved stars and mute setting
assets/           sprites and their licences
vendor/           Phaser
test/             rule tests and level solutions
serve.py          local server
```

## Credits

Sprites by [Kenney](https://kenney.nl) and Yura Zyuzyukin (One To Zero), all CC0. Links are in [assets/README.md](assets/README.md). Phaser is under the [MIT licence](vendor/phaser-LICENSE.md).
