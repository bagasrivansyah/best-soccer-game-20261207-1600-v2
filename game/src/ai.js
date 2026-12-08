// ai.js — the brains for everyone the human is not controlling:
// teammates make support runs into the box, opponents press in pairs,
// the goalkeeper reads shots and dives, and the AI ball carrier picks
// between dribbling, passing and shooting.
import { PITCH, GOAL_MOUTH, FORMATION, TEAMS } from './config.js';
import { clamp, dist } from './random.js';

function goalCentre(team) {
  // The goal the given team attacks.
  const dir = TEAMS[team].attacks;
  return {
    x: dir > 0 ? PITCH.x + PITCH.w : PITCH.x,
    y: PITCH.y + PITCH.h / 2,
  };
}

function ownGoalCentre(team) {
  const dir = TEAMS[team].attacks;
  return {
    x: dir > 0 ? PITCH.x : PITCH.x + PITCH.w,
    y: PITCH.y + PITCH.h / 2,
  };
}

// Formation anchor for a player, shifted toward the ball so the shape
// stays compact instead of standing on painted spots.
function anchorFor(p, ball) {
  const f = FORMATION[p.index];
  const fx = p.team === 0 ? f.x : 1 - f.x;
  const ax = PITCH.x + fx * PITCH.w;
  const ay = PITCH.y + f.y * PITCH.h;
  const shift = 0.28;
  const bx = clamp(ball.x, PITCH.x, PITCH.x + PITCH.w);
  const by = clamp(ball.y, PITCH.y, PITCH.y + PITCH.h);
  return { x: ax + (bx - ax) * shift, y: ay + (by - ay) * shift };
}

// Goalkeeper positioning: on the line between ball and goal centre,
// plus a dive when a fast shot is coming at the goal.
function runKeeper(p, ball, dt) {
  const goal = ownGoalCentre(p.team);
  const dir = TEAMS[p.team].attacks; // keeper stands just off their line
  const gx = goal.x + (dir > 0 ? 16 : -16);
  const ballDist = dist(ball.x, ball.y, goal.x, goal.y);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const comingAtGoal =
    !ball.owner &&
    ballSpeed > 300 &&
    ballDist < 320 &&
    ((dir > 0 && ball.vx < -80) || (dir < 0 && ball.vx > 80));
  if (p.dive !== 0) {
    // A diving keeper flings themself sideways along the line.
    p.y += p.dive * 340 * dt;
    p.y = clamp(p.y, PITCH.y + PITCH.h / 2 - GOAL_MOUTH / 2 - 30, PITCH.y + PITCH.h / 2 + GOAL_MOUTH / 2 + 30);
    return;
  }
  if (comingAtGoal) {
    // The keeper needs a beat to read the shot before committing:
    // a close-range strike gives them almost no time to move.
    if (p.react <= 0) {
      p.react = 0.12;
    } else {
      p.react -= dt;
      if (p.react <= 0) {
        const t = Math.abs((goal.x - ball.x) / (ball.vx || 1));
        const crossY = ball.y + ball.vy * t;
        const readError = (Math.random() - 0.5) * (ballSpeed > 700 ? 110 : 50);
        p.dive = crossY + readError < p.y ? -1 : 1;
        p.diveT = 0.55;
      }
    }
  } else {
    p.react = 0;
  }
  // Shuffle along the goal line, tracking the ball's angle.
  const targetY = clamp(
    PITCH.y + PITCH.h / 2 + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.5,
    PITCH.y + PITCH.h / 2 - GOAL_MOUTH / 2 - 20,
    PITCH.y + PITCH.h / 2 + GOAL_MOUTH / 2 + 20,
  );
  p.moveToward(gx, targetY, 0.9, dt);
}

// Outfield AI for one player. `controlled` is the human's player (skip it),
// `pressers` are the two opponents already assigned to press the carrier.
function runOutfield(p, ball, players, controlled, pressers, dt) {
  const myTeam = players.filter((q) => q.team === p.team);
  const foes = players.filter((q) => q.team !== p.team);
  const carrier = ball.owner;
  const hasBall = carrier && carrier.team === p.team;
  const ballLoose = !carrier;

  if (ballLoose) {
    // Race for the loose ball: the closest of my team goes, others hold.
    const mine = myTeam.filter((q) => !q.isKeeper);
    const closest = mine.reduce((best, q) => (dist(q.x, q.y, ball.x, ball.y) < dist(best.x, best.y, ball.x, ball.y) ? q : best));
    if (closest === p) {
      p.sprinting = dist(p.x, p.y, ball.x, ball.y) > 120;
      p.moveToward(ball.x + ball.vx * 0.12, ball.y + ball.vy * 0.12, 1, dt);
      return;
    }
  } else if (hasBall) {
    if (carrier === p) {
      // The AI carrier dribbles at the goal every frame; the think hook
      // in match.js only decides when to pass or shoot.
      const goal = goalCentre(p.team);
      p.sprinting = false;
      p.moveToward(goal.x, p.y + (goal.y - p.y) * 0.12, 0.85, dt);
      return;
    }
    // Support run: the nearest forward sprints toward the box, the rest
    // spread out to offer a passing lane.
    const goal = goalCentre(p.team);
    const forwards = myTeam.filter((q) => !q.isKeeper && q.role === 'FW');
    const runner = forwards.reduce((best, q) => (dist(q.x, q.y, ball.x, ball.y) < dist(best.x, best.y, ball.x, ball.y) ? q : best));
    if (runner === p) {
      const runY = clamp(ball.y + (goal.y - ball.y) * 0.3, PITCH.y + 60, PITCH.y + PITCH.h - 60);
      p.sprinting = true;
      p.moveToward(goal.x - TEAMS[p.team].attacks * 90, runY, 1, dt);
      return;
    }
    const a = anchorFor(p, ball);
    // Drift a little goal-side so a pass finds them in space.
    const spreadX = a.x + TEAMS[p.team].attacks * 40;
    p.sprinting = false;
    p.moveToward(spreadX, a.y, 0.7, dt);
    return;
  }

  // Defending: the two nearest outfielders press the carrier in a pair;
  // everyone else drops into shape. (The carrier can vanish mid-tick
  // when a presser wins the ball, so guard every carrier read.)
  if (pressers.includes(p) && carrier) {
    const lead = 0.1;
    p.sprinting = dist(p.x, p.y, carrier.x, carrier.y) > 140;
    p.moveToward(carrier.x + carrier.vx * lead, carrier.y + carrier.vy * lead, 1, dt);
    // A presser right on the carrier tries to win it — but only after
    // staying tight for a beat, so the carrier gets a fair chance to
    // pass or shoot, and never while the carrier is mid-shot-charge.
    const tight = dist(p.x, p.y, carrier.x, carrier.y) < 26;
    p.pressDwell = tight ? p.pressDwell + dt : 0;
    if (tight && p.pressDwell > 0.4 && p.tackleTimer <= 0 && !carrier.charging) {
      p.tackleTimer = 1.4;
      p.pressDwell = 0;
      if (Math.random() < 0.5) {
        const a = Math.atan2(carrier.y - p.y, carrier.x - p.x);
        ball.kick(Math.cos(a) * 240 + (Math.random() - 0.5) * 140, Math.sin(a) * 240 + (Math.random() - 0.5) * 140, 60);
        ball.lastTouch = p.team;
        ball.blockedPlayer = carrier;
        ball.blockedTimer = 0.6;
      }
    }
    return;
  }
  const a = anchorFor(p, ball);
  p.sprinting = false;
  p.moveToward(a.x, a.y, 0.65, dt);
}

// Decide what the AI ball carrier does: shoot when close, pass when
// pressed, otherwise dribble at the goal.
export function carrierDecision(p, ball, players, rng) {
  const goal = goalCentre(p.team);
  const goalDist = dist(p.x, p.y, goal.x, goal.y);
  const foes = players.filter((q) => q.team !== p.team);
  const pressure = foes.filter((q) => dist(q.x, q.y, p.x, p.y) < 75).length;
  if (goalDist < 280 && Math.abs(p.y - goal.y) < 150) return { action: 'shoot', power: 0.55 + rng() * 0.45 };
  if (pressure >= 2) return { action: 'pass' };
  if (pressure === 1 && rng() < 0.4) return { action: 'pass' };
  return { action: 'dribble' };
}

// One AI tick for every player the human is not controlling.
export function updateAI(players, ball, controlled, dt, decide) {
  // Pick the two nearest outfield defenders to press the carrier.
  let pressers = [];
  if (ball.owner) {
    const defenders = players.filter(
      (q) => q.team !== ball.owner.team && !q.isKeeper && q !== controlled,
    );
    defenders.sort((a, b) => dist(a.x, a.y, ball.owner.x, ball.owner.y) - dist(b.x, b.y, ball.owner.x, ball.owner.y));
    pressers = defenders.slice(0, 2);
  }
  for (const p of players) {
    if (p === controlled) continue;
    if (p.isKeeper) {
      runKeeper(p, ball, dt);
    } else {
      runOutfield(p, ball, players, controlled, pressers, dt);
    }
    // The ball carrier thinks every so often; decide() is the match's
    // hook. Keepers get it too, so a keeper who collects the ball
    // distributes it instead of standing on the line forever.
    if (ball.owner === p && decide) decide(p);
  }
}

export { goalCentre, ownGoalCentre };
