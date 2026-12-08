[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/bagasrivansyah/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/bagasrivansyah/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Kampung Kickoff — 5v5 Arcade Soccer

A complete top-down arcade soccer match under the floodlights: **Garuda Muda
(crimson) vs Komodo FC (navy)**, 5-a-side, a real 2:00 match with a clock,
a scoreboard, and a full-time result with stats. No libraries, no network,
no audio files — plain canvas + WebAudio synth.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). You control Garuda Muda's highlighted player.

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| Z or click | Pass to the best teammate (click to aim the pass) |
| Hold X / Space, release | Shoot — hold longer to charge power and lift |
| Shift | Sprint (drains stamina; tired players run slower and shoot worse) |
| C | Slide tackle |
| Q / Tab | Switch controlled player |
| P | Pause · R restart · M mute |

## What is in the match

- **Ball physics with a height axis**: lofted shots rise off the turf (the
  ground shadow stays behind), passes leave a fading trail, the ball
  bounces off the goal posts.
- **Passing**: first touch, through-balls into space, a pass-target marker,
  and completed-pass tracking.
- **Shooting**: hold-to-charge power, a charge arc and aim line, spread
  that grows as stamina drops.
- **Stamina**: every player has a stamina bar (shown as an arc under the
  controlled player); sprinting drains it, resting restores it.
- **AI**: teammates make support runs into the box, opponents press the
  ball carrier in pairs, and the goalkeeper reads shots, dives and parries.
- **Match flow**: kickoff, goals with a GOAL! banner, confetti and a
  crowd wave, throw-ins and goal kicks, a 2:00 clock, and a full-time
  stats card (shots, passes, possession, tackles) with a restart prompt.
- **Presentation**: night stadium, mowed turf stripes, floodlight
  vignette, stands on all four sides, ad boards, and a TV scorebug.

## Screenshots

Four staged renders of the game's own code (`game/src/shots.js`,
`?shot=` query):

1. `1-kickoff.jpg` — the broadcast cover: whole pitch, both goals,
   both teams, ball mid-play, scorebug and clock.
2. `2-shot.jpg` — a lofted shot on goal with the keeper diving.
3. `3-goal.jpg` — goal celebration, tight on the goalmouth.
4. `4-fulltime.jpg` — full-time stats card over the final pitch.

Reproduce any of them with `?shot=kickoff|shot|goal|fulltime&seed=1`.

## Source layout

Each file does one job, named for it:

- `game/src/config.js` — tuning, teams, formations
- `game/src/random.js` — seeded RNG helpers
- `game/src/audio.js` — WebAudio synth (whistle, kick, crowd cheer)
- `game/src/input.js` — keyboard + mouse state
- `game/src/ball.js` — ball physics, height axis, trail, post bounces
- `game/src/players.js` — player state, stamina, movement
- `game/src/ai.js` — support runs, pair pressing, goalkeeper, carrier brain
- `game/src/match.js` — clock, score, goals, throw-ins, stats, actions
- `game/src/render.js` — stadium, pitch, players, ball, HUD, banners
- `game/src/shots.js` — deterministic staged screenshot scenes
- `game/src/main.js` — game loop, camera, title/pause/restart
- `main.ts` — copies `game/` + `screenshots/` to the output and writes
  `dossier.json` via `vendor/makefun-game.ts`

## Build

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts   # Node 22+, stdlib only
```

Built for the [make.fun](https://make.fun/) best soccer game bounty.

