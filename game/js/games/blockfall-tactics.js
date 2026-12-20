import { sfx } from '../sound.js';

export function mountBlockfallTactics(canvas, { onScore, onGameOver, onStatus }) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const COLS = 10;
  const ROWS = 20;
  const CELL = 26;
  const BOARD_X = Math.floor((W - COLS * CELL) / 2);
  const BOARD_Y = Math.floor((H - ROWS * CELL) / 2);

  const SHAPES = [
    { m: [[1, 1, 1, 1]], color: '#38bdf8' },
    { m: [[1, 1], [1, 1]], color: '#f5b82e' },
    { m: [[0, 1, 0], [1, 1, 1]], color: '#ff4d2e' },
    { m: [[1, 0, 0], [1, 1, 1]], color: '#3b82f6' },
    { m: [[0, 0, 1], [1, 1, 1]], color: '#f97316' },
    { m: [[0, 1, 1], [1, 1, 0]], color: '#22c55e' },
    { m: [[1, 1, 0], [0, 1, 1]], color: '#ef4444' },
  ];

  let board, current, nextPiece, score, lines, level, dropTimer, dead, rafId, lastTime;

  function randomPiece() {
    const s = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    return {
      m: s.m.map((r) => [...r]),
      color: s.color,
      x: Math.floor((COLS - s.m[0].length) / 2),
      y: 0,
    };
  }

  function collides(p, ox = 0, oy = 0, mat = p.m) {
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat[r].length; c++) {
        if (!mat[r][c]) continue;
        const nx = p.x + c + ox;
        const ny = p.y + r + oy;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx]) return true;
      }
    }
    return false;
  }

  function rotateMat(m) {
    return m[0].map((_, i) => m.map((row) => row[i]).reverse());
  }

  function mergeAndClear() {
    for (let r = 0; r < current.m.length; r++) {
      for (let c = 0; c < current.m[r].length; c++) {
        if (current.m[r][c] && current.y + r >= 0) {
          board[current.y + r][current.x + c] = current.color;
        }
      }
    }

    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].every((cell) => cell !== null)) {
        board.splice(r, 1);
        board.unshift(Array(COLS).fill(null));
        cleared++;
        r++;
      }
    }

    if (cleared > 0) {
      const pts = [0, 100, 300, 500, 800][cleared] * level;
      score += pts;
      lines += cleared;
      level = 1 + Math.floor(lines / 10);
      sfx.coin();
      onScore(score);
    } else {
      sfx.click();
    }

    current = nextPiece;
    nextPiece = randomPiece();
    if (collides(current)) {
      dead = true;
      sfx.gameOver();
      onGameOver({ title: 'STACK OVERFLOW', subtitle: `Cleared ${lines} lines · Final score ${score.toLocaleString()}.`, score });
    }
  }

  function reset() {
    dead = false;
    board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    score = 0;
    lines = 0;
    level = 1;
    dropTimer = 0;
    current = randomPiece();
    nextPiece = randomPiece();
    onScore(0);
    onStatus('A/D or Left/Right Move · W/Up Rotate · S/Down Soft Drop · Space Hard Drop');
  }

  function hardDrop() {
    if (dead) return;
    while (!collides(current, 0, 1)) {
      current.y++;
      score += 2;
    }
    onScore(score);
    mergeAndClear();
  }

  function update(dt) {
    if (dead) return;
    dropTimer += dt;
    const interval = Math.max(0.11, 0.72 - (level - 1) * 0.06);
    if (dropTimer >= interval) {
      dropTimer = 0;
      if (!collides(current, 0, 1)) current.y++;
      else mergeAndClear();
    }
  }

  function drawCell(x, y, color, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 1, CELL - 2, CELL - 2, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x + 4, y + 3, CELL - 8, 3);
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.fillStyle = '#0e1117';
    ctx.fillRect(0, 0, W, H);

    // Board frame
    ctx.fillStyle = '#151922';
    ctx.fillRect(BOARD_X - 4, BOARD_Y - 4, COLS * CELL + 8, ROWS * CELL + 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(BOARD_X - 4, BOARD_Y - 4, COLS * CELL + 8, ROWS * CELL + 8);

    // Subtle grid cells
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        ctx.fillRect(BOARD_X + c * CELL + 1, BOARD_Y + r * CELL + 1, CELL - 2, CELL - 2);
        if (board[r][c]) drawCell(BOARD_X + c * CELL, BOARD_Y + r * CELL, board[r][c]);
      }
    }

    // Ghost piece
    let ghostY = current.y;
    while (!collides(current, 0, ghostY - current.y + 1)) ghostY++;
    for (let r = 0; r < current.m.length; r++) {
      for (let c = 0; c < current.m[r].length; c++) {
        if (current.m[r][c]) {
          drawCell(BOARD_X + (current.x + c) * CELL, BOARD_Y + (ghostY + r) * CELL, current.color, 0.22);
        }
      }
    }

    // Active piece
    for (let r = 0; r < current.m.length; r++) {
      for (let c = 0; c < current.m[r].length; c++) {
        if (current.m[r][c]) {
          drawCell(BOARD_X + (current.x + c) * CELL, BOARD_Y + (current.y + r) * CELL, current.color);
        }
      }
    }

    // Side panel: Next piece & stats
    const px = BOARD_X + COLS * CELL + 28;
    ctx.fillStyle = '#151922';
    ctx.beginPath();
    ctx.roundRect(px, BOARD_Y, 150, 190, 10);
    ctx.fill();
    ctx.fillStyle = '#9ca3af';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText('NEXT PIECE', px + 16, BOARD_Y + 24);
    for (let r = 0; r < nextPiece.m.length; r++) {
      for (let c = 0; c < nextPiece.m[r].length; c++) {
        if (nextPiece.m[r][c]) drawCell(px + 24 + c * CELL, BOARD_Y + 42 + r * CELL, nextPiece.color);
      }
    }
    ctx.fillStyle = '#f4f1ea';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(`LEVEL ${level}`, px + 16, BOARD_Y + 142);
    ctx.fillStyle = '#f5b82e';
    ctx.fillText(`LINES ${lines}`, px + 16, BOARD_Y + 168);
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
    if (dead) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      if (!collides(current, -1, 0)) current.x--;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      if (!collides(current, 1, 0)) current.x++;
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      if (!collides(current, 0, 1)) { current.y++; score++; onScore(score); }
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      const rot = rotateMat(current.m);
      if (!collides(current, 0, 0, rot)) current.m = rot;
      else if (!collides(current, -1, 0, rot)) { current.x--; current.m = rot; }
      else if (!collides(current, 1, 0, rot)) { current.x++; current.m = rot; }
    } else if (e.code === 'Space') {
      hardDrop();
    }
  };

  window.addEventListener('keydown', onDown);
  reset();
  rafId = requestAnimationFrame(loop);

  return {
    restart: reset,
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onDown);
    },
  };
}
