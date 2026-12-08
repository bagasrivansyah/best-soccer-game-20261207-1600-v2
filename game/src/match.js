// match.js — the match itself: clock, score, kickoffs, goals, throw-ins,
// goal kicks, full-time, stats, and every pass / shot / tackle the players
// make. The AI brains live in ai.js; this file owns the rules.
import {
  PITCH, GOAL_MOUTH, MATCH_SECONDS, TACKLE_RANGE, TACKLE_COOLDOWN,
  PASS_SPEED, SHOT_BASE, SHOT_CHARGE, SHOT_CHARGE_TIME, TEAMS,
} from './config.js';
import { clamp, dist, mulberry32 } from './random.js';
import { Ball } from './ball.js';
import { Player } from './players.js';
import { updateAI, carrierDecision, goalCentre } from './ai.js';

const MID_Y = PITCH.y + PITCH.h / 2;

export class Match {
  constructor(sounds) {
    this.sounds = sounds;
    this.rng = mulberry32(20261207);
    this.ball = new Ball();
    this.players = [];
    for (let t = 0; t < 2; t++) {
      for (let i = 0; i < 5; i++) this.players.push(new Player(t, i));
    }
    this.state = 'title'; // title | play | goal | fulltime
    this.paused = false;
    this.clock = MATCH_SECONDS;
    this.score = [0, 0];
    this.time = 0; // seconds since kickoff, for AI think timers
    this.controlled = this.players[3]; // Garuda #9 starts on the ball
    this.charge = null; // { type: 'shoot', t: seconds held }
    this.goalTimer = 0;
    this.freezeTimer = 0;
    this.scorer = null;
    this.excitement = 0; // crowd energy 0..1
    this.netBulge = 0; // goal net deform 0..1
    this.confetti = [];
    this.floaters = []; // { text, x, y, life, color }
    this.stats = [
      { shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, possession: 0 },
      { shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, possession: 0 },
    ];
    this.passInFlight = null; // { target, team } until the receiver traps it
    this.aiThinkAt = 0;
    this.reset(0);
  }

  reset(kickoffTeam) {
    for (const p of this.players) p.placeAtKickoff(kickoffTeam);
    this.ball.reset(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2);
    const kicker = this.players.find((p) => p.team === kickoffTeam && p.index === 3);
    this.ball.owner = kicker;
    this.ball.lastTouch = kickoffTeam;
    this.controlled = kickoffTeam === 0 ? kicker : this.players[3];
    this.charge = null;
    this.passInFlight = null;
    this.freezeTimer = 0;
    this.netBulge = 0;
  }

  startMatch() {
    this.state = 'play';
    this.clock = MATCH_SECONDS;
    this.score = [0, 0];
    this.stats = [
      { shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, possession: 0 },
      { shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, possession: 0 },
    ];
    this.reset(0);
    this.sounds.ensure();
    this.sounds.whistle();
  }

  restart() {
    this.state = 'play';
    this.clock = MATCH_SECONDS;
    this.score = [0, 0];
    this.stats = [
      { shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, possession: 0 },
      { shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, possession: 0 },
    ];
    this.reset(0);
    this.sounds.whistle();
  }

  // ---- actions ----------------------------------------------------------

  bestPassTarget(from, click) {
    const dir = TEAMS[from.team].attacks;
    let best = null;
    let bestScore = -Infinity;
    for (const t of this.players) {
      if (t.team !== from.team || t === from) continue;
      const dx = t.x - from.x;
      const dy = t.y - from.y;
      const d = Math.hypot(dx, dy) || 1;
      const forward = (dx * dir) / PITCH.w;
      const nearestFoe = Math.min(...this.players.filter((q) => q.team !== from.team).map((q) => dist(q.x, q.y, t.x, t.y)));
      const openness = Math.min(nearestFoe, 220) / 220;
      let score = forward * 1.4 + openness * 1.1 - d / 1400;
      if (t.isKeeper) score -= 0.6;
      if (click) {
        // Click-pass: prefer the teammate closest to the click point.
        score -= dist(click.x, click.y, t.x, t.y) / 500;
      } else {
        // Keyboard pass: prefer teammates roughly where we are facing.
        score += ((dx * Math.cos(from.face) + dy * Math.sin(from.face)) / d) * 0.5;
      }
      if (score > bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return best;
  }

  doPass(from, click) {
    const target = this.bestPassTarget(from, click);
    if (!target) return;
    const travel = dist(from.x, from.y, target.x, target.y) / PASS_SPEED;
    const tx = target.x + target.vx * travel;
    const ty = target.y + target.vy * travel;
    const d = dist(from.x, from.y, tx, ty) || 1;
    this.ball.kick(((tx - from.x) / d) * PASS_SPEED, ((ty - from.y) / d) * PASS_SPEED, 70);
    this.ball.lastTouch = from.team;
    this.stats[from.team].passes += 1;
    this.passInFlight = { target, team: from.team };
    this.sounds.kick(0.4);
    if (from === this.controlled) this.controlled = target;
  }

  doShoot(from, power) {
    const goal = goalCentre(from.team);
    const spread = (this.rng() * 2 - 1) * (GOAL_MOUTH / 2) * (0.55 + 0.45 * (1 - power));
    const wobble = (this.rng() * 2 - 1) * from.shotSpread * 90;
    const aimY = clamp(goal.y + spread + wobble, goal.y - GOAL_MOUTH / 2 + 6, goal.y + GOAL_MOUTH / 2 - 6);
    const d = dist(from.x, from.y, goal.x, aimY) || 1;
    const speed = SHOT_BASE + SHOT_CHARGE * power;
    // Loft the shot so it dips onto the goal line: a close strike stays
    // low and fast, a long one rises and drops. A ball still high over
    // the bar at the line is no goal, so never loft past the crossbar.
    const flightT = d / speed;
    const vz = clamp(650 * flightT, 80, 380);
    this.ball.kick(((goal.x - from.x) / d) * speed, ((aimY - from.y) / d) * speed, vz);
    this.ball.lastTouch = from.team;
    this.lastShooter = from;
    this.stats[from.team].shots += 1;
    if (Math.abs(aimY - goal.y) <= GOAL_MOUTH / 2) this.stats[from.team].onTarget += 1;
    this.sounds.kick(power);
  }

  tryTackle(p) {
    if (p.tackleTimer > 0 || !this.ball.owner || this.ball.owner.team === p.team) return;
    const carrier = this.ball.owner;
    if (dist(p.x, p.y, carrier.x, carrier.y) > TACKLE_RANGE + 6) return;
    p.tackleTimer = TACKLE_COOLDOWN;
    const facing = Math.cos(Math.atan2(carrier.y - p.y, carrier.x - p.x) - p.face);
    const wins = this.rng() < (facing > 0.5 ? 0.8 : 0.45);
    if (wins) {
      // Win it clean: the ball pops loose in front of the tackler.
      const a = Math.atan2(carrier.y - p.y, carrier.x - p.x);
      this.ball.kick(Math.cos(a) * 260, Math.sin(a) * 260, 60);
      this.ball.blockedPlayer = carrier;
      this.ball.blockedTimer = 0.6;
      this.stats[p.team].tackles += 1;
      this.sounds.kick(0.5);
    } else {
      // Missed: the tackler stumbles and loses a step.
      p.vx *= 0.25;
      p.vy *= 0.25;
    }
  }

  switchControlled() {
    const mine = this.players.filter((p) => p.team === 0 && !p.isKeeper);
    const focus = this.ball.owner ? { x: this.ball.owner.x, y: this.ball.owner.y } : { x: this.ball.x, y: this.ball.y };
    mine.sort((a, b) => dist(a.x, a.y, focus.x, focus.y) - dist(b.x, b.y, focus.x, focus.y));
    this.controlled = mine[0];
    this.charge = null;
  }

  // ---- goals, dead balls -------------------------------------------------

  onGoal(team) {
    this.score[team] += 1;
    this.state = 'goal';
    this.goalTimer = 2.6;
    this.scorer = this.lastShooter && this.lastShooter.team === team ? this.lastShooter : null;
    if (this.scorer) this.scorer.celebrate = 2.6;
    this.excitement = 1;
    this.netBulge = 1;
    this.spawnConfetti(team);
    this.sounds.cheer();
    this.sounds.whistle();
  }

  spawnConfetti(team) {
    const goal = goalCentre(team);
    const colors = ['#ffd94a', '#ff5a5a', '#5aff8a', '#5ab8ff', '#ffffff', TEAMS[team].primary];
    for (let i = 0; i < 130; i++) {
      this.confetti.push({
        x: goal.x + (this.rng() - 0.5) * 160,
        y: goal.y + (this.rng() - 0.5) * 140,
        vx: (this.rng() - 0.5) * 260,
        vy: -40 - this.rng() * 220,
        color: colors[i % colors.length],
        life: 1.6 + this.rng() * 0.8,
        size: 3 + this.rng() * 4,
        rot: this.rng() * Math.PI,
      });
    }
  }

  goalKick(defendingTeam) {
    const goal = goalCentre(1 - defendingTeam); // the goal they defend
    const keeper = this.players.find((p) => p.team === defendingTeam && p.isKeeper);
    keeper.x = goal.x + (defendingTeam === 0 ? 70 : -70);
    keeper.y = MID_Y;
    this.ball.reset(keeper.x + (defendingTeam === 0 ? 26 : -26), MID_Y);
    this.ball.owner = keeper;
    this.ball.lastTouch = defendingTeam;
    this.freezeTimer = 0.7;
  }

  throwIn(team, x, top) {
    const taker = this.players
      .filter((p) => p.team === team && !p.isKeeper)
      .sort((a, b) => dist(a.x, a.y, x, top ? PITCH.y : PITCH.y + PITCH.h) - dist(b.x, b.y, x, top ? PITCH.y : PITCH.y + PITCH.h))[0];
    taker.x = clamp(x, PITCH.x + 30, PITCH.x + PITCH.w - 30);
    taker.y = top ? PITCH.y + 14 : PITCH.y + PITCH.h - 14;
    taker.vx = 0;
    taker.vy = 0;
    this.ball.reset(taker.x, taker.y + (top ? 16 : -16));
    this.ball.owner = taker;
    this.ball.lastTouch = team;
    this.freezeTimer = 0.7;
    if (team === 0) this.controlled = taker;
  }

  // ---- per-frame update ---------------------------------------------------

  update(dt, input) {
    this.time += dt;
    if (this.excitement > 0) this.excitement = Math.max(0, this.excitement - dt * 0.22);
    if (this.netBulge > 0) this.netBulge = Math.max(0, this.netBulge - dt * 0.5);
    for (const f of this.floaters) f.life -= dt;
    this.floaters = this.floaters.filter((f) => f.life > 0);

    if (this.state === 'goal') {
      for (const c of this.confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vy += 300 * dt;
        c.life -= dt;
        c.rot += dt * 4;
      }
      this.confetti = this.confetti.filter((c) => c.life > 0);
      this.goalTimer -= dt;
      if (this.goalTimer <= 0) {
        // Conceding team kicks off.
        const conceding = this.score[0] > this.score[1] ? 1 : 0;
        const lastScored = this.scorer ? this.scorer.team : 1 - conceding;
        this.reset(1 - lastScored);
        this.state = 'play';
      }
      return;
    }

    if (this.state === 'fulltime' || this.state === 'title') return;
    if (this.paused) return;
    if (this.freezeTimer > 0) {
      this.freezeTimer -= dt;
      return;
    }

    // Clock runs only while the ball is live.
    this.clock -= dt;
    if (this.ball.owner) this.stats[this.ball.owner.team].possession += dt;
    if (this.clock <= 0) {
      this.clock = 0;
      this.state = 'fulltime';
      this.excitement = 1;
      this.sounds.whistle(true);
      return;
    }

    this.updateHuman(dt, input);

    // AI: everyone except the controlled player.
    updateAI(this.players, this.ball, this.controlled, dt, (carrier) => {
      if (this.time - this.aiThinkAt < 0.5) return;
      this.aiThinkAt = this.time;
      // A keeper with the ball distributes it straight away.
      if (carrier.isKeeper) {
        this.doPass(carrier, null);
        return;
      }
      const choice = carrierDecision(carrier, this.ball, this.players, this.rng);
      if (choice.action === 'shoot') this.doShoot(carrier, choice.power);
      else if (choice.action === 'pass') this.doPass(carrier, null);
      // 'dribble' needs no action here: ai.js steers the carrier at the
      // goal every frame until the next think tick.
    });

    // Human tackle.
    if (input.hit('KeyC')) this.tryTackle(this.controlled);
    if (input.hit('KeyQ', 'Tab')) this.switchControlled();

    for (const p of this.players) p.update(dt);
    this.ball.update(dt);
    this.handleBallEvents();
  }

  updateHuman(dt, input) {
    const p = this.controlled;
    const mv = input.moveVector();
    p.sprinting = input.down('ShiftLeft', 'ShiftRight') && (mv.x !== 0 || mv.y !== 0);
    const speedScale = this.charge ? 0.45 : 1;
    if (mv.x !== 0 || mv.y !== 0) {
      p.accelerate(mv.x * speedScale, mv.y * speedScale, dt);
      p.face = Math.atan2(mv.y, mv.x);
    } else {
      p.brake(dt);
    }

    const hasBall = this.ball.owner === p;
    // Pass: Z tap, or mouse click anywhere on the pitch.
    if (hasBall && (input.hit('KeyZ') || input.mouse.clicked)) {
      this.doPass(p, input.mouse.clicked ? { x: input.mouse.x, y: input.mouse.y } : null);
      return;
    }
    // Shoot: hold X or Space to charge, release to strike. While the
    // shot is charging the carrier cannot be tackled off the ball.
    if (hasBall && input.down('KeyX', 'Space')) {
      if (!this.charge) this.charge = { type: 'shoot', t: 0 };
      this.charge.t += dt;
    } else if (this.charge) {
      const power = clamp(this.charge.t / SHOT_CHARGE_TIME, 0.15, 1);
      this.charge = null;
      if (hasBall) this.doShoot(p, power);
    }
    p.charging = hasBall && !!this.charge;
    if (!hasBall) this.charge = null;
  }

  handleBallEvents() {
    const b = this.ball;

    // Pickups and keeper parries.
    if (!b.owner && b.z < 22) {
      const speed = Math.hypot(b.vx, b.vy);
      const near = this.players
        .map((p) => ({ p, d: dist(p.x, p.y, b.x, b.y) }))
        .filter(({ p, d }) => d < (p.isKeeper ? 22 : 20))
        .sort((a, z) => a.d - z.d);
      for (const { p } of near) {
        if (b.blockedPlayer === p && b.blockedTimer > 0) continue;
        if (p.isKeeper && speed > 320) {
          // A fast shot at the keeper: parry it away, don't catch it.
          const away = p.team === 0 ? 1 : -1;
          b.kick(away * 320, (this.rng() - 0.5) * 560, 130);
          b.lastTouch = p.team;
          b.blockedPlayer = p;
          b.blockedTimer = 0.5;
          this.floaters.push({ text: 'SAVE!', x: p.x, y: p.y - 34, life: 1.4, color: '#7dffb0' });
          this.excitement = Math.max(this.excitement, 0.45);
          this.sounds.kick(0.7);
          return;
        }
        if (speed < 470) {
          b.owner = p;
          b.lastTouch = p.team;
          if (this.passInFlight && this.passInFlight.target === p) {
            this.stats[this.passInFlight.team].completed += 1;
            this.passInFlight = null;
          }
          if (p.team === 1 && this.controlled.team === 0) this.switchControlled();
          return;
        }
      }
    }

    // Goals and goal kicks.
    if (!b.owner) {
      const inMouth = Math.abs(b.y - MID_Y) <= GOAL_MOUTH / 2;
      if (b.x <= PITCH.x - 4) {
        if (inMouth && b.z < 30) this.onGoal(1);
        else this.goalKick(0);
        return;
      }
      if (b.x >= PITCH.x + PITCH.w + 4) {
        if (inMouth && b.z < 30) this.onGoal(0);
        else this.goalKick(1);
        return;
      }
      // Throw-ins off the touchlines.
      if (b.y <= PITCH.y - 4) {
        this.throwIn(1 - b.lastTouch, b.x, true);
        return;
      }
      if (b.y >= PITCH.y + PITCH.h + 4) {
        this.throwIn(1 - b.lastTouch, b.x, false);
      }
    }
  }

  // Small read-only snapshot for play-tests and debugging.
  snapshot() {
    return {
      state: this.state,
      score: [...this.score],
      clock: Math.round(this.clock * 10) / 10,
      ball: { x: Math.round(this.ball.x), y: Math.round(this.ball.y), z: Math.round(this.ball.z), owner: this.ball.owner ? `${this.ball.owner.team}:${this.ball.owner.number}` : null },
      controlled: `${this.controlled.team}:${this.controlled.number}`,
      players: this.players.length,
      stats: this.stats,
    };
  }
}
