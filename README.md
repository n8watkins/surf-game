# Offshore

A 3D surfing game that runs in the browser. Ride a breaking wave, carve, snap off the lip, launch airs and get barreled while staying ahead of the foam.

There are five breaks, each with three goals: Waikiki, Uluwatu, Pipeline, Teahupo'o and Skeleton Bay.

## Play

Open `index.html` in a browser that supports WebGL 2. There is nothing to install or build.

## Controls

| Action | Keyboard | Gamepad | Touch |
| --- | --- | --- | --- |
| Carve, and spin in the air | A / D or Left / Right | Left stick | Drag left or right |
| Stall, to let the barrel catch you | S or Down | Stick down | Stall |
| Trim, for less drag | W or Up | Stick up | |
| Launch off the lip | Hold Space while climbing | Hold A | Hold Jump |
| Grab in the air | Z, X or C | X, Y or B | Grab |
| Pause | Esc or P | Start | Pause |
| Start again | R | | |
| Sound on or off | M | | |

## How it is made

Everything is in `index.html`: the WebGL 2 shaders and meshes, the wave and surfer physics, and the music and sound effects, which are synthesised with Web Audio. The only outside resource is a pair of Google Fonts, with fallbacks if they can't load. Best scores and goals are saved in the browser's local storage.
