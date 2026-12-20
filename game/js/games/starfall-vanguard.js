import { sfx } from '../sound.js';

export function mountStarfallVanguard(canvas, { onScore, onGameOver, onStatus }) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const keys = new Set();
  const stars = Array.from({ length: 85 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    s: 0.8 + Math.random() * 2.2,
    v: 35 + Math.random() * 120,
  }));

  let player, bullets, enemies, eBullets, powerups, particles, score, wave, waveTimer, dead, rafId, lastTime;

  function reset() {
    dead = false;
    score = 0;
    wave = 1;
    waveTimer = 0.6;
    bullets = [];
    enemies = [];
    eBullets = [];
    powerups = [];
    particles = [];
    player = { x: W / 2, y: H - 72, w: 34, h: 34, hp: 100, fireCd: 0, spreadTimer: 0 };
    onScore(0);
    onStatus('WASD / Arrows Move · Space Fire Plasma · Collect Gold Orbs for Spread Shot');
  }

  function spawnWave() {
    const isBoss = wave % 3 === 0;
    if (isBoss) {
      enemies.push({
        x: W / 2,
        y: -60,
        targetY: 110,
        w: 96,
        h: 54,
        hp: 24 + wave * 8,
        maxHp: 24 + wave * 8,
        vx: 115,
        fireCd: 1.0,
        boss: true,
      });
    } else {
      const count = Math.min(12, 4 + wave * 2);
      for (let i = 0; i < count; i++) {
        enemies.push({
          x: 90 + (i % 6) * 145 + (Math.random() - 0.5) * 30,
          y: -40 - Math.floor(i / 6) * 65,
          targetY: 75 + Math.floor(i / 6) * 62,
          w: 34,
          h: 28,
          hp: 2 + Math.floor(wave / 2),
          maxHp: 2 + Math.floor(wave / 2),
          vx: (i % 2 === 0 ? 1 : -1) * (65 + wave * 8),
          fireCd: 1.0 + Math.random() * 1.8,
          boss: false,
        });
      }
    }
  }

  function boom(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 50 + Math.random() * 190;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.45, maxLife: 0.45, color });
    }
  }

  function update(dt) {
    for (const st of stars) {
      st.y += st.v * dt;
      if (st.y > H) { st.y = 0; st.x = Math.random() * W; }
    }
    if (dead) return;

    const mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const my = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    player.x = Math.max(28, Math.min(W - 28, player.x + mx * 410 * dt));
    player.y = Math.max(80, Math.min(H - 34, player.y + my * 360 * dt));

    if (player.fireCd > 0) player.fireCd -= dt;
    if (player.spreadTimer > 0) player.spreadTimer -= dt;

    if (keys.has('Space') && player.fireCd <= 0) {
      player.fireCd = 0.13;
      sfx.laser();
      if (player.spreadTimer > 0) {
        bullets.push({ x: player.x, y: player.y - 18, vx: 0, vy: -760 });
        bullets.push({ x: player.x - 10, y: player.y - 12, vx: -140, vy: -730 });
        bullets.push({ x: player.x + 10, y: player.y - 12, vx: 140, vy: -730 });
      } else {
        bullets.push({ x: player.x - 8, y: player.y - 14, vx: 0, vy: -760 });
        bullets.push({ x: player.x + 8, y: player.y - 14, vx: 0, vy: -760 });
      }
    }

    if (enemies.length === 0) {
      waveTimer -= dt;
      if (waveTimer <= 0) {
        spawnWave();
        wave++;
        waveTimer = 1.4;
      }
    }

    // Player bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20) { bullets.splice(i, 1); continue; }
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (Math.abs(b.x - e.x) < e.w * 0.55 && Math.abs(b.y - e.y) < e.h * 0.55) {
          e.hp--;
          boom(b.x, b.y, '#fbbf24', 5);
          bullets.splice(i, 1);
          if (e.hp <= 0) {
            sfx.explosion();
            boom(e.x, e.y, '#ff4d2e', e.boss ? 34 : 14);
            score += e.boss ? 1200 : 150;
            onScore(score);
            if (e.boss || Math.random() < 0.2) {
              powerups.push({ x: e.x, y: e.y, vy: 110, type: Math.random() < 0.65 ? 'spread' : 'heal' });
            }
            enemies.splice(j, 1);
          }
          break;
        }
      }
    }

    // Enemies
    for (const e of enemies) {
      if (e.y < e.targetY) e.y += 140 * dt;
      else {
        e.x += e.vx * dt;
        if (e.x < e.w / 2 + 20 || e.x > W - e.w / 2 - 20) e.vx *= -1;
      }
      e.fireCd -= dt;
      if (e.fireCd <= 0) {
        e.fireCd = e.boss ? 0.65 : Math.max(1.1, 2.5 - wave * 0.12);
        if (e.boss) {
          for (let k = -2; k <= 2; k++) {
            eBullets.push({ x: e.x + k * 14, y: e.y + 24, vx: k * 75, vy: 320 });
          }
        } else {
          eBullets.push({ x: e.x, y: e.y + 14, vx: 0, vy: 290 });
        }
      }
    }

    // Enemy bullets
    for (let i = eBullets.length - 1; i >= 0; i--) {
      const b = eBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > H + 20) { eBullets.splice(i, 1); continue; }
      if (Math.hypot(b.x - player.x, b.y - player.y) < 18) {
        player.hp -= 18;
        sfx.crash();
        boom(player.x, player.y, '#ef4444', 10);
        eBullets.splice(i, 1);
        if (player.hp <= 0) {
          dead = true;
          sfx.gameOver();
          onGameOver({ title: 'SHIP DESTROYED', subtitle: `Reached Wave ${wave - 1} with ${score.toLocaleString()} pts.`, score });
        }
      }
    }

    // Powerups
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.y += p.vy * dt;
      if (Math.hypot(p.x - player.x, p.y - player.y) < 26) {
        sfx.coin();
        if (p.type === 'spread') player.spreadTimer = 8;
        else player.hp = Math.min(100, player.hp + 30);
        powerups.splice(i, 1);
      } else if (p.y > H + 20) {
        powerups.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function render() {
    ctx.fillStyle = '#0b0e14';
    ctx.fillRect(0, 0, W, H);

    // Stars
    ctx.fillStyle = 'rgba(244, 241, 234, 0.65)';
    for (const st of stars) ctx.fillRect(st.x, st.y, st.s, st.s);

    // Powerups
    for (const p of powerups) {
      ctx.fillStyle = p.type === 'spread' ? '#f5b82e' : '#22c55e';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0c0e11';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.type === 'spread' ? 'S' : '+', p.x, p.y + 1);
    }

    // Player bullets
    ctx.fillStyle = '#f5b82e';
    for (const b of bullets) ctx.fillRect(b.x - 2, b.y - 8, 4, 14);

    // Enemy bullets
    ctx.fillStyle = '#ff4d2e';
    for (const b of eBullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies
    for (const e of enemies) {
      ctx.fillStyle = e.boss ? '#dc2626' : '#64748b';
      ctx.beginPath();
      ctx.moveTo(e.x, e.y + e.h / 2);
      ctx.lineTo(e.x - e.w / 2, e.y - e.h / 2);
      ctx.lineTo(e.x + e.w / 2, e.y - e.h / 2);
      ctx.closePath();
      ctx.fill();
      if (e.boss) {
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(e.x - 45, e.y - e.h / 2 - 14, 90, 6);
        ctx.fillStyle = '#ff4d2e';
        ctx.fillRect(e.x - 45, e.y - e.h / 2 - 14, 90 * (e.hp / e.maxHp), 6);
      }
    }

    // Player starfighter
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.fillStyle = '#f4f1ea';
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(18, 16);
    ctx.lineTo(0, 9);
    ctx.lineTo(-18, 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff4d2e';
    ctx.fillRect(-4, -6, 8, 12);
    ctx.restore();

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // HUD
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(12,14,17,0.8)';
    ctx.beginPath();
    ctx.roundRect(16, 16, 190, 56, 8);
    ctx.fill();
    ctx.fillStyle = '#f4f1ea';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(`WAVE ${Math.max(1, wave - 1)}   HP ${Math.max(0, player.hp)}%`, 28, 26);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(28, 48, 164, 10);
    ctx.fillStyle = player.hp > 35 ? '#22c55e' : '#ef4444';
    ctx.fillRect(28, 48, 164 * (Math.max(0, player.hp) / 100), 10);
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
