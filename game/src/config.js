// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle: goals sit on its left and right edges, centred vertically. */
export const PITCH = { x: 70, y: 80, width: 1140, height: 560 };

/** The goal mouth, centred on the pitch's middle line. */
export const GOAL = { mouth: 190, depth: 30 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts two minutes of playing time. */
export const MATCH_SECONDS = 120;

export const PLAYER = {
  radius: 16,
  speed: 265,
  keeperSpeed: 225,
  accel: 14,
};

export const BALL = {
  radius: 9,
  /** How much of the ball's speed survives one step (friction on the grass). */
  damping: 0.988,
  /** How fast the ball leaves a shot. */
  shotPower: 700,
  /** How far from the ball a player must be to kick it. */
  kickRange: 30,
  /** Seconds between two kicks by the same player. */
  kickCooldown: 0.3,
};

/** How long the GOAL banner freezes play, in seconds. */
export const GOAL_FREEZE = 2.0;

export const TEAMS = {
  home: { name: 'AZURE', short: 'AZU', color: '#3b82f6', dark: '#1d4ed8', attack: 1 },
  away: { name: 'CRIMSON', short: 'CRI', color: '#ef4444', dark: '#b91c1c', attack: -1 },
};

/** Five-a-side formations, as fractions of the pitch, from each team's own goal outwards. */
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DEF', x: 0.24, y: 0.26 },
  { role: 'DEF', x: 0.24, y: 0.74 },
  { role: 'MID', x: 0.46, y: 0.5 },
  { role: 'FWD', x: 0.62, y: 0.5 },
];

export const PALETTE = {
  backdrop: '#0d1f14',
  stripeA: '#2f9e44',
  stripeB: '#2b8f3e',
  line: 'rgba(255,255,255,0.85)',
  net: 'rgba(255,255,255,0.55)',
  panel: 'rgba(10, 20, 14, 0.82)',
  text: '#f4f7f4',
  muted: '#a8b8ac',
  gold: '#f2c94c',
  ball: '#ffffff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the most goals in one match is kept between visits (this browser only). */
export const BEST_KEY = 'striker-cup.best-goals';
