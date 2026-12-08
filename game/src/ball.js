// ball.js — the ball: ground position (x, y), height (z), velocity, and a
// fading trail so fast passes and lofted shots read at speed. The ball is
// either owned by a player (glued to their boot) or free (physics).
import { BALL_R, BALL_FRICTION, BALL_AIR_DRAG, BALL_GRAVITY, BALL_BOUNCE, PITCH, GOAL_MOUTH } from './config.js';
import { clamp } from './random.js';

export class Ball {
  constructor() {
    this.trail = []; // {x, y, z, life}
    this.reset(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2);
    this.lastTouch = 0; // team index that last touched it (for throw-ins)
    this.spin = 0;
    // After a tackle or parry, the player who lost the ball may not
    // snatch it straight back: they are blocked from picking it up
    // until this timer runs out, so the ball genuinely changes hands.
    this.blockedPlayer = null;
    this.blockedTimer = 0;
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.owner = null;
    this.trail.length = 0;
  }

  // Kick the ball with a ground velocity and an upward pop (loft).
  kick(vx, vy, vz = 0) {
    this.owner = null;
    this.vx = vx;
    this.vy = vy;
    this.vz = vz;
  }

  // Where the ball visually is: loft lifts it off the turf, and the shadow
  // stays on the ground, so a rising shot reads as rising.
  get drawX() {
    return this.x;
  }

  get drawY() {
    return this.y - this.z;
  }

  update(dt) {
    if (this.blockedTimer > 0) this.blockedTimer -= dt;
    if (this.owner) {
      // Glued to the owner's boot, a step ahead in their facing direction.
      const o = this.owner;
      this.x = o.x + Math.cos(o.face) * 17;
      this.y = o.y + Math.sin(o.face) * 17;
      this.z = 0;
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
      return;
    }
    const speed = Math.hypot(this.vx, this.vy);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    if (this.z > 0) {
      this.vz -= BALL_GRAVITY * dt;
      const drag = Math.exp(-BALL_AIR_DRAG * dt);
      this.vx *= drag;
      this.vy *= drag;
    } else {
      if (this.z < 0) {
        // Bounce off the turf, losing energy each time.
        this.z = 0;
        this.vz = -this.vz * BALL_BOUNCE;
        if (Math.abs(this.vz) < 70) this.vz = 0;
      }
      const drag = Math.exp(-BALL_FRICTION * dt);
      this.vx *= drag;
      this.vy *= drag;
    }
    if (speed > 40) this.spin += speed * dt * 0.02;

    // Fading trail behind fast balls only.
    if (speed > 260) {
      this.trail.push({ x: this.x, y: this.y, z: this.z, life: 1 });
      if (this.trail.length > 14) this.trail.shift();
    }
    for (const t of this.trail) t.life -= dt * 3.2;
    this.trail = this.trail.filter((t) => t.life > 0);

    // Bounce off the goal posts (two points at each goal mouth).
    const midY = PITCH.y + PITCH.h / 2;
    const half = GOAL_MOUTH / 2;
    for (const gx of [PITCH.x, PITCH.x + PITCH.w]) {
      for (const py of [midY - half, midY + half]) {
        const dx = this.x - gx;
        const dy = this.y - py;
        const d = Math.hypot(dx, dy);
        if (d < BALL_R + 5 && d > 0.01 && this.z < 14) {
          const nx = dx / d;
          const ny = dy / d;
          const dot = this.vx * nx + this.vy * ny;
          if (dot < 0) {
            this.vx -= 2 * dot * nx;
            this.vy -= 2 * dot * ny;
            this.vx *= 0.7;
            this.vy *= 0.7;
          }
          this.x = gx + nx * (BALL_R + 5);
          this.y = py + ny * (BALL_R + 5);
        }
      }
    }
    // Keep the ball inside the stadium walls (goal mouths are handled by
    // the match flow, which scores before the wall would stop it).
    this.x = clamp(this.x, PITCH.x - 26, PITCH.x + PITCH.w + 26);
    this.y = clamp(this.y, PITCH.y - 26, PITCH.y + PITCH.h + 26);
  }
}
