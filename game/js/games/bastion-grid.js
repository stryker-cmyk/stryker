import { sfx } from '../sound.js';

export function mountBastionGrid(canvas, { onScore, onGameOver, onStatus }) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const PATH = [
    { x: 0, y: 140 },
    { x: 260, y: 140 },
    { x: 260, y: 420 },
    { x: 560, y: 420 },
    { x: 560, y: 160 },
    { x: 820, y: 160 },
    { x: 820, y: 450 },
    { x: W, y: 450 },
  ];

  const PADS = [
    { x: 160, y: 220 }, { x: 160, y: 340 },
    { x: 360, y: 220 }, { x: 360, y: 330 },
    { x: 460, y: 330 }, { x: 460, y: 210 },
    { x: 660, y: 250 }, { x: 720, y: 350 },
    { x: 720, y: 250 }, { x: 660, y: 80 },
    { x: 360, y: 80 },
  ];

  const TURRETS = [
    { key: '1', name: 'Pulse Laser', cost: 60, range: 165, rate: 0.35, dmg: 18, color: '#f5b82e', slow: 0 },
    { key: '2', name: 'Heavy Cannon', cost: 95, range: 195, rate: 0.95, dmg: 52, color: '#ff4d2e', slow: 0 },
    { key: '3', name: 'Cryo Emitter', cost: 80, range: 150, rate: 0.65, dmg: 14, color: '#38bdf8', slow: 0.48 },
  ];

  let towers, enemies, shots, gold, lives, wave, score, selectedType, spawnQueue, spawnTimer, waveCooldown, dead, rafId, lastTime;

  function reset() {
    dead = false;
    towers = [];
    enemies = [];
    shots = [];
    gold = 180;
    lives = 12;
    wave = 0;
    score = 0;
    selectedType = 0;
    spawnQueue = 0;
    spawnTimer = 0;
    waveCooldown = 1.6;
    onScore(0);
    onStatus('Click Glowing Build Pads to Place Turrets · Keys 1/2/3 Select Turret Type');
  }

  function startNextWave() {
    wave++;
    spawnQueue = 6 + wave * 3;
    spawnTimer = 0.2;
  }

  function update(dt) {
    if (dead) return;

    if (spawnQueue > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        const isTank = wave >= 2 && spawnQueue % 4 === 0;
        const hp = (isTank ? 95 : 42) + wave * 18;
        enemies.push({
          x: PATH[0].x,
          y: PATH[0].y,
          wp: 1,
          hp,
          maxHp: hp,
          speed: isTank ? 56 : 84 + Math.min(40, wave * 3),
          reward: isTank ? 35 : 18,
          slowTimer: 0,
          r: isTank ? 15 : 11,
        });
        spawnQueue--;
        spawnTimer = Math.max(0.4, 0.95 - wave * 0.04);
      }
    } else if (enemies.length === 0) {
      waveCooldown -= dt;
      if (waveCooldown <= 0) {
        startNextWave();
        waveCooldown = 3.2;
      }
    }

    // Move enemies along path
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.slowTimer > 0) e.slowTimer -= dt;
      const spd = e.slowTimer > 0 ? e.speed * 0.52 : e.speed;
      const target = PATH[e.wp];
      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const d = Math.hypot(dx, dy);
      if (d < spd * dt + 2) {
        e.x = target.x;
        e.y = target.y;
        e.wp++;
        if (e.wp >= PATH.length) {
          lives--;
          sfx.crash();
          enemies.splice(i, 1);
          if (lives <= 0) {
            dead = true;
            sfx.gameOver();
            onGameOver({ title: 'BASTION BREACHED', subtitle: `Held until Wave ${wave} · Score ${score.toLocaleString()}.`, score });
            return;
          }
        }
      } else {
        e.x += (dx / d) * spd * dt;
        e.y += (dy / d) * spd * dt;
      }
    }

    // Turrets fire
    for (const t of towers) {
      t.cd -= dt;
      if (t.cd > 0) continue;
      const spec = TURRETS[t.type];
      let target = null;
      let bestWp = -1;
      for (const e of enemies) {
        if (Math.hypot(e.x - t.x, e.y - t.y) <= spec.range && e.wp >= bestWp) {
          bestWp = e.wp;
          target = e;
        }
      }
      if (target) {
        t.cd = spec.rate;
        t.angle = Math.atan2(target.y - t.y, target.x - t.x);
        target.hp -= spec.dmg;
        if (spec.slow > 0) target.slowTimer = 2.0;
        shots.push({ x1: t.x, y1: t.y, x2: target.x, y2: target.y, color: spec.color, life: 0.1 });
        sfx.laser();
      }
    }

    // Remove dead enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i].hp <= 0) {
        gold += enemies[i].reward;
        score += enemies[i].reward * 10;
        sfx.coin();
        onScore(score);
        enemies.splice(i, 1);
      }
    }

    for (let i = shots.length - 1; i >= 0; i--) {
      shots[i].life -= dt;
      if (shots[i].life <= 0) shots.splice(i, 1);
    }
  }

  function render() {
    ctx.fillStyle = '#12161f';
    ctx.fillRect(0, 0, W, H);

    // Canyon road
    ctx.strokeStyle = '#262d3b';
    ctx.lineWidth = 46;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(PATH[0].x, PATH[0].y);
    for (let i = 1; i < PATH.length; i++) ctx.lineTo(PATH[i].x, PATH[i].y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(245, 184, 46, 0.2)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 12]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Build pads
    for (const pad of PADS) {
      const built = towers.some((t) => t.x === pad.x && t.y === pad.y);
      ctx.fillStyle = built ? '#1f2937' : 'rgba(245, 184, 46, 0.14)';
      ctx.strokeStyle = built ? 'rgba(255,255,255,0.12)' : 'rgba(245, 184, 46, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(pad.x - 20, pad.y - 20, 40, 40, 8);
      ctx.fill();
      ctx.stroke();
      if (!built) {
        ctx.fillStyle = 'rgba(245, 184, 46, 0.7)';
        ctx.font = '700 18px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', pad.x, pad.y + 1);
      }
    }

    // Turrets
    for (const t of towers) {
      const spec = TURRETS[t.type];
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle || 0);
      ctx.fillStyle = spec.color;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0c0e11';
      ctx.fillRect(4, -3.5, 15, 7);
      ctx.restore();
    }

    // Beams / Shots
    for (const s of shots) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }

    // Enemies
    for (const e of enemies) {
      ctx.fillStyle = e.slowTimer > 0 ? '#38bdf8' : '#ef4444';
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0c0e11';
      ctx.fillRect(e.x - 14, e.y - e.r - 8, 28, 4);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(e.x - 14, e.y - e.r - 8, 28 * Math.max(0, e.hp / e.maxHp), 4);
    }

    // Bottom HUD bar for turret selector
    ctx.fillStyle = 'rgba(12, 14, 17, 0.9)';
    ctx.fillRect(0, H - 58, W, 58);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f5b82e';
    ctx.fillText(`CREDITS: ${gold}`, 20, H - 29);
    ctx.fillStyle = '#f4f1ea';
    ctx.fillText(`WAVE: ${wave}`, 160, H - 29);
    ctx.fillStyle = '#ef4444';
    ctx.fillText(`BASE HP: ${lives}`, 265, H - 29);

    TURRETS.forEach((tr, idx) => {
      const bx = 410 + idx * 176;
      const active = selectedType === idx;
      ctx.fillStyle = active ? 'rgba(255, 77, 46, 0.22)' : '#1b1f27';
      ctx.strokeStyle = active ? '#ff4d2e' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, H - 48, 164, 38, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tr.color;
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText(`[${tr.key}] ${tr.name}`, bx + 10, H - 35);
      ctx.fillStyle = '#9ca3af';
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillText(`Cost: ${tr.cost} cr`, bx + 10, H - 19);
    });
  }

  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.05, (ts - lastTime) / 1000);
    lastTime = ts;
    update(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  const onClick = (e) => {
    if (dead) return;
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * W;
    const my = ((e.clientY - rect.top) / rect.height) * H;

    // Click turret selector bar
    if (my > H - 58) {
      TURRETS.forEach((_, idx) => {
        const bx = 410 + idx * 176;
        if (mx >= bx && mx <= bx + 164) {
          selectedType = idx;
          sfx.click();
        }
      });
      return;
    }

    // Click build pad
    for (const pad of PADS) {
      if (Math.hypot(mx - pad.x, my - pad.y) <= 26) {
        if (towers.some((t) => t.x === pad.x && t.y === pad.y)) return;
        const spec = TURRETS[selectedType];
        if (gold >= spec.cost) {
          gold -= spec.cost;
          towers.push({ x: pad.x, y: pad.y, type: selectedType, cd: 0, angle: 0 });
          sfx.coin();
        }
        return;
      }
    }
  };

  const onDown = (e) => {
    if (e.code === 'Digit1') selectedType = 0;
    if (e.code === 'Digit2') selectedType = 1;
    if (e.code === 'Digit3') selectedType = 2;
  };

  canvas.addEventListener('mousedown', onClick);
  window.addEventListener('keydown', onDown);
  reset();
  rafId = requestAnimationFrame(loop);

  return {
    restart: reset,
    destroy() {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onDown);
    },
  };
}
