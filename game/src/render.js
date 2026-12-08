// The renderer: one canvas, one fixed 1280x720 logical pitch, scaled to the window. It paints
// the striped pitch and its lines, both teams, the ball, the scoreboard and clock, and the four
// screens: title, play, paused and full time. The goal banner is drawn over play.

import { BALL, FIELD, GOAL, MATCH_SECONDS, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PITCH_LEFT = PITCH.x;
const PITCH_RIGHT = PITCH.x + PITCH.width;
const PITCH_TOP = PITCH.y;
const PITCH_BOTTOM = PITCH.y + PITCH.height;
const CENTRE_X = PITCH.x + PITCH.width / 2;
const CENTRE_Y = PITCH.y + PITCH.height / 2;
const MOUTH_TOP = CENTRE_Y - GOAL.mouth / 2;
const MOUTH_BOTTOM = CENTRE_Y + GOAL.mouth / 2;

function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const scale = Math.min(canvas.clientWidth / FIELD.width, canvas.clientHeight / FIELD.height);
    canvas.width = Math.round(FIELD.width * scale * window.devicePixelRatio);
    canvas.height = Math.round(FIELD.height * scale * window.devicePixelRatio);
    ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  }

  function drawPitch() {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mow stripes across the pitch.
    const stripes = 10;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      ctx.fillRect(PITCH_LEFT + (i * PITCH.width) / stripes, PITCH_TOP, PITCH.width / stripes, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH_LEFT, PITCH_TOP, PITCH.width, PITCH.height);
    // Halfway line, centre circle and spot.
    ctx.beginPath();
    ctx.moveTo(CENTRE_X, PITCH_TOP);
    ctx.lineTo(CENTRE_X, PITCH_BOTTOM);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [-1, 1]) {
      const x = side === -1 ? PITCH_LEFT : PITCH_RIGHT - 190;
      ctx.strokeRect(x, CENTRE_Y - 170, 190, 340);
      const gx = side === -1 ? PITCH_LEFT : PITCH_RIGHT - 80;
      ctx.strokeRect(gx, CENTRE_Y - 95, 80, 190);
      // Corner arcs.
      const cx = side === -1 ? PITCH_LEFT : PITCH_RIGHT;
      for (const cy of [PITCH_TOP, PITCH_BOTTOM]) {
        ctx.beginPath();
        ctx.arc(cx, cy, 22, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Goals: a white frame and a net behind each mouth.
    for (const side of [-1, 1]) {
      const gx = side === -1 ? PITCH_LEFT - GOAL.depth : PITCH_RIGHT;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(gx, MOUTH_TOP, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx, MOUTH_TOP + (i * GOAL.mouth) / 4);
        ctx.lineTo(gx + GOAL.depth, MOUTH_TOP + (i * GOAL.mouth) / 4);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(side === -1 ? PITCH_LEFT : PITCH_RIGHT, MOUTH_TOP);
      ctx.lineTo(side === -1 ? PITCH_LEFT : PITCH_RIGHT, MOUTH_BOTTOM);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side === -1 ? PITCH_LEFT : PITCH_RIGHT, MOUTH_TOP);
      ctx.lineTo(gx + (side === -1 ? 0 : GOAL.depth), MOUTH_TOP);
      ctx.moveTo(side === -1 ? PITCH_LEFT : PITCH_RIGHT, MOUTH_BOTTOM);
      ctx.lineTo(gx + (side === -1 ? 0 : GOAL.depth), MOUTH_BOTTOM);
      ctx.stroke();
    }
  }

  function drawPlayer(p, controlled) {
    const team = TEAMS[p.team];
    ctx.fillStyle = team.color;
    ctx.strokeStyle = controlled ? PALETTE.gold : team.dark;
    ctx.lineWidth = controlled ? 4 : 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 1);
    if (controlled) {
      // A gold ring and a marker above the player you control.
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 18);
      ctx.lineTo(p.x - 7, p.y - PLAYER.radius - 28);
      ctx.lineTo(p.x + 7, p.y - PLAYER.radius - 28);
      ctx.closePath();
      ctx.fill();
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText('YOU', p.x, p.y - PLAYER.radius - 36);
    }
  }

  function drawBall(ball) {
    ctx.fillStyle = PALETTE.ball;
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHud(state) {
    // Scoreboard panel across the top.
    ctx.fillStyle = PALETTE.panel;
    const panelW = 460;
    ctx.fillRect((FIELD.width - panelW) / 2, 12, panelW, 46);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect((FIELD.width - panelW) / 2, 12, panelW, 46);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS.home.color;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('AZURE', FIELD.width / 2 - 165, 36);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${state.scoreHome} — ${state.scoreAway}`, FIELD.width / 2, 36);
    ctx.fillStyle = TEAMS.away.color;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('CRIMSON', FIELD.width / 2 + 165, 36);
    // Clock sits under the score, centred in the gap between panel and pitch.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`2:00 MATCH · ${clockText(state.timeLeft)} LEFT`, FIELD.width / 2, 70);
    // Controls hint along the bottom.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD move · Space shoot · Click to aim a shot · P pause', FIELD.width / 2, FIELD.height - 16);
  }

  function drawBanner(text, subtext) {
    ctx.fillStyle = 'rgba(10, 20, 14, 0.72)';
    ctx.fillRect(0, CENTRE_Y - 78, FIELD.width, 156);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, FIELD.width / 2, CENTRE_Y - 22);
    if (subtext) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = '22px system-ui, sans-serif';
      ctx.fillText(subtext, FIELD.width / 2, CENTRE_Y + 34);
    }
  }

  function draw(state, screen, best) {
    fit();
    drawPitch();
    for (const p of state.players) drawPlayer(p, screen === SCREEN_PLAY && state.players.indexOf(p) === state.controlled);
    drawBall(state.ball);
    drawHud(state);

    if (state.goalBanner > 0 && screen === SCREEN_PLAY) {
      drawBanner('GOAL!', state.goalText);
    } else if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(10, 20, 14, 0.66)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 84px system-ui, sans-serif';
      ctx.fillText('STRIKER CUP', FIELD.width / 2, 250);
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.fillText('5-a-side soccer · 2-minute matches', FIELD.width / 2, 312);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '21px system-ui, sans-serif';
      ctx.fillText('You are Azure, in blue, attacking right. First whistle wins the crowd.', FIELD.width / 2, 356);
      ctx.fillText('Press Space or click to kick off', FIELD.width / 2, 396);
      if (best > 0) {
        ctx.fillStyle = PALETTE.muted;
        ctx.font = '17px system-ui, sans-serif';
        ctx.fillText(`Most goals in a match: ${best}`, FIELD.width / 2, 436);
      }
    } else if (screen === SCREEN_PAUSED) {
      drawBanner('PAUSED', 'Press P or Space to keep playing');
    } else if (screen === SCREEN_OVER) {
      const won = state.scoreHome > state.scoreAway;
      const drawn = state.scoreHome === state.scoreAway;
      ctx.fillStyle = 'rgba(10, 20, 14, 0.72)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 72px system-ui, sans-serif';
      ctx.fillText('FULL TIME', FIELD.width / 2, 250);
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.fillText(`AZURE ${state.scoreHome} — ${state.scoreAway} CRIMSON`, FIELD.width / 2, 330);
      ctx.fillStyle = won ? PALETTE.gold : PALETTE.muted;
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillText(drawn ? 'A hard-fought draw.' : won ? 'Azure win the cup!' : 'Crimson take it this time.', FIELD.width / 2, 392);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '21px system-ui, sans-serif';
      ctx.fillText('Press Space or click to play again', FIELD.width / 2, 446);
      if (best > 0) {
        ctx.fillStyle = PALETTE.muted;
        ctx.font = '17px system-ui, sans-serif';
        ctx.fillText(`Most goals in a match: ${best}`, FIELD.width / 2, 486);
      }
    }
  }

  return { draw };
}
