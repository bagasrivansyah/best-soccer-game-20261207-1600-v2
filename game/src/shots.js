// shots.js — deterministic staged scenes for the four screenshots.
// Each scene sets the match to a real, reachable state (positions, score,
// clock, stats, ball height) and freezes it, so the screenshots are true
// renders of the game's own code, reproducible from the URL query:
//   ?shot=kickoff | shot | goal | fulltime   (&seed=N)
import { PITCH, TEAMS } from './config.js';
import { mulberry32, range, clamp } from './random.js';

const MID_Y = PITCH.y + PITCH.h / 2;

// Scatter the outfielders around their formation anchors so the scene
// looks like a match in progress, not a team photo.
function scatter(match, rng, spread) {
  for (const p of match.players) {
    if (p.isKeeper) continue;
    p.x = clamp(p.x + range(rng, -spread, spread), PITCH.x + 20, PITCH.x + PITCH.w - 20);
    p.y = clamp(p.y + range(rng, -spread, spread), PITCH.y + 20, PITCH.y + PITCH.h - 20);
    p.face = TEAMS[p.team].attacks > 0 ? range(rng, -0.5, 0.5) : Math.PI + range(rng, -0.5, 0.5);
  }
}

function restoreKeepers(match) {
  for (const p of match.players) {
    if (p.isKeeper) p.placeAtKickoff(p.team === 0 ? 0 : 1);
  }
}

function midMatchStats(match) {
  match.stats = [
    { shots: 6, onTarget: 4, passes: 31, completed: 26, tackles: 5, possession: 68 },
    { shots: 4, onTarget: 2, passes: 24, completed: 17, tackles: 7, possession: 52 },
  ];
}

function stageKickoff(match, rng) {
  // Cover: whole pitch, both goals, both teams, ball mid-play, scorebug.
  match.state = 'play';
  match.clock = 72; // 01:12 left
  match.score = [1, 0];
  midMatchStats(match);
  match.reset(0);
  const ten = match.players.find((p) => p.team === 0 && p.index === 4);
  ten.x = PITCH.x + PITCH.w / 2 + 60;
  ten.y = MID_Y - 30;
  ten.face = 0.3;
  match.ball.owner = ten;
  match.ball.lastTouch = 0;
  match.controlled = ten;
  scatter(match, rng, 55);
  restoreKeepers(match);
}

function stageAction(match, rng) {
  // Action: a lofted shot on goal, keeper diving, shooter following
  // through, charge arc and aim line still visible from the strike.
  match.state = 'play';
  match.clock = 47; // 00:47 left
  match.score = [1, 0];
  midMatchStats(match);
  match.reset(0);
  const shooter = match.players.find((p) => p.team === 0 && p.index === 3);
  shooter.x = PITCH.x + PITCH.w - 260;
  shooter.y = MID_Y + 46;
  shooter.face = -0.25;
  match.controlled = shooter;
  // The ball is already rising toward the top corner.
  match.ball.owner = null;
  match.ball.x = PITCH.x + PITCH.w - 190;
  match.ball.y = MID_Y + 18;
  match.ball.z = 55;
  match.ball.vx = 640;
  match.ball.vy = -70;
  match.ball.vz = 260;
  match.ball.lastTouch = 0;
  match.lastShooter = shooter;
  // Seed the fading trail behind the shot so the rise reads in a still.
  match.ball.trail = [];
  for (let i = 1; i <= 10; i++) {
    match.ball.trail.push({
      x: match.ball.x - match.ball.vx * i * 0.016,
      y: match.ball.y - match.ball.vy * i * 0.016,
      z: Math.max(0, match.ball.z - i * 6),
      life: 1 - i * 0.08,
    });
  }
  // The keeper has read it and is mid-dive.
  const keeper = match.players.find((p) => p.team === 1 && p.isKeeper);
  keeper.x = PITCH.x + PITCH.w - 18;
  keeper.y = MID_Y - 30;
  keeper.dive = -1;
  keeper.diveT = 0.5;
  // Charge arc + aim line from the strike, frozen at release power.
  match.charge = { type: 'shoot', t: 0.62 };
  match.stats[0].shots = 7;
  match.stats[0].onTarget = 5;
  scatter(match, rng, 45);
  restoreKeepers(match);
  // Put the diving keeper back where the scene needs him.
  keeper.x = PITCH.x + PITCH.w - 18;
  keeper.y = MID_Y - 30;
  keeper.dive = -1;
  keeper.diveT = 0.5;
}

function stageGoal(match, rng) {
  // Celebration: tight on the goalmouth, GOAL! banner, confetti, the
  // stands on their feet. The camera zoom is set by main.js for this shot.
  match.state = 'goal';
  match.goalTimer = 2.6;
  match.clock = 31;
  match.score = [2, 0];
  midMatchStats(match);
  match.reset(0);
  const scorer = match.players.find((p) => p.team === 0 && p.index === 3);
  scorer.x = PITCH.x + PITCH.w - 120;
  scorer.y = MID_Y + 40;
  scorer.celebrate = 2.6;
  scorer.face = Math.PI;
  match.scorer = scorer;
  match.lastShooter = scorer;
  match.ball.owner = null;
  match.ball.x = PITCH.x + PITCH.w + 8;
  match.ball.y = MID_Y - 12;
  match.ball.z = 0;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.netBulge = 1;
  match.excitement = 1;
  match.spawnConfetti(0);
  // Extra confetti drift so the burst fills the frame.
  for (const c of match.confetti) {
    c.x += range(rng, -30, 30);
    c.y += range(rng, -20, 20);
  }
  match.floaters.length = 0;
  scatter(match, rng, 40);
  restoreKeepers(match);
}

function stageFulltime(match, rng) {
  // Result: the translucent stats card over the final pitch.
  match.state = 'fulltime';
  match.clock = 0;
  match.score = [2, 1];
  match.stats = [
    { shots: 11, onTarget: 7, passes: 58, completed: 47, tackles: 9, possession: 74 },
    { shots: 8, onTarget: 5, passes: 49, completed: 36, tackles: 12, possession: 46 },
  ];
  match.excitement = 0.85;
  match.reset(0);
  scatter(match, rng, 70);
  restoreKeepers(match);
  // A couple of players mid-celebration on the final whistle.
  const scorer = match.players.find((p) => p.team === 0 && p.index === 3);
  scorer.celebrate = 3;
  const ten = match.players.find((p) => p.team === 0 && p.index === 4);
  ten.celebrate = 3;
}

export const SHOT_NAMES = ['kickoff', 'shot', 'goal', 'fulltime'];

// Stage one scene. Returns the camera for the shot (zoomed for goal).
export function stageShot(match, name, seed = 1) {
  const rng = mulberry32(1000 + seed * 77);
  if (name === 'kickoff') stageKickoff(match, rng);
  else if (name === 'shot') stageAction(match, rng);
  else if (name === 'goal') stageGoal(match, rng);
  else if (name === 'fulltime') stageFulltime(match, rng);
  else return null;
  // Snap the ball to its owner's boot (the live loop does this every
  // frame, but staged scenes are frozen).
  match.ball.update(0);
  if (name === 'goal') {
    // Tight on the goalmouth and the stands behind it.
    return { ox: 1050 - 640, oy: 0, zoom: 1.6 };
  }
  return { ox: 0, oy: 0, zoom: 1 };
}
