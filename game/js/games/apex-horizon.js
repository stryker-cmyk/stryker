import { sfx } from '../sound.js';

export function mountApexHorizon(canvas, { onScore, onGameOver, onStatus }) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const ROAD_LEFT = 220;
  const ROAD_W = 520;
  const LANES = 4;
  const LANE_W = ROAD_W / LANES;

  const keys = new Set();
  let player, traffic, particles, score, speed, nitro, roadOffset, spawnTimer, combo, comboTimer, dead, rafId, lastTime;

  function reset() {
    dead = false;
    score = 0;
    speed = 420;
    nitro = 100;
    roadOffset = 0;
    spawnTimer = 0.7;
    combo = 1;
    comboTimer = 0;
    traffic = [];
    particles = [];
    player = {
      x: ROAD_LEFT + ROAD_W / 2,
      y: H - 110,
      w: 38,
      h: 72,
      vx: 0,
      tilt: 0,
      invuln: 0,
      lives: 3,
    };
    onScore(0);
    onStatus('A/D or Left/Right Steer · W/Up Accelerate · Space Nitro Boost');
  }

  function spawnCar() {
    const lane = Math.floor(Math.random() * LANES);
    const cx = ROAD_LEFT + lane * LANE_W + LANE_W / 2;
    const colors = ['#3b82f6', '#eab308', '#10b981', '#e5e7eb', '#f97316'];
    const isTruck = Math.random() < 0.22;
    traffic.push({
      x: cx,
      y: -90,
      w: isTruck ? 44 : 36,
      h: isTruck ? 98 : 68,
      speed: isTruck ? 160 : 210 + Math.random() * 90,
      color: colors[Math.floor(Math.random() * colors.length)],
      passed: false,
    });
  }

  function spark(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 60 + Math.random() * 190;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4, maxLife: 0.4, color });
    }
  }

  function update(dt) {
    if (dead) return;

    const boosting = keys.has('Space') && nitro > 4;
    const targetSpeed = boosting ? 860 : keys.has('KeyW') || keys.has('ArrowUp') ? 620 : keys.has('KeyS') || keys.has('ArrowDown') ? 320 : 480;
    speed += (targetSpeed - speed) * Math.min(1, dt * 4);

    if (boosting) {
      nitro = Math.max(0, nitro - 38 * dt);
      particles.push({
        x: player.x + (Math.random() - 0.5) * 14,
        y: player.y + player.h / 2 + 4,
        vx: (Math.random() - 0.5) * 40,
        vy: 180 + Math.random() * 120,
        life: 0.22,
        maxLife: 0.22,
        color: '#38bdf8',
      });
    } else {
      nitro = Math.min(100, nitro + 14 * dt);
    }

    const steer = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    player.vx += (steer * 430 - player.vx) * Math.min(1, dt * 12);
    player.x = Math.max(ROAD_LEFT + 26, Math.min(ROAD_LEFT + ROAD_W - 26, player.x + player.vx * dt));
    player.tilt = player.vx * 0.00045;
    if (player.invuln > 0) player.invuln -= dt;
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 1;
    }

    roadOffset = (roadOffset + speed * dt) % 64;
    score += Math.floor((speed * dt * 0.12) * combo);
    onScore(score);

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnCar();
      spawnTimer = Math.max(0.32, 1.05 - speed / 1200);
    }

    for (let i = traffic.length - 1; i >= 0; i--) {
      const t = traffic[i];
      t.y += (speed - t.speed) * dt;

      // Near-miss bonus
      if (!t.passed && t.y > player.y + 10) {
        t.passed = true;
        if (Math.abs(t.x - player.x) < 68) {
          combo = Math.min(6, combo + 1);
          comboTimer = 3.2;
          score += 120 * combo;
          nitro = Math.min(100, nitro + 15);
          sfx.coin();
          spark(player.x, player.y, '#f5b82e', 8);
        }
      }

      // Collision
      const hitX = Math.abs(t.x - player.x) < (t.w + player.w) * 0.44;
      const hitY = Math.abs(t.y - player.y) < (t.h + player.h) * 0.44;
      if (hitX && hitY && player.invuln <= 0) {
        player.lives--;
        player.invuln = 1.6;
        combo = 1;
        speed = 280;
        sfx.crash();
        spark(player.x, player.y, '#ff4d2e', 20);
        traffic.splice(i, 1);
        if (player.lives <= 0) {
          dead = true;
          sfx.gameOver();
          onGameOver({ title: 'WRECKED', subtitle: `Final distance score: ${score.toLocaleString()}`, score });
        }
        continue;
      }

      if (t.y > H + 120) traffic.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function drawCar(x, y, w, h, color, tilt = 0, isPlayer = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 4, -h / 2 + 5, w, h, 8);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 8);
    ctx.fill();

    // Windshield
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 5, -h / 2 + 14, w - 10, 16, 4);
    ctx.roundRect(-w / 2 + 6, h / 2 - 22, w - 12, 11, 3);
    ctx.fill();

    // Headlights / Taillights
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-w / 2 + 4, -h / 2, 7, 4);
    ctx.fillRect(w / 2 - 11, -h / 2, 7, 4);
    ctx.fillStyle = isPlayer ? '#ff4d2e' : '#ef4444';
    ctx.fillRect(-w / 2 + 4, h / 2 - 4, 8, 4);
    ctx.fillRect(w / 2 - 12, h / 2 - 4, 8, 4);

    ctx.restore();
  }

  function render() {
    // Coastal canyon shoulders
    ctx.fillStyle = '#141921';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0f293a';
    ctx.fillRect(0, 0, ROAD_LEFT - 24, H);
    ctx.fillStyle = '#241e1b';
    ctx.fillRect(ROAD_LEFT + ROAD_W + 24, 0, W - (ROAD_LEFT + ROAD_W + 24), H);

    // Highway deck
    ctx.fillStyle = '#232832';
    ctx.fillRect(ROAD_LEFT, 0, ROAD_W, H);

    // Guardrails
    ctx.fillStyle = '#ff4d2e';
    ctx.fillRect(ROAD_LEFT - 8, 0, 8, H);
    ctx.fillRect(ROAD_LEFT + ROAD_W, 0, 8, H);

    // Lane dashes
    ctx.strokeStyle = 'rgba(244, 241, 234, 0.35)';
    ctx.lineWidth = 3;
    ctx.setLineDash([28, 36]);
    ctx.lineDashOffset = -roadOffset;
    for (let i = 1; i < LANES; i++) {
      const lx = ROAD_LEFT + i * LANE_W;
      ctx.beginPath();
      ctx.moveTo(lx, -64);
      ctx.lineTo(lx, H + 64);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Traffic
    for (const t of traffic) {
      drawCar(t.x, t.y, t.w, t.h, t.color);
    }

    // Player hypercar
    if (player.invuln <= 0 || Math.floor(player.invuln * 14) % 2 === 0) {
      drawCar(player.x, player.y, player.w, player.h, '#ff4d2e', player.tilt, true);
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // HUD
    ctx.fillStyle = 'rgba(12,14,17,0.82)';
    ctx.beginPath();
    ctx.roundRect(18, 18, 178, 96, 10);
    ctx.fill();
    ctx.fillStyle = '#f5b82e';
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText(`${Math.round(speed * 0.31)} MPH`, 32, 50);
    ctx.fillStyle = '#9ca3af';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText(`COMBO x${combo}   LIVES ${'♥'.repeat(player.lives)}`, 32, 74);

    // Nitro bar
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(32, 88, 148, 10);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(32, 88, 148 * (nitro / 100), 10);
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
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
  };
  const onUp = (e) => keys.delete(e.code);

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
