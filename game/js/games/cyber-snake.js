import { sfx } from '../sound.js';

export function mountCyberSnake(canvas, { onScore, onGameOver, onStatus }) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const CELL = 24;
  const COLS = Math.floor(W / CELL);
  const ROWS = Math.floor(H / CELL);

  let snake, dir, nextDir, food, bonusOrb, score, tickTimer, turbo, dead, rafId, lastTime;

  function randomFreeCell() {
    for (let tries = 0; tries < 200; tries++) {
      const x = 1 + Math.floor(Math.random() * (COLS - 2));
      const y = 1 + Math.floor(Math.random() * (ROWS - 2));
      if (!snake.some((s) => s.x === x && s.y === y)) return { x, y };
    }
    return { x: 5, y: 5 };
  }

  function reset() {
    dead = false;
    score = 0;
    turbo = false;
    tickTimer = 0;
    const cx = Math.floor(COLS / 2);
    const cy = Math.floor(ROWS / 2);
    snake = [
      { x: cx, y: cy },
      { x: cx - 1, y: cy },
      { x: cx - 2, y: cy },
      { x: cx - 3, y: cy },
    ];
    dir = { x: 1, y: 0 };
    nextDir = { x: 1, y: 0 };
    food = randomFreeCell();
    bonusOrb = null;
    onScore(0);
    onStatus('WASD / Arrows Steer · Hold Space for Turbo Speed · Grab Gold Bonus Orbs');
  }

  function step() {
    dir = nextDir;
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

    if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS || snake.some((s) => s.x === head.x && s.y === head.y)) {
      dead = true;
      sfx.gameOver();
      onGameOver({ title: 'ARENA CRASH', subtitle: `Snake length ${snake.length} · Score ${score.toLocaleString()}.`, score });
      return;
    }

    snake.unshift(head);

    if (head.x === food.x && head.y === food.y) {
      score += turbo ? 20 : 10;
      sfx.coin();
      onScore(score);
      food = randomFreeCell();
      if (!bonusOrb && Math.random() < 0.3) {
        bonusOrb = { ...randomFreeCell(), timer: 7 };
      }
    } else if (bonusOrb && head.x === bonusOrb.x && head.y === bonusOrb.y) {
      score += 75;
      sfx.goal();
      onScore(score);
      bonusOrb = null;
    } else {
      snake.pop();
    }
  }

  function update(dt) {
    if (dead) return;
    if (bonusOrb) {
      bonusOrb.timer -= dt;
      if (bonusOrb.timer <= 0) bonusOrb = null;
    }
    const baseRate = Math.max(0.055, 0.115 - snake.length * 0.0012);
    const interval = turbo ? baseRate * 0.55 : baseRate;
    tickTimer += dt;
    while (tickTimer >= interval && !dead) {
      tickTimer -= interval;
      step();
    }
  }

  function render() {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, W, H);

    // Subtle arena border
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    // Food orb
    ctx.fillStyle = '#ff4d2e';
    ctx.beginPath();
    ctx.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL * 0.36, 0, Math.PI * 2);
    ctx.fill();

    // Bonus golden orb
    if (bonusOrb) {
      ctx.fillStyle = '#f5b82e';
      ctx.beginPath();
      ctx.arc(bonusOrb.x * CELL + CELL / 2, bonusOrb.y * CELL + CELL / 2, CELL * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    // Snake segments
    for (let i = snake.length - 1; i >= 0; i--) {
      const s = snake[i];
      const isHead = i === 0;
      const ratio = 1 - (i / Math.max(1, snake.length)) * 0.55;
      ctx.fillStyle = isHead ? '#4ade80' : `rgba(34, 197, 94, ${ratio})`;
      ctx.beginPath();
      ctx.roundRect(s.x * CELL + 2, s.y * CELL + 2, CELL - 4, CELL - 4, isHead ? 7 : 5);
      ctx.fill();
    }
  }

  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.05, (ts - lastTime) / 1000);
    lastTime = ts;
    update(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  const onDown = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if ((e.code === 'ArrowUp' || e.code === 'KeyW') && dir.y === 0) nextDir = { x: 0, y: -1 };
    if ((e.code === 'ArrowDown' || e.code === 'KeyS') && dir.y === 0) nextDir = { x: 0, y: 1 };
    if ((e.code === 'ArrowLeft' || e.code === 'KeyA') && dir.x === 0) nextDir = { x: -1, y: 0 };
    if ((e.code === 'ArrowRight' || e.code === 'KeyD') && dir.x === 0) nextDir = { x: 1, y: 0 };
    if (e.code === 'Space') turbo = true;
  };
  const onUp = (e) => {
    if (e.code === 'Space') turbo = false;
  };

  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  reset();
  rafId = requestAnimationFrame(loop);

  return {
    restart: reset,
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    },
  };
}
