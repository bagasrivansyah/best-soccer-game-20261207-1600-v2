// render.js — everything the eye sees: a night stadium with floodlights,
// stands full of a seeded crowd that waves on goals, a striped pitch,
// readable top-down players (numbers, keeper gloves, captain ring,
// stamina arc), a ball with a ground shadow and trail so lofted shots
// read as rising, and the TV scorebug, banners and full-time stats card.
import { W, H, PITCH, GOAL_MOUTH, GOAL_DEPTH, TEAMS, CROWD_SEED } from './config.js';
import { clamp, mulberry32, range } from './random.js';

const MID_Y = PITCH.y + PITCH.h / 2;
const STAND_TOP = { x: 40, y: 8, w: 1200, h: 88 };
const STAND_BOTTOM = { x: 40, y: 624, w: 1200, h: 88 };
const STAND_LEFT = { x: 8, y: 118, w: 72, h: 484 };
const STAND_RIGHT = { x: 1200, y: 118, w: 72, h: 484 };

const SHIRT_COLORS = ['#ff5a5a', '#ffd94a', '#5ab8ff', '#ffffff', '#ff9d5a', '#c95aff', '#5aff8a', '#ff7ab8'];

// Seeded crowd dots, built once and reused every frame.
function buildCrowd() {
  const rng = mulberry32(CROWD_SEED);
  const dots = [];
  const fill = (rect, n) => {
    for (let i = 0; i < n; i++) {
      dots.push({
        x: range(rng, rect.x + 4, rect.x + rect.w - 4),
        y: range(rng, rect.y + 6, rect.y + rect.h - 6),
        color: SHIRT_COLORS[Math.floor(rng() * SHIRT_COLORS.length)],
        r: 2.6 + rng() * 1.8,
        phase: rng() * Math.PI * 2,
      });
    }
  };
  fill(STAND_TOP, 300);
  fill(STAND_BOTTOM, 300);
  fill(STAND_LEFT, 110);
  fill(STAND_RIGHT, 110);
  return dots;
}
const CROWD = buildCrowd();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, t, excitement) {
  // Stand bases.
  ctx.fillStyle = '#232a4a';
  for (const s of [STAND_TOP, STAND_BOTTOM, STAND_LEFT, STAND_RIGHT]) {
    roundRect(ctx, s.x, s.y, s.w, s.h, 8);
    ctx.fill();
  }
  // The crowd: dots bob and wave when the stadium erupts.
  for (const d of CROWD) {
    const bob = Math.sin(t * 5 + d.phase) * excitement * 5;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y + bob, d.r, 0, Math.PI * 2);
    ctx.fill();
    if (excitement > 0.55) {
      // Raised arms on a goal.
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(d.x - 2, d.y + bob - 2);
      ctx.lineTo(d.x - 5, d.y + bob - 8);
      ctx.moveTo(d.x + 2, d.y + bob - 2);
      ctx.lineTo(d.x + 5, d.y + bob - 8);
      ctx.stroke();
    }
  }
  // Ad boards between the stands and the pitch.
  const boards = [
    { text: 'KAMPUNG KICKOFF', color: '#f5c518' },
    { text: 'GARUDA MUDA', color: '#d21f3c' },
    { text: 'KOMODO FC', color: '#1f3a93' },
    { text: 'MAKE.FUN', color: '#37e08b' },
  ];
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const topBoards = [boards[0], boards[1], boards[2], boards[3]];
  for (let i = 0; i < 4; i++) {
    const bx = PITCH.x + (i + 0.5) * (PITCH.w / 4);
    ctx.fillStyle = i % 2 === 0 ? '#f2f2f2' : '#1d2440';
    ctx.fillRect(bx - PITCH.w / 8 + 2, PITCH.y - 16, PITCH.w / 4 - 4, 14);
    ctx.fillStyle = i % 2 === 0 ? '#1d2440' : '#ffffff';
    ctx.fillText(topBoards[i].text, bx, PITCH.y - 9);
    ctx.fillStyle = i % 2 === 0 ? '#1d2440' : '#f2f2f2';
    ctx.fillRect(bx - PITCH.w / 8 + 2, PITCH.y + PITCH.h + 2, PITCH.w / 4 - 4, 14);
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#1d2440';
    ctx.fillText(topBoards[(i + 2) % 4].text, bx, PITCH.y + PITCH.h + 9);
  }
}

function drawPitch(ctx) {
  // Mowed stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  // Markings.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, MID_Y, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, MID_Y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, goal areas and spots, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + dir * 150), MID_Y - 130, 150, 260);
    ctx.strokeRect(Math.min(gx, gx + dir * 68), MID_Y - 82, 68, 164);
    ctx.beginPath();
    ctx.arc(gx + dir * 108, MID_Y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx, PITCH.y, 14, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(gx, PITCH.y + PITCH.h, 14, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
    ctx.stroke();
  }
}

function drawGoals(ctx, netBulge) {
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1;
    const bulge = netBulge * 10;
    // Net: a mesh box behind the goal line.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    const nx = side === 0 ? gx - GOAL_DEPTH - bulge : gx;
    ctx.fillRect(nx, MID_Y - GOAL_MOUTH / 2, GOAL_DEPTH + bulge, GOAL_MOUTH);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const lx = nx + ((GOAL_DEPTH + bulge) * i) / 5;
      ctx.beginPath();
      ctx.moveTo(lx, MID_Y - GOAL_MOUTH / 2);
      ctx.lineTo(lx, MID_Y + GOAL_MOUTH / 2);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      const ly = MID_Y - GOAL_MOUTH / 2 + (GOAL_MOUTH * i) / 8;
      ctx.beginPath();
      ctx.moveTo(nx, ly);
      ctx.lineTo(nx + GOAL_DEPTH + bulge, ly);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 3, MID_Y - GOAL_MOUTH / 2 - 3, 6, 6);
    ctx.fillRect(gx - 3, MID_Y + GOAL_MOUTH / 2 - 3, 6, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(gx - 2, MID_Y - GOAL_MOUTH / 2, 4, GOAL_MOUTH);
  }
}

function drawPlayer(ctx, p, match, t) {
  const team = TEAMS[p.team];
  const isControlled = match.controlled === p;
  const jump = p.celebrate > 0 ? -Math.abs(Math.sin(t * 10)) * 5 : 0;
  const cx = p.x;
  const cy = p.y + jump;

  // Shadow on the turf.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 10, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Diving keeper stretches sideways.
  if (p.dive !== 0) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.dive * 0.5);
    ctx.fillStyle = team.keeper;
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.dark;
    ctx.beginPath();
    ctx.arc(10 * p.dive, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Controlled-player ring + stamina arc under the boots.
  if (isControlled) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 19, 0, Math.PI * 2);
    ctx.stroke();
    const frac = p.stamina / 100;
    ctx.strokeStyle = frac > 0.5 ? '#5aff8a' : frac > 0.25 ? '#ffd94a' : '#ff5a5a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 23, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  }

  // Body: shoulders first, then the shirt circle, then the number.
  const px = Math.cos(p.face);
  const py = Math.sin(p.face);
  const sx = -py;
  const sy = px;
  ctx.fillStyle = team.trim;
  ctx.beginPath();
  ctx.arc(cx + sx * 9, cy + sy * 9, 5, 0, Math.PI * 2);
  ctx.arc(cx - sx * 9, cy - sy * 9, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.isKeeper ? team.keeper : team.primary;
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx + px * 10, cy + py * 10);
  ctx.lineTo(cx + px * 17, cy + py * 17);
  ctx.stroke();
  // Keeper gloves.
  if (p.isKeeper) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + px * 16 + sx * 6, cy + py * 16 + sy * 6, 3.5, 0, Math.PI * 2);
    ctx.arc(cx + px * 16 - sx * 6, cy + py * 16 - sy * 6, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Celebration arms.
  if (p.celebrate > 0) {
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + sx * 8, cy + sy * 8 - 6);
    ctx.lineTo(cx + sx * 12, cy + sy * 12 - 20);
    ctx.moveTo(cx - sx * 8, cy - sy * 8 - 6);
    ctx.lineTo(cx - sx * 12, cy - sy * 12 - 20);
    ctx.stroke();
  }
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), cx, cy + 0.5);
}

function drawBall(ctx, ball) {
  // Trail arcs behind a fast ball.
  for (const s of ball.trail) {
    ctx.fillStyle = `rgba(255,255,255,${0.28 * s.life})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y - s.z, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ground shadow: shrinks and fades as the ball rises.
  const shadowScale = clamp(1 - ball.z / 260, 0.35, 1);
  ctx.fillStyle = `rgba(0,0,0,${0.35 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, 9 * shadowScale + 2, 4 * shadowScale + 1, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself, lifted off the turf by z and growing slightly.
  const r = 7 + ball.z * 0.012;
  const bx = ball.drawX;
  const by = ball.drawY;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#222';
  for (let i = 0; i < 5; i++) {
    const a = ball.spin + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(bx + Math.cos(a) * r * 0.55, by + Math.sin(a) * r * 0.55, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCharge(ctx, match) {
  const p = match.controlled;
  if (!match.charge) return;
  const power = clamp(match.charge.t / 0.85, 0, 1);
  // Aim line toward the goal the player attacks.
  const goal = { x: TEAMS[p.team].attacks > 0 ? PITCH.x + PITCH.w : PITCH.x, y: MID_Y };
  ctx.strokeStyle = 'rgba(255,217,74,0.55)';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(goal.x, goal.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ffd94a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 24, -Math.PI / 2, -Math.PI / 2 + power * Math.PI * 2);
  ctx.stroke();
  // Pass target: a bouncing marker over the best teammate.
  const target = match.bestPassTarget(p, null);
  if (target) {
    const bob = Math.sin(match.time * 8) * 3;
    ctx.fillStyle = '#ffd94a';
    ctx.beginPath();
    ctx.moveTo(target.x, target.y - 26 + bob);
    ctx.lineTo(target.x - 7, target.y - 36 + bob);
    ctx.lineTo(target.x + 7, target.y - 36 + bob);
    ctx.closePath();
    ctx.fill();
  }
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function drawScorebug(ctx, match) {
  const w = 430;
  const h = 46;
  const x = W / 2 - w / 2;
  const y = 16;
  ctx.fillStyle = 'rgba(10,14,34,0.92)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TEAMS[0].primary;
  ctx.fillRect(x + 8, y + 8, 64, h - 16);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('GAR', x + 40, y + h / 2 + 1);
  ctx.fillStyle = TEAMS[1].primary;
  ctx.fillRect(x + w - 72, y + 8, 64, h - 16);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('KOM', x + w - 40, y + h / 2 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${match.score[0]}  -  ${match.score[1]}`, x + w / 2 - 34, y + h / 2 + 1);
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(formatClock(match.clock), x + w / 2 + 96, y + h / 2 + 1);
  // Sublabel on its own dark pill so it stays legible over the crowd.
  ctx.font = 'bold 11px system-ui, sans-serif';
  const sub = 'KAMPUNG KICKOFF  ·  2:00';
  const subW = ctx.measureText(sub).width + 22;
  ctx.fillStyle = 'rgba(10,14,34,0.85)';
  roundRect(ctx, W / 2 - subW / 2, y + h + 5, subW, 19, 9);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(sub, W / 2, y + h + 15);
}

function drawConfetti(ctx, match) {
  for (const c of match.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, match) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of match.floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillStyle = f.color;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    ctx.fillText(f.text, f.x, f.y - (2.4 - f.life) * 12);
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, match) {
  ctx.fillStyle = 'rgba(6,10,28,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 18;
  ctx.fillText('KAMPUNG KICKOFF', W / 2, 210);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('5 v 5 arcade soccer  ·  Garuda Muda vs Komodo FC', W / 2, 262);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — move        Z or click — pass        hold X / Space — shoot', W / 2, 330);
  ctx.fillText('Shift — sprint (stamina)        C — slide tackle        Q — switch player', W / 2, 360);
  ctx.fillText('First to the whistle at 2:00 wins. Press ENTER or click to kick off.', W / 2, 410);
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('▶  KICK OFF', W / 2, 470);
}

function drawFulltime(ctx, match) {
  ctx.fillStyle = 'rgba(6,10,28,0.45)';
  ctx.fillRect(0, 0, W, H);
  const w = 620;
  const h = 420;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  ctx.fillStyle = 'rgba(12,16,38,0.92)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffd94a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('FULL TIME', W / 2, y + 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(`GARUDA MUDA  ${match.score[0]}  –  ${match.score[1]}  KOMODO FC`, W / 2, y + 100);
  const winner =
    match.score[0] > match.score[1]
      ? 'Garuda Muda take the kampung derby!'
      : match.score[1] > match.score[0]
        ? 'Komodo FC take the kampung derby!'
        : 'Honours even in the kampung derby.';
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(winner, W / 2, y + 140);
  // Stats table: translucent card over the final pitch.
  const rows = [
    ['Shots', match.stats[0].shots, match.stats[1].shots],
    ['Shots on target', match.stats[0].onTarget, match.stats[1].onTarget],
    ['Passes', `${match.stats[0].completed}/${match.stats[0].passes}`, `${match.stats[1].completed}/${match.stats[1].passes}`],
    [
      'Possession',
      `${Math.round((match.stats[0].possession / Math.max(1, match.stats[0].possession + match.stats[1].possession)) * 100)}%`,
      `${Math.round((match.stats[1].possession / Math.max(1, match.stats[0].possession + match.stats[1].possession)) * 100)}%`,
    ],
    ['Tackles', match.stats[0].tackles, match.stats[1].tackles],
  ];
  ctx.font = '17px system-ui, sans-serif';
  let ry = y + 190;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('GAR', W / 2 - 190, ry - 26);
  ctx.fillText('KOM', W / 2 + 190, ry - 26);
  for (const [label, a, b] of rows) {
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, W / 2, ry);
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(String(a), W / 2 - 190, ry);
    ctx.fillText(String(b), W / 2 + 190, ry);
    ctx.font = '17px system-ui, sans-serif';
    ry += 32;
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Press R to play again', W / 2, y + h - 30);
}

function drawGoalBanner(ctx, match) {
  const pulse = 1 + Math.sin(match.time * 6) * 0.04;
  ctx.save();
  ctx.translate(W / 2, 300);
  ctx.scale(pulse, pulse);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.fillStyle = '#ffd94a';
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 24;
  ctx.fillText('GOAL!', 0, 0);
  ctx.restore();
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  const scorer = match.scorer ? `No. ${match.scorer.number} finds the net!` : 'A finish under the lights!';
  ctx.fillText(scorer, W / 2, 398);
}

// Floodlight glow + vignette over the whole scene.
function drawLights(ctx) {
  for (const [lx, ly] of [[0, 0], [W, 0]]) {
    const g = ctx.createRadialGradient(lx, ly, 40, lx, ly, 520);
    g.addColorStop(0, 'rgba(255,244,200,0.16)');
    g.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.85);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

// Main entry: draw the world (camera) then the screen-space HUD.
export function render(ctx, match, camera, t) {
  // Night sky behind the stadium.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0a0e24');
  sky.addColorStop(1, '#131a3a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-(W / 2 + camera.ox), -(H / 2 + camera.oy));
  drawStands(ctx, t, match.excitement);
  drawPitch(ctx);
  drawGoals(ctx, match.netBulge);
  // Players, ball on top; charge cues above the players.
  for (const p of match.players) drawPlayer(ctx, p, match, t);
  drawBall(ctx, match.ball);
  drawCharge(ctx, match);
  drawConfetti(ctx, match);
  ctx.restore();

  drawLights(ctx);
  drawScorebug(ctx, match);
  drawFloaters(ctx, match);
  if (match.state === 'goal') drawGoalBanner(ctx, match);
  if (match.state === 'title') drawTitle(ctx, match);
  if (match.state === 'fulltime') drawFulltime(ctx, match);
  if (match.paused && match.state === 'play') {
    ctx.fillStyle = 'rgba(6,10,28,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED — press P to resume', W / 2, H / 2);
  }
  // Controls hint along the bottom stand.
  if (match.state === 'play') {
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD move  ·  Z / click pass  ·  hold X shoot  ·  Shift sprint  ·  C tackle  ·  Q switch  ·  P pause', W / 2, H - 12);
  }
}

export { formatClock };
