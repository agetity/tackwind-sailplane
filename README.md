# Tackwind Sailplane

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/agetity/tackwind-sailplane/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/agetity/tackwind-sailplane/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

Entry for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261220-1200).

Your engine only thrusts into the headwind, so tack like a sailboat. Point the nose
within 60 degrees of where the wind comes from and the engine pulls hard; a crosswind
gives partial thrust; a tailwind kills the engine entirely and you glide while speed
bleeds away. The wind veers on every leg, so reaching a downwind gate means zigzagging
into the wind to recharge thrust, then gliding back — exactly how a sailboat works
upwind, in reverse.

- 10 named routes, 6 gates each (60 gates), destination runway landing
- 6 named planes with different top speed, stall speed, turn rate and glide
- 18 earnable feats and a persistent wind log of every finished flight
- 3 modes: Route Run, Free Flight, and Gale Run (strong wind veering every 20 seconds)
- Chase view over patchwork fields, a river, towns and snow-capped mountains
- HUD with altitude, speed, heading, throttle, true thrust, wind compass and a
  HEADWIND THRUST / CROSSWIND / TAILWIND GLIDE chip

Controls: arrow keys or WASD to steer and pitch, Shift/Space for throttle, mouse drag
to steer, M to mute. Static files under `game/`, no build step and no network requests:
serve the folder with any static HTTP server and open `game/index.html`.

Source layout: `game/src/wind-engine.js` is the pure simulation (the headwind thrust
rule and a tacking autopilot), `routes-planes.js` holds the counted inventory,
`feats-log.js` the feats and wind log, `render-terrain.js` the chase view and HUD,
`screens.js` the title and result screens, and `main.js` the game shell.
