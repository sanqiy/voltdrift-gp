# voltdrift-gp

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/sanqiy/voltdrift-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/sanqiy/voltdrift-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**VOLTDRIFT GP — drift to charge, discharge to pass.** A complete kart racer
in plain static files: 12 tracks in 4 cups, 8 racers on the grid, 6 items,
3 laps per race, 12 paint jobs, and championship points across each cup.

The one mechanic: hold a drift through a corner and your Volt meter charges.
Release and it discharges as a boost — SPARK, ARC BOOST, or a full-meter
OVERDRIVE that also arcs lightning into the rival ahead. Item boxes hand out
cells, oil slicks, homing seekers, insulator shields, overvolt stars and
capacitor mines, weighted so the back of the field draws the big guns.

## Play

Open `game/index.html` in desktop Chrome (works offline, no build step), or:

```sh
node serve.ts        # http://localhost:8080
```

- **WASD / arrow keys** drive, **SPACE** (hold) drifts, release to discharge
- **E** or click the item slot to use an item
- **Mouse**: click menus; hold and lean left/right to drift-steer
- **R** reset to track · **P** pause · **M** mute

Pick a cup and a paint job, race its three tracks, and top the championship
table. Every rival drifts, charges and fires items back at you.

## Layout

- `game/` — the game (`index.html` + `src/data.js`, `src/engine.js`,
  `src/render.js`, `src/main.js`), no dependencies, no network
- `screenshots/` — four renders of the game itself
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
