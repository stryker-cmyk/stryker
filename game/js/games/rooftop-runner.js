import { sfx } from '../sound.js';

export function mountRooftopRunner(canvas, { onScore, onGameOver, onStatus }) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const GRAVITY = 1850;
  let player, rooftops, coins, hazards, bgBuildings, speed, dist, bonus, dead, rafId, lastTime;

  function reset() {
    dead = false;
    speed = 340;
    dist = 0;
    bonus = 0;
    rooftops = [
      { x: 0, y: 400, w: 540, h: 220 },
      { x: 640, y: 360, w: 380, h: 260 },
      { x: 1120, y: 410, w: 420, h: 220 },
    ];
    coins = [];
    hazards = [];
    bgBuildings = Array.from({ length: 14 }, (_, i) => ({
      x: i * 95,
      w: 60 + (i % 3) * 24,
      h: 140 + ((i * 53) % 210),
    }));
    player = { x: 180, y: 340, w: 28, h: 42, vy: 0, jumps: 0, grounded: false, slideTimer: 0 };
    onScore(0);
    onStatus('Space / W / Up Jump (Double Jump!) · S / Down Slide');
  }

  function spawnNextRoof() {
    const last = rooftops[rooftops.length - 1];
    const gap = 95 + Math.random() * Math.min(130, 75 + speed * 0.14);
    const w = 260 + Math.random() * 280;
    const y = Math.max(260, Math.min(450, last.y + (Math.random() - 0.5) * 120));
    const nx = last.x + last.w + gap;
    rooftops.push({ x: nx, y, w, h: H - y + 40 });

    // Coins arc
    const coinCount = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < coinCount; i++) {
      coins.push({ x: nx + 55 + i * 36, y: y - 42 - (i % 2) * 18, r: 9 });
    }
    // Optional hazard drone
    if (w > 310 && Math.random() < 0.65) {
      hazards.push({ x: nx + w * 0.65, y: y - 28, w: 26, h: 26 });
    }
  }

  function jump() {
    if (dead) return;
    if (player.jumps < 2) {
      player.vy = player.jumps === 0 ? -680 : -610;
      player.jumps++;
      player.grounded = false;
      sfx.jump();
    }
  }

  function update(dt) {
    if (dead) return;
    speed = Math.min(640, speed + 7 * dt);
    dist += speed * dt * 0.12;
    onScore(Math.floor(dist) + bonus);

    for (const bg of bgBuildings) {
      bg.x -= speed * 0.22 * dt;
      if (bg.x + bg.w < -20) bg.x = W + 40;
    }

    if (player.slideTimer > 0) player.slideTimer -= dt;
    const pHeight = player.slideTimer > 0 ? 22 : player.h;

    const prevBottom = player.y + pHeight;
    player.vy += GRAVITY * dt;
    player.y += player.vy * dt;
    player.grounded = false;

    for (const r of rooftops) {
      r.x -= speed * dt;
      const inX = player.x + player.w > r.x + 4 && player.x < r.x + r.w - 4;
      if (inX && player.vy >= 0 && prevBottom <= r.y + 18 && player.y + pHeight >= r.y) {
        player.y = r.y - pHeight;
        player.vy = 0;
        player.jumps = 0;
        player.grounded = true;
      }
    }

    while (rooftops.length && rooftops[0].x + rooftops[0].w < -80) rooftops.shift();
    while (rooftops[rooftops.length - 1].x + rooftops[rooftops.length - 1].w < W + 400) spawnNextRoof();

    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];
      c.x -= speed * dt;
      if (Math.hypot(c.x - (player.x + player.w / 2), c.y - (player.y + pHeight / 2)) < 24) {
        bonus += 50;
        sfx.coin();
        coins.splice(i, 1);
      } else if (c.x < -30) {
        coins.splice(i, 1);
      }
    }

    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.x -= speed * dt;
      const hit =
        player.x < h.x + h.w - 4 &&
        player.x + player.w > h.x + 4 &&
        player.y < h.y + h.h - 4 &&
        player.y + pHeight > h.y + 4;
      if (hit) {
        dead = true;
        sfx.gameOver();
        const total = Math.floor(dist) + bonus;
        onGameOver({ title: 'WIPED OUT', subtitle: `Hit a security drone at ${total.toLocaleString()} pts.`, score: total });
        return;
      }
      if (h.x < -40) hazards.splice(i, 1);
    }

    if (player.y > H + 60) {
      dead = true;
      sfx.gameOver();
      const total = Math.floor(dist) + bonus;
      onGameOver({ title: 'FELL OFF ROOFTOP', subtitle: `Parkour run ended at ${total.toLocaleString()} pts.`, score: total });
    }
  }

  function render() {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Skyline parallax
    ctx.fillStyle = '#131b2b';
    for (const bg of bgBuildings) {
      ctx.fillRect(bg.x, H - bg.h, bg.w, bg.h);
    }

    // Rooftops
    for (const r of rooftops) {
      ctx.fillStyle = '#1e2430';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = '#ff4d2e';
      ctx.fillRect(r.x, r.y, r.w, 5);
      // Windows
      ctx.fillStyle = 'rgba(245, 184, 46, 0.22)';
      for (let wx = r.x + 18; wx < r.x + r.w - 24; wx += 34) {
        ctx.fillRect(wx, r.y + 26, 16, 22);
        ctx.fillRect(wx, r.y + 62, 16, 22);
      }
    }

    // Coins
    for (const c of coins) {
      ctx.fillStyle = '#f5b82e';
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hazards
    for (const h of hazards) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.roundRect(h.x, h.y, h.w, h.h, 6);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(h.x + 6, h.y + 8, h.w - 12, 6);
    }

    // Runner
    const pHeight = player.slideTimer > 0 ? 22 : player.h;
    ctx.fillStyle = '#f4f1ea';
    ctx.beginPath();
    ctx.roundRect(player.x, player.y, player.w, pHeight, 6);
    ctx.fill();
    ctx.fillStyle = '#ff4d2e';
    ctx.fillRect(player.x + 4, player.y + 6, player.w - 8, 7);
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
    if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) {
      e.preventDefault();
      jump();
    }
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      player.slideTimer = 0.45;
    }
  };
  const onClick = () => jump();

  window.addEventListener('keydown', onDown);
  canvas.addEventListener('mousedown', onClick);
  reset();
  rafId = requestAnimationFrame(loop);

  return {
    restart: reset,
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onDown);
      canvas.removeEventListener('mousedown', onClick);
    },
  };
}
