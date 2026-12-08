// config.js — every tunable number for Kampung Kickoff in one place.
// Canvas is 1280x720; the pitch sits inside a night stadium with stands
// on all four sides. Teams attack opposite goals.
export const W = 1280;
export const H = 720;

// Pitch rectangle (canvas pixels).
export const PITCH = { x: 96, y: 118, w: 1088, h: 484 };
export const GOAL_MOUTH = 150; // goal mouth height, centred on pitch midline
export const GOAL_DEPTH = 20; // how far the net sticks out past the goal line

// Match length in seconds (2:00 on the clock).
export const MATCH_SECONDS = 120;

// Player tuning.
export const PLAYER_R = 13;
export const WALK_SPEED = 215; // px/s
export const SPRINT_MULT = 1.38;
export const ACCEL = 1400;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 24; // per second while sprinting
export const STAMINA_REGEN = 13; // per second while not sprinting
export const TACKLE_RANGE = 26;
export const TACKLE_COOLDOWN = 0.9;

// Ball tuning.
export const BALL_R = 7;
export const BALL_FRICTION = 1.15; // ground drag per second
export const BALL_AIR_DRAG = 0.25;
export const BALL_GRAVITY = 1500; // px/s^2 on the z axis
export const BALL_BOUNCE = 0.45;
export const PASS_SPEED = 560;
export const SHOT_BASE = 520;
export const SHOT_CHARGE = 520;
export const SHOT_CHARGE_TIME = 0.85; // seconds of holding to reach full power

// Teams: Garuda Muda (crimson) attacks right, Komodo FC (navy) attacks left.
export const TEAMS = [
  {
    name: 'Garuda Muda',
    tag: 'GAR',
    primary: '#d21f3c',
    dark: '#7d0f22',
    trim: '#ffffff',
    keeper: '#f5c518',
    attacks: 1, // +1 = attacks the right-hand goal
    home: true,
  },
  {
    name: 'Komodo FC',
    tag: 'KOM',
    primary: '#1f3a93',
    dark: '#12275e',
    trim: '#9fd8ff',
    keeper: '#37e08b',
    attacks: -1,
    home: false,
  },
];

// Formation anchors, in pitch fractions (x along attack direction 0..1,
// y across the pitch 0..1). Index 0 is the goalkeeper.
export const FORMATION = [
  { x: 0.04, y: 0.5, role: 'GK' },
  { x: 0.26, y: 0.22, role: 'DF' },
  { x: 0.26, y: 0.78, role: 'DF' },
  { x: 0.58, y: 0.32, role: 'FW' },
  { x: 0.58, y: 0.68, role: 'FW' },
];

// Numbers printed on the shirts.
export const NUMBERS = [1, 4, 5, 9, 10];

// Crowd: seeded dots in the stands, drawn once per render from this seed.
export const CROWD_SEED = 20261207;
