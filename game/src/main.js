// main.js — boots Kampung Kickoff: the loop, the camera, the title /
// pause / restart keys, and the deterministic ?shot= staging used for
// screenshots. In shot mode the scene is frozen so every screenshot is
// the same render every time.
import { W, H, PITCH } from './config.js';
import { clamp } from './random.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Match } from './match.js';
import { render } from './render.js';
import { stageShot, SHOT_NAMES } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;

const sounds = new SoundBank();
const input = new Input(canvas);
const match = new Match(sounds);

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const shotSeed = Number.parseInt(params.get('seed') || '1', 10) || 1;
const shotMode = shotName && SHOT_NAMES.includes(shotName);
let shotCamera = { ox: 0, oy: 0, zoom: 1 };

if (shotMode) {
  shotCamera = stageShot(match, shotName, shotSeed);
}

// The camera drifts a few pixels toward the ball so the frame feels
// alive, but never enough to crop a goal out of the broadcast frame.
function liveCamera() {
  const ox = clamp((match.ball.x - W / 2) * 0.05, -22, 22);
  const oy = clamp((match.ball.y - H / 2) * 0.05, -14, 14);
  return { ox, oy, zoom: 1 };
}

let last = performance.now();
let t = 0;

function frame(now) {
  const dt = Math.min((now - last) / 1000, 1 / 30);
  last = now;
  t += dt;

  if (!shotMode) {
    // Title screen: any key or click kicks off.
    if (match.state === 'title') {
      if (input.pressed.size > 0 || input.mouse.clicked) {
        match.startMatch();
        sounds.click();
      }
    } else if (match.state === 'fulltime') {
      if (input.hit('KeyR', 'Enter')) match.restart();
    } else if (input.hit('KeyP')) {
      match.paused = !match.paused;
    } else if (input.hit('KeyR')) {
      match.restart();
    }
    if (input.down('KeyM')) {
      sounds.muted = !sounds.muted;
    }
    match.update(dt, input);
  }

  const camera = shotMode ? shotCamera : liveCamera();
  // In shot mode the clock is frozen so the crowd bob uses a fixed beat.
  render(ctx, match, camera, shotMode ? 1.35 : t);
  input.endFrame();
  requestAnimationFrame(frame);
}

// First gesture unlocks audio (browsers require it).
window.addEventListener('pointerdown', () => sounds.ensure(), { once: true });
window.addEventListener('keydown', () => sounds.ensure(), { once: true });

requestAnimationFrame(frame);

// Debug handle for play-tests: read the match state from the console.
window.__kickoff = {
  match,
  snapshot: () => match.snapshot(),
  shot: shotName,
};
