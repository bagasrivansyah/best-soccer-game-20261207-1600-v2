// players.js — one player: position, facing, speed, stamina, and role.
// Tired players run slower and shoot worse; the stamina arc under the
// controlled player makes that visible.
import {
  PLAYER_R, WALK_SPEED, SPRINT_MULT, ACCEL, STAMINA_MAX,
  STAMINA_DRAIN, STAMINA_REGEN, PITCH, FORMATION, NUMBERS, TEAMS,
} from './config.js';
import { clamp, dist } from './random.js';

export class Player {
  constructor(team, index) {
    this.team = team; // 0 = Garuda Muda, 1 = Komodo FC
    this.index = index;
    this.role = FORMATION[index].role;
    this.number = NUMBERS[index];
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.face = team === 0 ? 0 : Math.PI; // Garuda faces right, Komodo left
    this.stamina = STAMINA_MAX;
    this.sprinting = false;
    this.tackleTimer = 0; // cooldown after a tackle attempt
    this.pressDwell = 0; // how long this presser has stayed on the carrier
    this.charging = false; // true while the human holds a shot charge
    this.dive = 0; // goalkeeper dive: -1 up, +1 down, 0 none
    this.diveT = 0;
    this.react = 0; // keeper reaction delay before starting a dive
    this.celebrate = 0; // seconds left of the goal celebration pose
    this.isKeeper = this.role === 'GK';
  }

  // Place the player at their formation anchor, mirrored for the away team.
  placeAtKickoff(kickoffTeam) {
    const f = FORMATION[this.index];
    const dir = TEAMS[this.team].attacks; // home attacks right
    const fx = this.team === 0 ? f.x : 1 - f.x;
    this.x = PITCH.x + fx * PITCH.w;
    this.y = PITCH.y + f.y * PITCH.h;
    // The team kicking off puts a forward on the centre spot.
    if (this.team === kickoffTeam && this.index === 3) {
      this.x = PITCH.x + PITCH.w / 2 - 14;
      this.y = PITCH.y + PITCH.h / 2;
    }
    if (this.team === kickoffTeam && this.index === 4) {
      this.x = PITCH.x + PITCH.w / 2 + 14;
      this.y = PITCH.y + PITCH.h / 2;
    }
    this.vx = 0;
    this.vy = 0;
    this.face = dir > 0 ? 0 : Math.PI;
    this.dive = 0;
    this.diveT = 0;
  }

  // Current top speed: tired players are slower.
  get topSpeed() {
    const fresh = 0.62 + 0.38 * (this.stamina / STAMINA_MAX);
    return WALK_SPEED * fresh * (this.sprinting ? SPRINT_MULT : 1);
  }

  // Shot accuracy: below 40 stamina the spread grows.
  get shotSpread() {
    const tired = clamp((40 - this.stamina) / 40, 0, 1);
    return 0.05 + tired * 0.22;
  }

  // Steer toward a target point at a fraction of top speed.
  moveToward(tx, ty, speedFrac, dt) {
    const d = dist(this.x, this.y, tx, ty);
    if (d < 4) {
      this.brake(dt);
      return;
    }
    const want = this.topSpeed * speedFrac;
    const ax = ((tx - this.x) / d) * want;
    const ay = ((ty - this.y) / d) * want;
    this.accelerate(ax, ay, dt);
    this.face = Math.atan2(ay, ax);
  }

  // Direct velocity control (human input): accelerate toward a direction.
  accelerate(ax, ay, dt) {
    this.vx += ax * ACCEL * dt / WALK_SPEED;
    this.vy += ay * ACCEL * dt / WALK_SPEED;
    const sp = Math.hypot(this.vx, this.vy);
    const max = this.topSpeed;
    if (sp > max) {
      this.vx = (this.vx / sp) * max;
      this.vy = (this.vy / sp) * max;
    }
  }

  brake(dt) {
    const damp = Math.exp(-8 * dt);
    this.vx *= damp;
    this.vy *= damp;
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.x = clamp(this.x, PITCH.x - 24, PITCH.x + PITCH.w + 24);
    this.y = clamp(this.y, PITCH.y - 24, PITCH.y + PITCH.h + 24);
    if (Math.hypot(this.vx, this.vy) > 12) {
      this.face = Math.atan2(this.vy, this.vx);
    }
    if (this.sprinting && Math.hypot(this.vx, this.vy) > 60) {
      this.stamina = Math.max(0, this.stamina - STAMINA_DRAIN * dt);
    } else {
      this.stamina = Math.min(STAMINA_MAX, this.stamina + STAMINA_REGEN * dt);
    }
    if (this.tackleTimer > 0) this.tackleTimer -= dt;
    if (this.diveT > 0) {
      this.diveT -= dt;
      if (this.diveT <= 0) this.dive = 0;
    }
    if (this.celebrate > 0) this.celebrate -= dt;
  }
}
