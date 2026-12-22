# Assets

All sprites are 16x16 and CC0, so credit is optional. Coordinates below are `column,row`, counted from 0.

## Sheets

| File | Spacing | Source |
|---|---|---|
| `thief.png` | none | [16x16 Sprite Ninji](https://opengameart.org/content/16x16-sprite-ninji) by Yura Zyuzyukin (One To Zero), who asks for credit but doesn't require it |
| `urban.png` | none | [RPG Urban Pack](https://opengameart.org/content/rpg-urban-pack) by Kenney |
| `guard.png` | none | The hard-hat worker from `urban.png`, recoloured navy |
| `roguelike.png` | 1px | [Roguelike/RPG pack](https://opengameart.org/content/roguelikerpg-pack-1700-tiles) by Kenney |
| `wall.png` | none | One wall tile cut from `roguelike.png` (`21,12`), repeated around the room on phones |
| `indoor.png` | 1px | [Roguelike Indoor pack](https://opengameart.org/content/roguelike-indoor-pack) by Kenney |

A tile starts at `x = column * (16 + spacing)`, `y = row * (16 + spacing)`. Kenney's licence files are in `licenses/`.

## Characters

`thief.png` has one direction per row:

| Direction | Idle | Walk |
|---|---|---|
| Left | `0,0` | row 0, columns 0-2 |
| Right | `0,5` | row 5, columns 0-2 |
| Up | row 1, columns 0-1 | row 3, columns 0-1 |
| Down | row 2, columns 0-1 | row 4, columns 0-1 |

`guard.png` has one direction per column: left, down, up, right. Row 0 is standing and rows 1-2 are the walk.

Draw echoes with the thief sprite at 50% opacity.

## Tiles

| Object | Sheet | Tile |
|---|---|---|
| Floor | `urban.png` | `9,4` |
| Wall, top | `roguelike.png` | `21,12` |
| Wall, front | `roguelike.png` | `21,15` |
| Switch, up / pressed | `roguelike.png` | `49,16` / `50,16` |
| Switch door, closed / open | `urban.png` | `15,12` / `15,13` |
| Timed door, closed / open | `roguelike.png` | `36,4` / `37,4` |
| Exit, closed / open | `urban.png` | `13,10` / `13,11` |
| Target painting | `indoor.png` | `19,13` |
| Other paintings | `indoor.png` | `19,12`, `19,14` |
| Plant | `indoor.png` | `16,0` |

There is no sprite for the laser or the camera. Draw both in `src/scene.js`.
