import { sfx } from '../sound.js';

export function mountHyperStriker(canvas, { onScore, onGameOver, onStatus }) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const GOAL_H = 180;
  const GOAL_TOP = (H - GOAL_H) / 2;
  const WIN_GOALS = 5;

  let p1, ai, puck, pScore, aiScore, mouseTarget, dead, rafId, lastTime;
  const keys = new Set();

  function serve(dir = 1) {
    puck = { x: W / 2, y: H / 2, vx: dir * 320, vy: (Math.random() - 0.5) * 220, r: 16 };
  }

  function reset() {
    dead = false;
    pScore = 0;
    aiScore = 0;
    p1 = { x: 130, y: H / 2, vx: 0, vy: 0, r: 28 };
    ai = { x: W - 130, y: H / 2, vx: 0, vy: 0, r: 28 };
    mouseTarget = null;
    serve(1);
    onScore(0);
    onStatus('Move Mouse or WASD / Arrows to Strike · First to 5 Goals Wins');
  }

  function collidePaddle(pad) {
    const dx = puck.x - pad.x;
    const dy = puck.y - pad.y;
    const dist = Math.hypot(dx, dy);
    const minDist = puck.r + pad.r;
    if (dist < minDist && dist > 0.01) {
      const nx = dx / dist;
      const ny = dy / dist;
      puck.x = pad.x + nx * (minDist + 1);
      puck.y = pad.y + ny * (minDist + 1);
      const speed = Math.min(780, Math.max(420, Math.hypot(puck.vx, puck.vy) * 1.08 + Math.hypot(pad.vx, pad.vy) * 0.45));
      puck.vx = nx * speed + pad.vx * 0.28;
      puck.vy = ny * speed + pad.vy * 0.28;
      sfx.click();
    }
  }

  function update(dt) {
    if (dead) return;

    // Player paddle
    const prevX = p1.x, prevY = p1.y;
    const kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const ky = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);

    if (kx !== 0 || ky !== 0) {
      mouseTarget = null;
      p1.x += kx * 520 * dt;
      p1.y += ky * 520 * dt;
    } else if (mouseTarget) {
      p1.x += (mouseTarget.x - p1.x) * Math.min(1, dt * 18);
      p1.y += (mouseTarget.y - p1.y) * Math.min(1, dt * 18);
    }

    p1.x = Math.max(p1.r + 12, Math.min(W / 2 - p1.r - 4, p1.x));
    p1.y = Math.max(p1.r + 12, Math.min(H - p1.r - 12, p1.y));
    p1.vx = (p1.x - prevX) / Math.max(0.001, dt);
    p1.vy = (p1.y - prevY) / Math.max(0.001, dt);

    // Adaptive AI paddle
    const prevAiX = ai.x, prevAiY = ai.y;
    const targetX = puck.x > W * 0.46 ? Math.min(W - 60, Math.max(W / 2 + 45, puck.x + 28)) : W - 120;
    const targetY = puck.y;
    ai.x += Math.max(-360 * dt, Math.min(360 * dt, targetX - ai.x));
    ai.y += Math.max(-390 * dt, Math.min(390 * dt, targetY - ai.y));
    ai.y = Math.max(ai.r + 12, Math.min(H - ai.r - 12, ai.y));
    ai.vx = (ai.x - prevAiX) / Math.max(0.001, dt);
    ai.vy = (ai.y - prevAiY) / Math.max(0.001, dt);

    // Puck physics
    puck.x += puck.vx * dt;
    puck.y += puck.vy * dt;
    puck.vx *= Math.pow(0.96, dt * 60);
    puck.vy *= Math.pow(0.96, dt * 60);

    if (puck.y < puck.r + 10) { puck.y = puck.r + 10; puck.vy = Math.abs(puck.vy); sfx.click(); }
    if (puck.y > H - puck.r - 10) { puck.y = H - puck.r - 10; puck.vy = -Math.abs(puck.vy); sfx.click(); }

    const inGoalY = puck.y > GOAL_TOP && puck.y < GOAL_TOP + GOAL_H;

    if (puck.x < puck.r + 10) {
      if (inGoalY) {
        aiScore++;
        sfx.crash();
        if (aiScore >= WIN_GOALS) {
          dead = true;
          sfx.gameOver();
          onGameOver({ title: 'AI WINS MATCH', subtitle: `Final score: You ${pScore} — ${aiScore} AI.`, score: pScore * 200 });
        } else {
          serve(1);
        }
        return;
      }
      puck.x = puck.r + 10;
      puck.vx = Math.abs(puck.vx);
      sfx.click();
    }

    if (puck.x > W - puck.r - 10) {
      if (inGoalY) {
        pScore++;
        sfx.goal();
        onScore(pScore * 200);
        if (pScore >= WIN_GOALS) {
          dead = true;
          onGameOver({ title: 'VICTORY!', subtitle: `You beat the Arena AI ${pScore} — ${aiScore}!`, score: pScore * 200 });
        } else {
          serve(-1);
        }
        return;
      }
      puck.x = W - puck.r - 10;
      puck.vx = -Math.abs(puck.vx);
      sfx.click();
    }

    collidePaddle(p1);
    collidePaddle(ai);
  }

  function render() {
    ctx.fillStyle = '#0e131b';
    ctx.fillRect(0, 0, W, H);

    // Rink markings
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    ctx.beginPath();
    ctx.moveTo(W / 2, 10);
    ctx.lineTo(W / 2, H - 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 74, 0, Math.PI * 2);
    ctx.stroke();

    // Goals
    ctx.fillStyle = 'rgba(255, 77, 46, 0.25)';
    ctx.fillRect(4, GOAL_TOP, 10, GOAL_H);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.fillRect(W - 14, GOAL_TOP, 10, GOAL_H);

    // Big scoreboard
    ctx.font = '700 44px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 77, 46, 0.45)';
    ctx.fillText(String(pScore), W / 2 - 70, 68);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.fillText(String(aiScore), W / 2 + 70, 68);

    // Paddles
    const drawPad = (pad, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, pad.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0c0e11';
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, pad.r * 0.48, 0, Math.PI * 2);
      ctx.fill();
    };
    drawPad(p1, '#ff4d2e');
    drawPad(ai, '#38bdf8');

    // Puck
    ctx.fillStyle = '#f5b82e';
    ctx.beginPath();
    ctx.arc(puck.x, puck.y, puck.r, 0, Math.PI * 2);
    ctx.fill();
  }

  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.05, (ts - lastTime) / 1000);
    lastTime = ts;
    update(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  const onMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseTarget = {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };
  const onDown = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
  };
  const onUp = (e) => keys.delete(e.code);

  canvas.addEventListener('mousemove', onMove);
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  reset();
  rafId = requestAnimationFrame(loop);

  return {
    restart: reset,
    destroy() {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('mousemove', onMove);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    },
  };
}
