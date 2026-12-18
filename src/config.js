export const WORLD_W = 1600;
export const WORLD_H = 960;

export const PLAYER_RADIUS = 20;
export const FLAG_RADIUS = 22;
export const PICKUP_RADIUS = 18;
export const MAX_SCORE = 3;
export const MATCH_SECONDS = 180;

export const PLAYER_SPEED = 270;
export const DASH_SPEED = 690;
export const DASH_DURATION = 0.16;
export const DASH_COOLDOWN = 2.2;
export const FIRE_COOLDOWN = 0.24;
export const BOOST_FIRE_MULT = 0.55;
export const BOOST_SPEED_MULT = 1.24;
export const BOOST_DURATION = 7.0;
export const RESPAWN_SECONDS = 2.4;
export const INVULN_SECONDS = 1.2;
export const PULSE_SPEED = 680;
export const PULSE_RANGE = 560;
export const PULSE_DAMAGE = 34;
export const FLAG_RETURN_SECONDS = 14;
export const OLLAMA_INTERVAL_MS = 3800;

export const COLORS = {
  red: '#f43f5e',
  redLight: '#fda4af',
  redDark: '#881337',
  blue: '#38bdf8',
  blueLight: '#7dd3fc',
  blueDark: '#0c4a6e',
  gold: '#facc15',
  wall: '#1e293b',
  wallStroke: '#334155'
};

export const BASES = {
  red: { x: 150, y: WORLD_H / 2 },
  blue: { x: WORLD_W - 150, y: WORLD_H / 2 }
};

export const SPAWNS = {
  red: [
    { x: 110, y: WORLD_H / 2 - 120 },
    { x: 110, y: WORLD_H / 2 + 120 },
    { x: 240, y: WORLD_H / 2 - 180 },
    { x: 240, y: WORLD_H / 2 + 180 }
  ],
  blue: [
    { x: WORLD_W - 110, y: WORLD_H / 2 - 120 },
    { x: WORLD_W - 110, y: WORLD_H / 2 + 120 },
    { x: WORLD_W - 240, y: WORLD_H / 2 - 180 },
    { x: WORLD_W - 240, y: WORLD_H / 2 + 180 }
  ]
};

// Symmetric tactical cover blocks
export const OBSTACLES = [
  // Red & Blue forward shields
  { x: 330, y: 360, w: 38, h: 240 },
  { x: WORLD_W - 368, y: 360, w: 38, h: 240 },
  // Top & bottom flank pillars
  { x: 520, y: 150, w: 150, h: 42 },
  { x: WORLD_W - 670, y: 150, w: 150, h: 42 },
  { x: 520, y: WORLD_H - 192, w: 150, h: 42 },
  { x: WORLD_W - 670, y: WORLD_H - 192, w: 150, h: 42 },
  // Center split monoliths (leaves a crisp mid corridor for pickups)
  { x: WORLD_W / 2 - 28, y: 290, w: 56, h: 120 },
  { x: WORLD_W / 2 - 28, y: WORLD_H - 410, w: 56, h: 120 }
];

export const PICKUP_SPOTS = [
  { x: WORLD_W / 2, y: WORLD_H / 2 },
  { x: WORLD_W / 2, y: 95 },
  { x: WORLD_W / 2, y: WORLD_H - 95 }
];

export const BOT_NAMES = {
  red: ['Blaze', 'Cinder', 'Ember', 'Ruby'],
  blue: ['Cobalt', 'Frost', 'Nova', 'Pulse']
};
