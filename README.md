# Offshore

A realistic surfing game in plain JavaScript, WebGL 2 and Web Audio. No engine, no library, no build step, no asset files.
The waves, coast, surfer, dolphins, music and every sound are made in code. A sibling of [Coldsmoke](https://github.com/n8watkins/coldsmoke).

*Offshore* is the wind surfers wait for: it blows from the land and holds the wave open.

![In the barrel at Skeleton Bay](docs/barrel.jpg)

## The breaks

Waikiki, Uluwatu, Pipeline, Teahupo'o and Skeleton Bay. All are lefts. Each has three goals, for bronze, silver and gold.

## Controls

| | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Carve; in the air, spin | A D or left, right | Drag | Left stick |
| Stall, to drop back into the barrel; also tightens a turn | S or down | Stall | Stick back |
| Trim for speed | W or up | | Stick forward |
| Launch off the lip: hold while climbing | Space | Jump | A |
| Grab | Z X C or J K L | Grab | X Y B |
| Pause, start again, sound | Esc, R, M | Pause | Start |

## Run it

`node tools/serve.mjs`, then open http://localhost:8080. Opening `index.html` directly works too.

`node tests/play.cjs` needs Playwright. A bot rides every break, and it saves pictures at desktop, sideways and upright phone sizes in `shots/`.

## How the wave works

- `s` is metres ahead of the breaking point, and the wave stays still while the world moves past.
- The face at each `s` is one arc (`Ef`, `Hf`, `shape`). On the shoulder it is gentle; nearer the curl it stands up, throws and closes into a tube.
  The same functions are in the shader and in the ride, so what you see is what you surf. Change one, change both.
- `LEVELS` sets height, tube length, how far the lip throws, speed, light and coast. Add an entry to add a break.
- `step` is the ride, `breathe` the spit, `swim` the dolphins, `drive` the bot.
- The loop draws fewer pixels when frames run slow.
- Best scores and goals are kept in the browser's local storage. The one outside resource is a pair of Google Fonts, with fallbacks.
