# Offshore

A realistic surfing game for the browser, on a phone or a computer. Plain JavaScript, WebGL 2 and Web Audio: no engine, no library, no build step.
The waves, coasts, surfer, dolphins, music and every sound are made in code. A sibling of [Coldsmoke](https://github.com/n8watkins/coldsmoke).

*Offshore* is the wind surfers wait for: it blows from the land and holds the wave open.

![In the barrel at Uluwatu](docs/barrel.jpg)

## Playing

**Learn to surf** is a first wave that teaches one move at a time. Time all but stops until you have begun each move, and you cannot fall.

Then five breaks, all lefts, each with its own coast, light, water and three goals for bronze, silver and gold:
Waikiki, Uluwatu, Pipeline, Teahupo'o and Skeleton Bay.

You push the way you want to go. The wave is on your left.

| | Touch | Keyboard | Gamepad |
| --- | --- | --- | --- |
| Climb, drop | Left thumb: left, right | A D or arrows | Left stick |
| Race ahead | Up | W | |
| Stall, to let the barrel catch you | Down | S | |
| Cut back | Down and to a side | S with A or D | |
| Jump off the lip: hold while climbing | Jump | Space | A |
| Spin in the air | Left, right | A D | Left stick |
| Grab in the air | The same button | Space, or Z X C, J K L | A, or X Y B |
| Pause, start again, mute | Pause | P or Esc, R, M | Menu |

Something new in a row of tricks raises what all of them are worth; the same thing again counts for less.
Settings has Low, Medium and High graphics (Auto picks for the device), sound, music, and Easy riding, which keeps you ahead of the foam.

## Running it

```
node tools/serve.mjs
```

and open http://localhost:8080. Any static server does; opening the file directly does not, because browsers load modules only from a server.
`?q=low`, `?q=medium` or `?q=high` fixes the graphics level.

## Testing

```
node --test tests/ride.test.mjs    the ride itself, without graphics
node tests/play.cjs                the real page, played with keys and by a bot, at four screen sizes (needs Playwright)
```

`dev/ride.html`, `dev/sea.html` and `dev/surfer.html` show one part each. `window.go({...})` in them sets up a moment and draws it.

## How it works

The wave stands still and the world moves past it: `x` runs along the crest, 0 where it breaks. A cut across it at any `x` is one arc, from flat water
through a vertical wall to a ceiling, and past that a falling lip. How far the arc goes is what makes a shoulder, a wall or a barrel.
`wave.js` has these functions twice, for the shader and for the ride, so what you see is what you surf. **Change one, change both.**

| | |
| --- | --- |
| `breaks.js` | The five breaks as data: size, how hollow, speed, light, water, goals. Add an entry to add a break |
| `wave.js` `ride.js` | Shape of the wave. The ride on it: turning, speed, tricks, points, foam, spit, and a bot |
| `lesson.js` | The first wave, step by step |
| `water.js` `wake.js` `spray.js` | The sea and the light in it, tracks and foam that move with the water, everything thrown into the air |
| `sky.js` `land.js` `life.js` | Scattered sunlight and clouds, baked once per break. The coasts. Dolphins and birds |
| `sdf.js` `body.js` `board.js` `surfer.js` | The surfer, sculpted as distance fields and meshed at start-up, and how skin, cloth and board take the light |
| `pose.js` `rig.js` `cinema.js` | Balance and stances, board and leash, the cameras |
| `view.js` `post.js` `gl.js` | The passes of a frame, the lens and the film |
| `governor.js` | Trades resolution for speed so that the ride stays smooth |
| `audio.js` | Sea, barrel, board, splashes, and a surf tune on plucked strings |
| `input.js` `ui.js` `game.js` `main.js` | Thumbs, keys and pads; words and buttons; the game around it all |

Scores and settings stay in the browser's local storage. The one outside resource is a pair of Google Fonts, with fallbacks. The pictures in `img/` are
taken from the game.
