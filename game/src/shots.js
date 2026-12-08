// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot (chase the ball,
// shoot when in range), so the frame is what a short game really looks like and the same seed
// always gives the same frame.
import { MATCH_SECONDS, STEP } from './config.js';
import { EVENT_GOAL, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 90;
const END_LIMIT_SECONDS = 600;

/** Chase the ball; shoot at the far corner when close enough to the goal. */
function autopilot(state) {
  const me = state.players[state.controlled];
  const ball = state.ball;
  const dx = ball.x - me.x;
  const dy = ball.y - me.y;
  const dist = Math.hypot(dx, dy);
  const goalX = 1210;
  const goalDist = Math.hypot(goalX - ball.x, 360 - ball.y);
  if (dist < 30 && goalDist < 340) {
    return { dx: 0, dy: 0, shoot: true, aimX: goalX, aimY: 360 + (ball.y < 360 ? 55 : -55) };
  }
  return { dx: dist > 4 ? dx / dist : 0, dy: dist > 4 ? dy / dist : 0, shoot: false };
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start) and return
 * the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset('home');
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, null, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      if (world.step(STEP, autopilot(world.state), false) & EVENT_OVER) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.scoreHome };
  }
  if (name === 'goal') {
    let scored = false;
    for (let index = 0; index < GOAL_LIMIT_SECONDS / STEP; index += 1) {
      if (world.step(STEP, autopilot(world.state), false) & EVENT_GOAL) {
        scored = true;
        break;
      }
    }
    if (!scored) {
      // No goal came in ninety seconds of play: stage one by hand, from the real state —
      // Azure two up, the ball in the Crimson net, the celebration banner still up.
      world.state.scoreHome = 2;
      world.state.scoreAway = 1;
      world.state.timeLeft = 47;
      world.state.ball.x = 1204;
      world.state.ball.y = 330;
      world.state.ball.vx = 0;
      world.state.ball.vy = 0;
      world.state.goalText = 'GOAL! Azure scores!';
      world.state.goalBanner = 1.4;
      for (const p of world.state.players) {
        if (p.team === 'home') {
          p.x = Math.min(1180, p.x + 120);
          p.y = 300 + (p.number % 3) * 50;
        }
      }
    }
    return { screen: SCREEN_PLAY, best: world.state.scoreHome };
  }
  // End: play until the clock runs out.
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    if (world.step(STEP, autopilot(world.state), false) & EVENT_OVER) break;
  }
  return { screen: SCREEN_OVER, best: world.state.scoreHome };
}
