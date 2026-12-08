// The soccer simulation: 5-a-side on a top-down pitch, one fixed 1/60 s step at a time.
// Home (Azure) attacks right, Away (Crimson) attacks left. The human controls the home player
// nearest the ball; every other player is driven by a simple role-based AI. A match lasts two
// minutes of playing time; a goal freezes play for a short celebration, then a kickoff.

import { BALL, FORMATION, GOAL, GOAL_FREEZE, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;

const PITCH_LEFT = PITCH.x;
const PITCH_RIGHT = PITCH.x + PITCH.width;
const PITCH_TOP = PITCH.y;
const PITCH_BOTTOM = PITCH.y + PITCH.height;
const CENTRE_Y = PITCH.y + PITCH.height / 2;
const MOUTH_TOP = CENTRE_Y - GOAL.mouth / 2;
const MOUTH_BOTTOM = CENTRE_Y + GOAL.mouth / 2;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a player of `team` stands at kickoff, from the formation fractions. */
function kickoffSpot(team, index) {
  const spot = FORMATION[index];
  const dir = TEAMS[team].attack;
  const x = dir === 1
    ? PITCH_LEFT + spot.x * PITCH.width
    : PITCH_RIGHT - spot.x * PITCH.width;
  return { x, y: PITCH_TOP + spot.y * PITCH.height };
}

export function createWorld(random) {
  const state = {
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0 },
    scoreHome: 0,
    scoreAway: 0,
    timeLeft: MATCH_SECONDS,
    goalBanner: 0,
    goalText: '',
    kickoffTeam: 'home',
    controlled: 3,
    kickTimer: 0,
  };
  let kickCooldown = 0;

  function reset(kickoffTeam) {
    state.players = [];
    for (const team of ['home', 'away']) {
      for (let index = 0; index < 5; index += 1) {
        const spot = kickoffSpot(team, index);
        state.players.push({
          team,
          role: FORMATION[index].role,
          number: index + 1,
          x: spot.x,
          y: spot.y,
          vx: 0,
          vy: 0,
          homeX: spot.x,
          homeY: spot.y,
        });
      }
    }
    state.ball.x = PITCH_LEFT + PITCH.width / 2;
    state.ball.y = CENTRE_Y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.timeLeft = MATCH_SECONDS;
    state.goalBanner = 0;
    state.goalText = '';
    state.kickoffTeam = kickoffTeam ?? 'home';
    state.kickTimer = 0;
    kickCooldown = 0;
    // The kicking-off forward stands on the ball.
    const kicker = state.players.find((p) => p.team === state.kickoffTeam && p.role === 'FWD');
    if (kicker) {
      kicker.x = state.ball.x + (TEAMS[state.kickoffTeam].attack === 1 ? -24 : 24);
      kicker.y = state.ball.y;
    }
    state.controlled = nearestHomePlayer();
  }

  /** Index into state.players of the home outfield player nearest the ball. */
  function nearestHomePlayer() {
    let best = 3;
    let bestDist = Infinity;
    for (let index = 0; index < state.players.length; index += 1) {
      const p = state.players[index];
      if (p.team !== 'home' || p.role === 'GK') continue;
      const d = distance(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = index;
      }
    }
    return best;
  }

  function nearestPlayerOf(team) {
    let best = null;
    let bestDist = Infinity;
    for (const p of state.players) {
      if (p.team !== team) continue;
      const d = distance(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  /** The goal a team attacks: its centre and the x of its line. */
  function attackGoal(team) {
    const dir = TEAMS[team].attack;
    return { x: dir === 1 ? PITCH_RIGHT : PITCH_LEFT, y: CENTRE_Y, dir };
  }

  function moveToward(player, tx, ty, speed) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) return { x: 0, y: 0 };
    const s = Math.min(speed, (d / STEP) * 0.35);
    return { x: (dx / d) * s, y: (dy / d) * s };
  }

  /** One AI decision for a player: where it runs and whether it shoots. */
  function aiControl(player) {
    const goal = attackGoal(player.team);
    const ball = state.ball;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const myDist = distance(player.x, player.y, ball.x, ball.y);
    const chaser = nearestPlayerOf(player.team);
    const iHaveIt = chaser === player && myDist < 26 && ballSpeed < 260;
    const dir = TEAMS[player.team].attack;

    if (player.role === 'GK') {
      // Guard the mouth, tracking the ball; rush out when it is right on top of us.
      if (myDist < 200) return { ...moveToward(player, ball.x, ball.y, 260), shoot: false };
      const gx = dir === 1 ? PITCH_LEFT + 26 : PITCH_RIGHT - 26;
      const gy = clamp(CENTRE_Y + (ball.y - CENTRE_Y) * 0.65, MOUTH_TOP - 20, MOUTH_BOTTOM + 20);
      return { ...moveToward(player, gx, gy, 260), shoot: false };
    }

    if (iHaveIt) {
      const goalDist = distance(ball.x, ball.y, goal.x, goal.y);
      if (goalDist < 260) {
        // Shoot at a corner, but not every shot is on target: a seeded wobble, and about a
        // third of shots are aimed just outside the post, so keepers have something to save.
        const miss = random() < 0.3;
        const corner = (random() < 0.5 ? -1 : 1) * (GOAL.mouth / 2 - 24);
        const aimY = CENTRE_Y + corner + (miss ? (corner > 0 ? 55 : -55) : 0);
        return { dx: 0, dy: 0, shoot: true, aimX: goal.x, aimY };
      }
      // Dribble up the pitch, veering away from the nearest opponent.
      const foe = nearestPlayerOf(player.team === 'home' ? 'away' : 'home');
      const away = foe ? Math.atan2(player.y - foe.y, player.x - foe.x) : 0;
      const tx = player.x + dir * 160 + Math.cos(away) * 40;
      const ty = clamp(player.y + Math.sin(away) * 60, PITCH_TOP + 30, PITCH_BOTTOM - 30);
      return { ...moveToward(player, tx, ty, PLAYER.speed), shoot: false };
    }

    if (chaser === player) {
      // Press the ball, aiming a little ahead of it.
      const tx = ball.x + ball.vx * 0.22;
      const ty = ball.y + ball.vy * 0.22;
      return { ...moveToward(player, tx, ty, PLAYER.speed), shoot: false };
    }

    // Off the ball: hold a goal-side support spot, shifted toward the play.
    const shift = (ball.x - (PITCH_LEFT + PITCH.width / 2)) * 0.25;
    const tx = clamp(player.homeX + shift + dir * 30, PITCH_LEFT + 20, PITCH_RIGHT - 20);
    const ty = clamp(player.homeY + (ball.y - CENTRE_Y) * 0.2, PITCH_TOP + 20, PITCH_BOTTOM - 20);
    return { ...moveToward(player, tx, ty, PLAYER.speed * 0.85), shoot: false };
  }

  /** Steer `player` toward a wanted velocity, with acceleration smoothing. */
  function applyVelocity(player, wantX, wantY) {
    player.vx += (wantX - player.vx) * Math.min(1, PLAYER.accel * STEP);
    player.vy += (wantY - player.vy) * Math.min(1, PLAYER.accel * STEP);
    player.x += player.vx * STEP;
    player.y += player.vy * STEP;
    player.x = clamp(player.x, PITCH_LEFT + 6, PITCH_RIGHT - 6);
    player.y = clamp(player.y, PITCH_TOP + 6, PITCH_BOTTOM - 6);
  }

  function applyMove(player, vx, vy, speed) {
    const len = Math.hypot(vx, vy);
    const nx = len > 1 ? vx / len : vx;
    const ny = len > 1 ? vy / len : vy;
    applyVelocity(player, nx * speed, ny * speed);
  }

  function kickBall(player, aimX, aimY) {
    const dx = aimX - state.ball.x;
    const dy = aimY - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const spread = (random() - 0.5) * 0.14;
    const angle = Math.atan2(dy, dx) + spread;
    state.ball.vx = Math.cos(angle) * BALL.shotPower + player.vx * 0.3;
    state.ball.vy = Math.sin(angle) * BALL.shotPower + player.vy * 0.3;
    kickCooldown = BALL.kickCooldown;
  }

  function separatePlayers() {
    for (let i = 0; i < state.players.length; i += 1) {
      for (let j = i + 1; j < state.players.length; j += 1) {
        const a = state.players[i];
        const b = state.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  function stepBall() {
    const ball = state.ball;
    ball.x += ball.vx * STEP;
    ball.y += ball.vy * STEP;
    ball.vx *= BALL.damping;
    ball.vy *= BALL.damping;
    if (Math.hypot(ball.vx, ball.vy) < 4) {
      ball.vx = 0;
      ball.vy = 0;
    }
    // Top and bottom of the pitch: bounce.
    if (ball.y - BALL.radius < PITCH_TOP) {
      ball.y = PITCH_TOP + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.55;
    } else if (ball.y + BALL.radius > PITCH_BOTTOM) {
      ball.y = PITCH_BOTTOM - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }
    // End lines: a goal inside the mouth, a bounce outside it.
    if (ball.x - BALL.radius < PITCH_LEFT) {
      if (ball.y > MOUTH_TOP && ball.y < MOUTH_BOTTOM) return 'away';
      ball.x = PITCH_LEFT + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.55;
    } else if (ball.x + BALL.radius > PITCH_RIGHT) {
      if (ball.y > MOUTH_TOP && ball.y < MOUTH_BOTTOM) return 'home';
      ball.x = PITCH_RIGHT - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
    return null;
  }

  /** Who is dribbling the ball; kept across steps so a crowd does not juggle it. */
  let ballOwner = null;

  function collideBallWithPlayers() {
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 320) {
      // A struck ball can only be stopped by a keeper's parry.
      for (const p of state.players) {
        if (p.role !== 'GK') continue;
        const dx = ball.x - p.x;
        const dy = ball.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 0 && d < PLAYER.radius + BALL.radius + 6) {
          const dir = TEAMS[p.team].attack;
          ball.vx = dir * 420 + (dx / d) * 120;
          ball.vy = (dy / d) * 260 + (random() - 0.5) * 160;
        }
      }
      ballOwner = null;
      return;
    }
    // A slow ball is dribbled by its owner: it rides with them instead of being batted about.
    // Ownership only changes hands when another player is clearly closer, so a crowd cannot
    // juggle the ball between them.
    let nearest = null;
    let nearestDist = Infinity;
    for (const p of state.players) {
      const d = distance(p.x, p.y, ball.x, ball.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = p;
      }
    }
    if (ballOwner && distance(ballOwner.x, ballOwner.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 12) {
      nearest = ballOwner;
    } else if (nearestDist < PLAYER.radius + BALL.radius + 8) {
      ballOwner = nearest;
    } else {
      ballOwner = null;
    }
    for (const p of state.players) {
      const dx = ball.x - p.x;
      const dy = ball.y - p.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius + BALL.radius;
      if (d > 0 && d < min) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = p.x + nx * min;
        ball.y = p.y + ny * min;
        if (p === ballOwner) {
          const pv = Math.hypot(p.vx, p.vy);
          ball.vx = p.vx * 1.02 + nx * Math.max(0, 40 - pv * 0.1);
          ball.vy = p.vy * 1.02 + ny * Math.max(0, 40 - pv * 0.1);
        }
        // Anyone else just separates; they do not bat the ball around.
      }
    }
  }

  function celebrateGoal(scorer) {
    if (scorer === 'home') state.scoreHome += 1;
    else state.scoreAway += 1;
    state.goalText = scorer === 'home' ? 'GOAL! Azure scores!' : 'GOAL! Crimson scores!';
    state.goalBanner = GOAL_FREEZE;
    state.ball.vx = 0;
    state.ball.vy = 0;
  }

  function kickoffAfterGoal(scorer) {
    const conceding = scorer === 'home' ? 'away' : 'home';
    const keepHome = state.scoreHome;
    const keepAway = state.scoreAway;
    const keepTime = state.timeLeft;
    reset(conceding);
    state.scoreHome = keepHome;
    state.scoreAway = keepAway;
    state.timeLeft = keepTime;
  }

  /**
   * Advance one step. `control` drives the human's player ({dx, dy, shoot, aimX, aimY});
   * when `demo` is true the AI drives everyone (title-screen attract mode). Returns event flags.
   */
  function step(dt, control, demo) {
    if (kickCooldown > 0) kickCooldown -= dt;

    if (state.goalBanner > 0) {
      state.goalBanner -= dt;
      if (state.goalBanner <= 0) {
        state.goalBanner = 0;
        kickoffAfterGoal(state.goalText.includes('Azure') ? 'home' : 'away');
      }
      return 0;
    }

    // The human's player is whoever on Azure is nearest the ball; switch only when another
    // is clearly closer, so the ring does not flicker between two players.
    if (!demo) {
      const nearest = nearestHomePlayer();
      if (nearest !== state.controlled) {
        const cur = state.players[state.controlled];
        const alt = state.players[nearest];
        if (distance(alt.x, alt.y, state.ball.x, state.ball.y) + 40 < distance(cur.x, cur.y, state.ball.x, state.ball.y)) {
          state.controlled = nearest;
        }
      }
    }

    for (let index = 0; index < state.players.length; index += 1) {
      const p = state.players[index];
      let move;
      if (!demo && index === state.controlled) {
        move = control ?? { dx: 0, dy: 0, shoot: false };
        const speed = p.role === 'GK' ? PLAYER.keeperSpeed : PLAYER.speed;
        applyMove(p, move.dx, move.dy, speed);
        if (move.shoot && kickCooldown <= 0) {
          const d = distance(p.x, p.y, state.ball.x, state.ball.y);
          if (d < BALL.kickRange + 14) {
            const goal = attackGoal('home');
            const aimX = move.aimX ?? goal.x;
            const aimY = move.aimY ?? (CENTRE_Y + (random() < 0.5 ? -1 : 1) * 60);
            kickBall(p, aimX, aimY);
          }
        }
      } else {
        move = aiControl(p);
        applyVelocity(p, move.x, move.y);
        if (move.shoot && kickCooldown <= 0) {
          const d = distance(p.x, p.y, state.ball.x, state.ball.y);
          if (d < BALL.kickRange + 14) kickBall(p, move.aimX, move.aimY);
        }
      }
    }

    separatePlayers();
    collideBallWithPlayers();
    const scorer = stepBall();
    if (scorer) {
      celebrateGoal(scorer);
      return EVENT_GOAL;
    }

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      return EVENT_OVER;
    }
    return 0;
  }

  reset('home');
  return { state, reset, step };
}
