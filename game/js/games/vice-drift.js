import { sfx } from '../sound.js';

export function mountViceDrift(canvas, { onScore, onGameOver, onStatus }) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  // World layout: 6x6 blocks with roads & eastern coastline
  const BLOCK = 360;
  const ROAD = 110;
  const STEP = BLOCK + ROAD; // 470
  const GRID = 6;
  const WORLD_W = GRID * STEP + ROAD + 240; // extra beach/ocean strip on east
  const WORLD_H = GRID * STEP + ROAD;

  const VEHICLE_TYPES = [
    { name: 'Banshee GT', color: '#e63946', accent: '#ffffff', w: 28, l: 54, maxSpd: 450, accel: 380, turn: 3.1, hp: 120 },
    { name: 'Stallion V8', color: '#f59e0b', accent: '#1f2937', w: 28, l: 52, maxSpd: 410, accel: 340, turn: 2.9, hp: 140 },
    { name: 'Vice Cab', color: '#eab308', accent: '#111827', w: 27, l: 50, maxSpd: 350, accel: 290, turn: 2.8, hp: 130 },
    { name: 'Emerald Coupe', color: '#10b981', accent: '#d1fae5', w: 26, l: 48, maxSpd: 420, accel: 355, turn: 3.2, hp: 115 },
    { name: 'Cobalt Sedan', color: '#3b82f6', accent: '#dbeafe', w: 27, l: 50, maxSpd: 365, accel: 300, turn: 2.8, hp: 135 },
    { name: 'Cargo Van', color: '#e5e7eb', accent: '#6b7280', w: 32, l: 62, maxSpd: 290, accel: 220, turn: 2.3, hp: 190 },
  ];

  const POLICE_SPEC = {
    name: 'VCPD Interceptor',
    color: '#111827',
    accent: '#f8fafc',
    w: 28,
    l: 54,
    maxSpd: 435,
    accel: 365,
    turn: 3.2,
    hp: 150,
    isPolice: true,
  };

  const WEAPONS = [
    { id: 1, name: 'Fists', cooldown: 0.28, range: 46, dmg: 28, speed: 0, melee: true, spread: 0 },
    { id: 2, name: '9mm Pistol', cooldown: 0.24, range: 520, dmg: 34, speed: 920, melee: false, spread: 0.04 },
    { id: 3, name: 'Micro SMG', cooldown: 0.09, range: 460, dmg: 18, speed: 980, melee: false, spread: 0.12 },
  ];

  // Build deterministic city blocks (buildings, park, pay-n-spray)
  const buildings = [];
  const parks = [];
  let sprayShop = null;

  const palette = ['#262b36', '#2e3340', '#332d2b', '#283138', '#36322c', '#232830'];
  for (let gx = 0; gx < GRID; gx++) {
    for (let gy = 0; gy < GRID; gy++) {
      const bx = ROAD + gx * STEP;
      const by = ROAD + gy * STEP;

      // Central park
      if (gx === 2 && gy === 2) {
        parks.push({ x: bx, y: by, w: BLOCK, h: BLOCK });
        continue;
      }

      // Pay 'n' Spray garage block
      if (gx === 1 && gy === 1) {
        sprayShop = {
          x: bx + 90,
          y: by + 90,
          w: 180,
          h: 180,
          cx: bx + 180,
          cy: by + 180,
        };
        buildings.push({ x: bx + 16, y: by + 16, w: 68, h: BLOCK - 32, color: '#2b303b', roof: '#1d212a', label: 'GARAGE' });
        continue;
      }

      // Subdivide each block into 2-4 crisp buildings with alleys
      const pad = 22;
      const innerW = BLOCK - pad * 2;
      const innerH = BLOCK - pad * 2;
      const splitH = (gx + gy) % 2 === 0;
      const c1 = palette[(gx * 3 + gy) % palette.length];
      const c2 = palette[(gx * 5 + gy * 2 + 1) % palette.length];

      if (splitH) {
        const w1 = Math.floor(innerW * 0.48);
        buildings.push({ x: bx + pad, y: by + pad, w: w1 - 8, h: innerH, color: c1, roof: '#1b1f27', ac: true });
        buildings.push({ x: bx + pad + w1 + 8, y: by + pad, w: innerW - w1 - 8, h: innerH * 0.55 - 6, color: c2, roof: '#1e222b', ac: false });
        buildings.push({ x: bx + pad + w1 + 8, y: by + pad + innerH * 0.55 + 6, w: innerW - w1 - 8, h: innerH * 0.45 - 6, color: c1, roof: '#191d24', ac: true });
      } else {
        const h1 = Math.floor(innerH * 0.5);
        buildings.push({ x: bx + pad, y: by + pad, w: innerW, h: h1 - 8, color: c2, roof: '#1c2029', ac: true });
        buildings.push({ x: bx + pad, y: by + pad + h1 + 8, w: innerW * 0.52 - 6, h: innerH - h1 - 8, color: c1, roof: '#181c23', ac: false });
        buildings.push({ x: bx + pad + innerW * 0.52 + 6, y: by + pad + h1 + 8, w: innerW * 0.48 - 6, h: innerH - h1 - 8, color: c2, roof: '#1e222a', ac: true });
      }
    }
  }

  // Helper: road centerlines
  const roadCenters = [];
  for (let i = 0; i <= GRID; i++) {
    roadCenters.push(i * STEP + ROAD / 2);
  }

  // State
  const keys = new Set();
  const mouse = { x: W / 2, y: H / 2, down: false };

  let player;
  let vehicles = [];
  let peds = [];
  let bullets = [];
  let particles = [];
  let skidMarks = [];
  let cashPickups = [];
  let mission = null;
  let wanted = 0;
  let wantedDecay = 0;
  let policeSpawnTimer = 0;
  let sirenTimer = 0;
  let toastText = '';
  let toastTimer = 0;
  let dead = false;
  let rafId = null;
  let lastTime = 0;
  let camera = { x: 0, y: 0 };

  function showToast(msg, dur = 3.2) {
    toastText = msg;
    toastTimer = dur;
  }

  function rectCircleCollide(rx, ry, rw, rh, cx, cy, cr) {
    const nx = Math.max(rx, Math.min(cx, rx + rw));
    const ny = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy < cr * cr;
  }

  function hitsBuilding(x, y, r) {
    if (x < 20 || y < 20 || x > WORLD_W - 140 || y > WORLD_H - 20) return true;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (rectCircleCollide(b.x, b.y, b.w, b.h, x, y, r)) return true;
    }
    return false;
  }

  function spawnVehicle(x, y, angle, spec, isTraffic = true) {
    return {
      x,
      y,
      angle,
      speed: 0,
      vx: 0,
      vy: 0,
      spec,
      color: spec.color,
      hp: spec.hp,
      maxHp: spec.hp,
      isPolice: Boolean(spec.isPolice),
      isTraffic,
      turnCooldown: 0,
      shootCooldown: 0,
      sirenPhase: Math.random() * 6,
    };
  }

  function spawnTrafficCar() {
    const horiz = Math.random() < 0.5;
    const laneIdx = Math.floor(Math.random() * roadCenters.length);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const laneOffset = dir * 22;
    const spec = VEHICLE_TYPES[Math.floor(Math.random() * VEHICLE_TYPES.length)];
    let x, y, angle;
    if (horiz) {
      x = 120 + Math.random() * (GRID * STEP - 200);
      y = roadCenters[laneIdx] + laneOffset;
      angle = dir > 0 ? 0 : Math.PI;
    } else {
      x = roadCenters[laneIdx] - laneOffset;
      y = 120 + Math.random() * (GRID * STEP - 200);
      angle = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    vehicles.push(spawnVehicle(x, y, angle, spec, true));
  }

  function spawnPed() {
    const gx = Math.floor(Math.random() * GRID);
    const gy = Math.floor(Math.random() * GRID);
    const bx = ROAD + gx * STEP;
    const by = ROAD + gy * STEP;
    const side = Math.floor(Math.random() * 4);
    let x = bx + 10, y = by + 10;
    if (side === 0) { x = bx + Math.random() * BLOCK; y = by + 8; }
    if (side === 1) { x = bx + Math.random() * BLOCK; y = by + BLOCK - 8; }
    if (side === 2) { x = bx + 8; y = by + Math.random() * BLOCK; }
    if (side === 3) { x = bx + BLOCK - 8; y = by + Math.random() * BLOCK; }
    const shirts = ['#f87171', '#60a5fa', '#fbbf24', '#34d399', '#f472b6', '#e2e8f0'];
    peds.push({
      x,
      y,
      angle: Math.random() * Math.PI * 2,
      speed: 48 + Math.random() * 24,
      shirt: shirts[Math.floor(Math.random() * shirts.length)],
      hp: 40,
      fleeTimer: 0,
    });
  }

  function spawnCashPickup() {
    const rx = roadCenters[Math.floor(Math.random() * roadCenters.length)] + (Math.random() - 0.5) * 60;
    const ry = roadCenters[Math.floor(Math.random() * roadCenters.length)] + (Math.random() - 0.5) * 60;
    cashPickups.push({
      x: rx,
      y: ry,
      amount: 150 + Math.floor(Math.random() * 4) * 50,
      pulse: Math.random() * 6,
    });
  }

  function createNextMission() {
    const types = ['delivery', 'heist', 'escape'];
    const type = types[Math.floor(Math.random() * types.length)];
    // Pick a road intersection reasonably far from player
    let tx = roadCenters[3], ty = roadCenters[3];
    for (let tries = 0; tries < 20; tries++) {
      const cx = roadCenters[Math.floor(Math.random() * roadCenters.length)];
      const cy = roadCenters[Math.floor(Math.random() * roadCenters.length)];
      if (Math.hypot(cx - player.x, cy - player.y) > 750) {
        tx = cx;
        ty = cy;
        break;
      }
    }

    if (type === 'delivery') {
      mission = {
        type,
        title: 'GETAWAY DROP',
        desc: 'Reach the green beacon before time runs out!',
        x: tx,
        y: ty,
        timer: 34,
        reward: 650,
      };
    } else if (type === 'heist') {
      mission = {
        type,
        title: 'STREET HEIST',
        desc: 'Snatch the gold stash at the marker!',
        x: tx,
        y: ty,
        timer: 38,
        reward: 850,
      };
    } else {
      mission = {
        type,
        title: 'COASTAL RUN',
        desc: 'Race to the waterfront checkpoint!',
        x: GRID * STEP + ROAD + 30,
        y: roadCenters[1 + Math.floor(Math.random() * (GRID - 1))],
        timer: 32,
        reward: 750,
      };
    }
    showToast(`MISSION: ${mission.title} (+$${mission.reward})`, 3.5);
  }

  function addWanted(amount) {
    const prev = Math.floor(wanted);
    wanted = Math.min(5, wanted + amount);
    wantedDecay = 16;
    if (Math.floor(wanted) > prev) {
      showToast(`WANTED LEVEL ${Math.floor(wanted)} ★ — EVADE OR HIT PAY 'N' SPRAY`, 3.0);
      sfx.sirenBlip();
    }
  }

  function emitParticles(x, y, color, count = 10, speed = 140, life = 0.45) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life,
        maxLife: life,
        color,
        size: 2.5 + Math.random() * 3.5,
      });
    }
  }

  function reset() {
    dead = false;
    wanted = 0;
    wantedDecay = 0;
    policeSpawnTimer = 0;
    bullets = [];
    particles = [];
    skidMarks = [];
    vehicles = [];
    peds = [];
    cashPickups = [];

    const startX = roadCenters[2] + 55;
    const startY = roadCenters[2] + 55;
    player = {
      x: startX,
      y: startY,
      angle: 0,
      hp: 100,
      maxHp: 100,
      cash: 250,
      weaponIdx: 1, // starts with Pistol ready
      fireTimer: 0,
      car: null,
    };

    // Place a signature red Banshee GT right beside the player to jump straight into
    vehicles.push(spawnVehicle(startX + 74, startY - 12, 0, VEHICLE_TYPES[0], false));
    // Place a muscle car nearby too
    vehicles.push(spawnVehicle(startX - 95, startY + 75, Math.PI / 2, VEHICLE_TYPES[1], false));

    for (let i = 0; i < 16; i++) spawnTrafficCar();
    for (let i = 0; i < 28; i++) spawnPed();
    for (let i = 0; i < 10; i++) spawnCashPickup();

    camera.x = player.x - W / 2;
    camera.y = player.y - H / 2;

    createNextMission();
    onScore(player.cash);
    onStatus('WASD Move/Drive · E Hijack Car · Space Drift · Click Shoot · 1/2/3 Weapons');
  }

  function toggleVehicle() {
    if (dead) return;
    if (player.car) {
      const c = player.car;
      player.x = c.x + Math.cos(c.angle + Math.PI / 2) * 34;
      player.y = c.y + Math.sin(c.angle + Math.PI / 2) * 34;
      if (hitsBuilding(player.x, player.y, 12)) {
        player.x = c.x - Math.cos(c.angle + Math.PI / 2) * 34;
        player.y = c.y - Math.sin(c.angle + Math.PI / 2) * 34;
      }
      c.isTraffic = false;
      player.car = null;
      sfx.click();
      return;
    }

    // Find closest car within hijack distance
    let best = null;
    let bestDist = 78;
    for (const v of vehicles) {
      const d = Math.hypot(v.x - player.x, v.y - player.y);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    if (best) {
      player.car = best;
      best.isTraffic = false;
      sfx.click();
      showToast(`ENTERED ${best.spec.name.toUpperCase()}`, 2.0);
      if (best.isPolice) {
        addWanted(1.5);
      } else if (Math.random() < 0.35) {
        addWanted(0.6);
      }
    }
  }

  function fireWeapon() {
    if (dead || player.car) return;
    const w = WEAPONS[player.weaponIdx];
    if (player.fireTimer > 0) return;
    player.fireTimer = w.cooldown;

    if (w.melee) {
      sfx.click();
      const hx = player.x + Math.cos(player.angle) * 24;
      const hy = player.y + Math.sin(player.angle) * 24;
      emitParticles(hx, hy, '#f5b82e', 5, 90, 0.2);
      for (const p of peds) {
        if (Math.hypot(p.x - hx, p.y - hy) < 28) {
          p.hp -= w.dmg;
          emitParticles(p.x, p.y, '#ef4444', 7, 110, 0.3);
          addWanted(0.5);
        }
      }
      return;
    }

    sfx.shoot();
    const ang = player.angle + (Math.random() - 0.5) * w.spread;
    bullets.push({
      x: player.x + Math.cos(ang) * 18,
      y: player.y + Math.sin(ang) * 18,
      vx: Math.cos(ang) * w.speed,
      vy: Math.sin(ang) * w.speed,
      dmg: w.dmg,
      life: w.range / w.speed,
      fromPlayer: true,
    });
    // Muzzle flash
    emitParticles(player.x + Math.cos(ang) * 20, player.y + Math.sin(ang) * 20, '#fbbf24', 4, 120, 0.12);

    // Scare nearby peds & draw police heat
    for (const p of peds) {
      if (Math.hypot(p.x - player.x, p.y - player.y) < 320) {
        p.fleeTimer = 4.5;
      }
    }
    addWanted(0.28);
  }

  function spawnPoliceInterceptor() {
    const currentPolice = vehicles.filter((v) => v.isPolice && v !== player.car).length;
    const cap = Math.min(6, Math.ceil(wanted) + 1);
    if (currentPolice >= cap) return;

    const ang = Math.random() * Math.PI * 2;
    const dist = 680 + Math.random() * 200;
    const px = Math.max(80, Math.min(WORLD_W - 220, player.x + Math.cos(ang) * dist));
    const py = Math.max(80, Math.min(WORLD_H - 80, player.y + Math.sin(ang) * dist));
    if (!hitsBuilding(px, py, 24)) {
      vehicles.push(spawnVehicle(px, py, Math.atan2(player.y - py, player.x - px), POLICE_SPEC, false));
    }
  }

  function update(dt) {
    if (dead) return;
    if (toastTimer > 0) toastTimer -= dt;
    if (player.fireTimer > 0) player.fireTimer -= dt;

    // Wanted decay when out of sight
    if (wanted > 0) {
      wantedDecay -= dt;
      if (wantedDecay <= 0) {
        wanted = Math.max(0, wanted - dt * 0.25);
      }
      policeSpawnTimer -= dt;
      if (policeSpawnTimer <= 0 && wanted >= 1) {
        spawnPoliceInterceptor();
        policeSpawnTimer = Math.max(2.2, 6 - wanted * 0.8);
      }
      sirenTimer -= dt;
      if (sirenTimer <= 0 && wanted >= 1) {
        sfx.sirenBlip();
        sirenTimer = 2.4;
      }
    }

    // Player movement: Driving vs On-Foot
    if (player.car) {
      const c = player.car;
      const spec = c.spec;
      const accelInput = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const steerInput = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const drifting = keys.has('Space');

      if (accelInput > 0) {
        c.speed += spec.accel * dt;
      } else if (accelInput < 0) {
        c.speed -= spec.accel * 0.85 * dt;
      } else {
        c.speed *= Math.pow(0.28, dt);
      }

      if (drifting) {
        c.speed *= Math.pow(0.55, dt);
      }

      c.speed = Math.max(-spec.maxSpd * 0.42, Math.min(spec.maxSpd, c.speed));

      const speedFactor = Math.min(1, Math.abs(c.speed) / 90);
      const dirSign = c.speed >= 0 ? 1 : -1;
      const turnMult = drifting ? 1.48 : 1.0;
      c.angle += steerInput * spec.turn * turnMult * speedFactor * dirSign * dt;

      // Drift lateral slip blending
      const targetVx = Math.cos(c.angle) * c.speed;
      const targetVy = Math.sin(c.angle) * c.speed;
      const grip = drifting ? 0.09 : 0.24;
      c.vx += (targetVx - c.vx) * Math.min(1, grip * dt * 60);
      c.vy += (targetVy - c.vy) * Math.min(1, grip * dt * 60);

      const nx = c.x + c.vx * dt;
      const ny = c.y + c.vy * dt;

      if (!hitsBuilding(nx, c.y, 20)) {
        c.x = nx;
      } else {
        if (Math.abs(c.speed) > 140) {
          sfx.crash();
          emitParticles(c.x, c.y, '#fbbf24', 8, 160, 0.35);
        }
        c.vx *= -0.3;
        c.speed *= -0.3;
      }

      if (!hitsBuilding(c.x, ny, 20)) {
        c.y = ny;
      } else {
        if (Math.abs(c.speed) > 140) {
          sfx.crash();
          emitParticles(c.x, c.y, '#fbbf24', 8, 160, 0.35);
        }
        c.vy *= -0.3;
        c.speed *= -0.3;
      }

      // Skid marks when drifting or sharp turning at speed
      if ((drifting || Math.abs(steerInput) > 0.5) && Math.abs(c.speed) > 180) {
        const perpX = Math.cos(c.angle + Math.PI / 2) * 9;
        const perpY = Math.sin(c.angle + Math.PI / 2) * 9;
        const rearX = c.x - Math.cos(c.angle) * 18;
        const rearY = c.y - Math.sin(c.angle) * 18;
        skidMarks.push({ x: rearX + perpX, y: rearY + perpY, a: 0.45 });
        skidMarks.push({ x: rearX - perpX, y: rearY - perpY, a: 0.45 });
        if (skidMarks.length > 260) skidMarks.splice(0, 2);
        if (drifting && Math.random() < 0.45) {
          emitParticles(rearX, rearY, '#d1d5db', 1, 45, 0.38);
        }
      }

      player.x = c.x;
      player.y = c.y;
      player.angle = c.angle;

      // Pay 'n' Spray check
      if (sprayShop && Math.hypot(c.x - sprayShop.cx, c.y - sprayShop.cy) < 75 && (wanted > 0 || c.hp < c.maxHp)) {
        const cost = player.cash >= 250 ? 250 : 0;
        player.cash -= cost;
        wanted = 0;
        c.hp = c.maxHp;
        player.hp = player.maxHp;
        const colors = ['#e63946', '#f59e0b', '#10b981', '#3b82f6', '#f4f1ea', '#ec4899'];
        c.color = colors[Math.floor(Math.random() * colors.length)];
        emitParticles(c.x, c.y, '#38bdf8', 24, 180, 0.65);
        sfx.coin();
        showToast(cost ? "PAY 'N' SPRAY: WANTED CLEARED (-$250)" : "PAY 'N' SPRAY: FREE RESPRAY — WANTED CLEARED!", 3.2);
        onScore(player.cash);
      }
    } else {
      // On-foot movement
      let mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      let my = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      const len = Math.hypot(mx, my);
      if (len > 0) {
        mx /= len;
        my /= len;
      }
      const spd = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 225 : 155;
      const nx = player.x + mx * spd * dt;
      const ny = player.y + my * spd * dt;
      if (!hitsBuilding(nx, player.y, 11)) player.x = nx;
      if (!hitsBuilding(player.x, ny, 11)) player.y = ny;

      // Aim toward mouse in world space
      const worldMouseX = mouse.x + camera.x;
      const worldMouseY = mouse.y + camera.y;
      player.angle = Math.atan2(worldMouseY - player.y, worldMouseX - player.x);

      if (mouse.down) fireWeapon();
    }

    // Update Vehicles (Traffic & Police AI)
    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i];
      if (v === player.car) continue;

      if (v.isPolice && wanted >= 1) {
        v.sirenPhase += dt * 10;
        const dx = player.x - v.x;
        const dy = player.y - v.y;
        const dist = Math.hypot(dx, dy);
        const desired = Math.atan2(dy, dx);
        let diff = desired - v.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        v.angle += Math.sign(diff) * Math.min(Math.abs(diff), v.spec.turn * dt);

        const targetSpd = dist > 95 ? v.spec.maxSpd * (0.72 + Math.min(0.28, wanted * 0.06)) : 40;
        v.speed += (targetSpd - v.speed) * Math.min(1, dt * 3);
        const nx = v.x + Math.cos(v.angle) * v.speed * dt;
        const ny = v.y + Math.sin(v.angle) * v.speed * dt;
        if (!hitsBuilding(nx, v.y, 20)) v.x = nx;
        else v.angle += 1.4 * dt;
        if (!hitsBuilding(v.x, ny, 20)) v.y = ny;
        else v.angle -= 1.4 * dt;

        // Keep wanted level hot when police have visual
        if (dist < 440) wantedDecay = 12;

        // Police fire at player when wanted >= 2 and in range
        v.shootCooldown -= dt;
        if (wanted >= 2 && dist < 340 && v.shootCooldown <= 0) {
          v.shootCooldown = Math.max(0.65, 1.8 - wanted * 0.22);
          const ang = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.16;
          bullets.push({
            x: v.x + Math.cos(ang) * 22,
            y: v.y + Math.sin(ang) * 22,
            vx: Math.cos(ang) * 620,
            vy: Math.sin(ang) * 620,
            dmg: 8,
            life: 0.75,
            fromPlayer: false,
          });
          sfx.shoot();
        }
      } else if (v.isTraffic) {
        // Gentle city lane cruise
        v.speed = 110;
        const nx = v.x + Math.cos(v.angle) * v.speed * dt;
        const ny = v.y + Math.sin(v.angle) * v.speed * dt;
        if (!hitsBuilding(nx, ny, 22) && nx > 60 && ny > 60 && nx < GRID * STEP + 40 && ny < GRID * STEP + 40) {
          v.x = nx;
          v.y = ny;
        } else {
          v.angle += Math.PI / 2;
        }
      }

      // Collision between player car and other vehicles
      if (player.car) {
        const d = Math.hypot(v.x - player.car.x, v.y - player.car.y);
        if (d < 42 && d > 0.1) {
          const push = (42 - d) * 0.55;
          const nx = (v.x - player.car.x) / d;
          const ny = (v.y - player.car.y) / d;
          v.x += nx * push;
          v.y += ny * push;
          player.car.x -= nx * push * 0.5;
          player.car.y -= ny * push * 0.5;
          if (Math.abs(player.car.speed) > 160) {
            sfx.crash();
            emitParticles((v.x + player.car.x) / 2, (v.y + player.car.y) / 2, '#fbbf24', 9, 150, 0.3);
            v.hp -= 18;
            if (v.isPolice) addWanted(0.8);
          }
        }
      } else if (v.isPolice && wanted >= 1) {
        // Police ramming player on foot
        const d = Math.hypot(v.x - player.x, v.y - player.y);
        if (d < 28 && v.speed > 90) {
          player.hp -= 14 * dt * 6;
          emitParticles(player.x, player.y, '#ef4444', 3, 90, 0.2);
        }
      }

      if (v.hp <= 0) {
        sfx.explosion();
        emitParticles(v.x, v.y, '#ff4d2e', 26, 240, 0.65);
        emitParticles(v.x, v.y, '#fbbf24', 18, 180, 0.5);
        player.cash += v.isPolice ? 250 : 120;
        onScore(player.cash);
        addWanted(1.2);
        vehicles.splice(i, 1);
      }
    }

    // Keep city populated
    if (vehicles.length < 16) spawnTrafficCar();

    // Update Pedestrians
    for (let i = peds.length - 1; i >= 0; i--) {
      const p = peds[i];
      if (p.fleeTimer > 0) {
        p.fleeTimer -= dt;
        p.angle = Math.atan2(p.y - player.y, p.x - player.x);
      } else if (Math.random() < 0.015) {
        p.angle += (Math.random() - 0.5) * 1.6;
      }
      const spd = p.fleeTimer > 0 ? p.speed * 2.1 : p.speed;
      const nx = p.x + Math.cos(p.angle) * spd * dt;
      const ny = p.y + Math.sin(p.angle) * spd * dt;
      if (!hitsBuilding(nx, ny, 8)) {
        p.x = nx;
        p.y = ny;
      } else {
        p.angle += Math.PI * 0.75;
      }

      if (p.hp <= 0) {
        emitParticles(p.x, p.y, '#ef4444', 10, 120, 0.4);
        cashPickups.push({ x: p.x, y: p.y, amount: 75, pulse: 0 });
        peds.splice(i, 1);
      }
    }
    if (peds.length < 24) spawnPed();

    // Update Bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let hit = b.life <= 0 || hitsBuilding(b.x, b.y, 3);

      if (!hit && b.fromPlayer) {
        for (const v of vehicles) {
          if (v === player.car) continue;
          if (Math.hypot(v.x - b.x, v.y - b.y) < 26) {
            v.hp -= b.dmg;
            emitParticles(b.x, b.y, '#fbbf24', 5, 130, 0.2);
            if (v.isPolice) addWanted(0.5);
            hit = true;
            break;
          }
        }
        if (!hit) {
          for (const p of peds) {
            if (Math.hypot(p.x - b.x, p.y - b.y) < 13) {
              p.hp -= b.dmg;
              emitParticles(b.x, b.y, '#ef4444', 6, 100, 0.25);
              addWanted(0.6);
              hit = true;
              break;
            }
          }
        }
      } else if (!hit && !b.fromPlayer) {
        const hitRadius = player.car ? 26 : 13;
        if (Math.hypot(player.x - b.x, player.y - b.y) < hitRadius) {
          player.hp -= player.car ? b.dmg * 0.5 : b.dmg;
          emitParticles(b.x, b.y, '#ef4444', 6, 120, 0.25);
          hit = true;
        }
      }

      if (hit) bullets.splice(i, 1);
    }

    // Cash pickups
    for (let i = cashPickups.length - 1; i >= 0; i--) {
      const c = cashPickups[i];
      c.pulse += dt * 4;
      if (Math.hypot(c.x - player.x, c.y - player.y) < (player.car ? 38 : 24)) {
        player.cash += c.amount;
        sfx.coin();
        emitParticles(c.x, c.y, '#22c55e', 10, 110, 0.35);
        showToast(`+$${c.amount} CASH PICKED UP`, 1.8);
        onScore(player.cash);
        cashPickups.splice(i, 1);
      }
    }
    if (cashPickups.length < 8) spawnCashPickup();

    // Active Mission update
    if (mission) {
      mission.timer -= dt;
      if (Math.hypot(mission.x - player.x, mission.y - player.y) < 58) {
        player.cash += mission.reward;
        player.hp = Math.min(player.maxHp, player.hp + 25);
        sfx.goal();
        emitParticles(mission.x, mission.y, '#22c55e', 26, 200, 0.7);
        showToast(`MISSION PASSED! +$${mission.reward}`, 3.2);
        onScore(player.cash);
        createNextMission();
      } else if (mission.timer <= 0) {
        showToast('MISSION EXPIRED — NEW CONTRACT ASSIGNED', 2.8);
        createNextMission();
      }
    }

    // Particles & Skid fade
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    // Check WASTED
    if (player.hp <= 0) {
      player.hp = 0;
      dead = true;
      sfx.gameOver();
      onGameOver({
        title: 'WASTED',
        subtitle: `You racked up $${player.cash.toLocaleString()} across Vice Drift Open City.`,
        score: player.cash,
      });
    }

    // Smooth camera follow with slight look-ahead when driving
    const lookX = player.car ? Math.cos(player.car.angle) * Math.min(90, Math.abs(player.car.speed) * 0.22) : 0;
    const lookY = player.car ? Math.sin(player.car.angle) * Math.min(90, Math.abs(player.car.speed) * 0.22) : 0;
    const targetCamX = Math.max(0, Math.min(WORLD_W - W, player.x + lookX - W / 2));
    const targetCamY = Math.max(0, Math.min(WORLD_H - H, player.y + lookY - H / 2));
    camera.x += (targetCamX - camera.x) * Math.min(1, dt * 8);
    camera.y += (targetCamY - camera.y) * Math.min(1, dt * 8);
  }

  function drawVehicle(v) {
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.angle);
    const l = v.spec.l;
    const w = v.spec.w;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.roundRect(-l / 2 + 3, -w / 2 + 4, l, w, 7);
    ctx.fill();

    // Car body
    ctx.fillStyle = v.color;
    ctx.beginPath();
    ctx.roundRect(-l / 2, -w / 2, l, w, 7);
    ctx.fill();

    // Center stripe / police doors
    if (v.isPolice) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-10, -w / 2 + 2, 20, w - 4);
      // Flashing red/blue lightbar
      const flash = Math.sin(v.sirenPhase) > 0;
      ctx.fillStyle = flash ? '#ef4444' : '#3b82f6';
      ctx.fillRect(-3, -w / 2 + 3, 6, (w - 6) / 2);
      ctx.fillStyle = flash ? '#3b82f6' : '#ef4444';
      ctx.fillRect(-3, 0, 6, (w - 6) / 2);
    } else {
      ctx.fillStyle = v.spec.accent;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(-l / 2 + 6, -3, l - 12, 6);
      ctx.globalAlpha = 1;
    }

    // Windshield & rear glass
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(2, -w / 2 + 4, 12, w - 8, 3);
    ctx.roundRect(-17, -w / 2 + 5, 9, w - 10, 2);
    ctx.fill();

    // Headlights
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(l / 2 - 3, -w / 2 + 3, 3, 5);
    ctx.fillRect(l / 2 - 3, w / 2 - 8, 3, 5);

    // Taillights
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-l / 2, -w / 2 + 3, 3, 5);
    ctx.fillRect(-l / 2, w / 2 - 8, 3, 5);

    ctx.restore();
  }

  function render() {
    ctx.save();
    ctx.fillStyle = '#1e222a';
    ctx.fillRect(0, 0, W, H);

    ctx.translate(-camera.x, -camera.y);

    // 1. Base asphalt roads
    ctx.fillStyle = '#252932';
    ctx.fillRect(0, 0, GRID * STEP + ROAD, WORLD_H);

    // Coastal beach & ocean on East side
    const beachX = GRID * STEP + ROAD;
    ctx.fillStyle = '#d6b984';
    ctx.fillRect(beachX, 0, 120, WORLD_H);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(beachX + 110, 0, 140, WORLD_H);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(beachX + 108, 0, 6, WORLD_H);

    // Dashed yellow centerlines along roads
    ctx.strokeStyle = 'rgba(245, 184, 46, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([16, 16]);
    for (const rc of roadCenters) {
      ctx.beginPath();
      ctx.moveTo(0, rc);
      ctx.lineTo(beachX, rc);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(rc, 0);
      ctx.lineTo(rc, WORLD_H);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Sidewalk slabs per block
    for (let gx = 0; gx < GRID; gx++) {
      for (let gy = 0; gy < GRID; gy++) {
        const bx = ROAD + gx * STEP;
        const by = ROAD + gy * STEP;
        ctx.fillStyle = '#383e4a';
        ctx.fillRect(bx, by, BLOCK, BLOCK);
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 1, by + 1, BLOCK - 2, BLOCK - 2);
      }
    }

    // Parks (grass + palm trees + plaza)
    for (const pk of parks) {
      ctx.fillStyle = '#1f4d36';
      ctx.fillRect(pk.x + 12, pk.y + 12, pk.w - 24, pk.h - 24);
      ctx.fillStyle = '#3f4756';
      ctx.beginPath();
      ctx.arc(pk.x + pk.w / 2, pk.y + pk.h / 2, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(pk.x + pk.w / 2, pk.y + pk.h / 2, 24, 0, Math.PI * 2);
      ctx.fill();
      // Trees
      const treeCoords = [[55, 55], [305, 55], [55, 305], [305, 305], [180, 55], [180, 305]];
      for (const [tx, ty] of treeCoords) {
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.arc(pk.x + tx, pk.y + ty, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(pk.x + tx - 4, pk.y + ty - 4, 11, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pay 'n' Spray Zone
    if (sprayShop) {
      ctx.fillStyle = 'rgba(14, 165, 233, 0.16)';
      ctx.fillRect(sprayShop.x, sprayShop.y, sprayShop.w, sprayShop.h);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.strokeRect(sprayShop.x, sprayShop.y, sprayShop.w, sprayShop.h);
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText("PAY 'N' SPRAY", sprayShop.cx, sprayShop.cy - 4);
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('CLEAR WANTED', sprayShop.cx, sprayShop.cy + 14);
    }

    // Skid marks
    ctx.fillStyle = 'rgba(10, 10, 12, 0.48)';
    for (const s of skidMarks) {
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }

    // Mission beacon
    if (mission) {
      const pulse = 32 + Math.sin(performance.now() * 0.006) * 8;
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(mission.x, mission.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(34, 197, 94, 0.24)';
      ctx.beginPath();
      ctx.arc(mission.x, mission.y, 26, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cash pickups
    for (const c of cashPickups) {
      const r = 10 + Math.sin(c.pulse) * 2;
      ctx.fillStyle = 'rgba(34, 197, 94, 0.25)';
      ctx.beginPath();
      ctx.arc(c.x, c.y, r + 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#052e16';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', c.x, c.y + 0.5);
    }

    // Pedestrians
    for (const p of peds) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.shirt;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f3d2b3';
      ctx.beginPath();
      ctx.arc(2, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Vehicles
    for (const v of vehicles) {
      drawVehicle(v);
    }

    // Player on foot
    if (!player.car) {
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(player.angle);
      ctx.fillStyle = '#ff4d2e';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(3, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      // Weapon barrel if gun equipped
      if (player.weaponIdx > 0) {
        ctx.fillStyle = '#111827';
        ctx.fillRect(6, 2, 11, 3.5);
      }
      ctx.restore();
    }

    // Bullets
    ctx.fillStyle = '#fde047';
    for (const b of bullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Buildings (drawn above ground with subtle roof depth)
    for (const b of buildings) {
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(b.x + 8, b.y + 8, b.w, b.h);

      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.w, b.h);

      ctx.fillStyle = b.roof;
      ctx.fillRect(b.x + 8, b.y + 8, b.w - 16, b.h - 16);

      if (b.ac && b.w > 70 && b.h > 70) {
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(b.x + 18, b.y + 18, 22, 18);
        ctx.fillRect(b.x + b.w - 42, b.y + b.h - 38, 20, 16);
      }
    }

    // Particles
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // ==================== GTA-STYLE HUD OVERLAY ====================
    drawHUD();
  }

  function drawHUD() {
    // Top-right GTA Cash, Health, Weapon, Wanted Stars
    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';

    // Cash
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.fillStyle = '#0c0e11';
    ctx.fillText(`$${player.cash.toLocaleString()}`, W - 20, 18);
    ctx.fillStyle = '#22c55e';
    ctx.fillText(`$${player.cash.toLocaleString()}`, W - 22, 16);

    // Health Bar
    const barW = 160;
    const barX = W - 22 - barW;
    const barY = 52;
    ctx.fillStyle = 'rgba(12, 14, 17, 0.78)';
    ctx.fillRect(barX - 2, barY - 2, barW + 4, 14);
    ctx.fillStyle = player.hp > 35 ? '#ef4444' : '#f97316';
    ctx.fillRect(barX, barY, barW * (player.hp / player.maxHp), 10);

    // Wanted Stars (1-5)
    const stars = Math.floor(wanted);
    ctx.font = '700 20px "Space Grotesk", sans-serif';
    for (let i = 0; i < 5; i++) {
      const sx = W - 22 - (4 - i) * 24;
      const active = i < stars;
      ctx.fillStyle = active ? '#f5b82e' : 'rgba(255,255,255,0.18)';
      ctx.fillText('★', sx, 72);
    }

    // Weapon pill
    const wName = player.car ? player.car.spec.name : WEAPONS[player.weaponIdx].name;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(12, 14, 17, 0.78)';
    ctx.fillRect(W - 182, 100, 160, 24);
    ctx.fillStyle = '#f4f1ea';
    ctx.fillText(wName.toUpperCase(), W - 28, 106);

    // Top-left active mission banner
    if (mission) {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(12, 14, 17, 0.82)';
      ctx.beginPath();
      ctx.roundRect(18, 16, 270, 56, 8);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText(`${mission.title}  ·  ${Math.ceil(mission.timer)}s`, 30, 26);
      ctx.fillStyle = '#d1d5db';
      ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(mission.desc, 30, 46);
    }

    // Bottom-left Minimap Radar
    const mapSize = 148;
    const mapX = 18;
    const mapY = H - mapSize - 18;
    const scaleX = mapSize / WORLD_W;
    const scaleY = mapSize / WORLD_H;

    ctx.fillStyle = 'rgba(12, 14, 17, 0.88)';
    ctx.beginPath();
    ctx.roundRect(mapX - 4, mapY - 4, mapSize + 8, mapSize + 8, 10);
    ctx.fill();

    // Ocean & city bg
    ctx.fillStyle = '#1f242d';
    ctx.fillRect(mapX, mapY, mapSize, mapSize);
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(mapX + (GRID * STEP + ROAD + 100) * scaleX, mapY, 150 * scaleX, mapSize);

    // Buildings on radar
    ctx.fillStyle = '#3b4252';
    for (const b of buildings) {
      ctx.fillRect(mapX + b.x * scaleX, mapY + b.y * scaleY, Math.max(2, b.w * scaleX), Math.max(2, b.h * scaleY));
    }

    // Pay 'n' Spray blip
    if (sprayShop) {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(mapX + sprayShop.cx * scaleX, mapY + sprayShop.cy * scaleY, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mission blip
    if (mission) {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(mapX + mission.x * scaleX, mapY + mission.y * scaleY, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Police blips
    for (const v of vehicles) {
      if (!v.isPolice || v === player.car) continue;
      ctx.fillStyle = Math.sin(v.sirenPhase) > 0 ? '#ef4444' : '#3b82f6';
      ctx.fillRect(mapX + v.x * scaleX - 2, mapY + v.y * scaleY - 2, 4, 4);
    }

    // Player arrow on radar
    ctx.save();
    ctx.translate(mapX + player.x * scaleX, mapY + player.y * scaleY);
    ctx.rotate(player.angle);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Bottom-right Speedometer or Hijack Prompt
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    if (player.car) {
      const mph = Math.round(Math.abs(player.car.speed) * 0.28);
      ctx.fillStyle = 'rgba(12, 14, 17, 0.82)';
      ctx.beginPath();
      ctx.roundRect(W - 142, H - 64, 124, 46, 8);
      ctx.fill();
      ctx.fillStyle = '#f5b82e';
      ctx.font = '700 24px "JetBrains Mono", monospace';
      ctx.fillText(`${mph}`, W - 64, H - 24);
      ctx.fillStyle = '#9ca3af';
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText('MPH', W - 28, H - 27);
    } else {
      // Check if near any vehicle
      const nearCar = vehicles.find((v) => Math.hypot(v.x - player.x, v.y - player.y) < 78);
      if (nearCar) {
        ctx.fillStyle = 'rgba(12, 14, 17, 0.85)';
        ctx.beginPath();
        ctx.roundRect(W - 252, H - 54, 234, 36, 8);
        ctx.fill();
        ctx.fillStyle = '#f4f1ea';
        ctx.font = '600 13px "JetBrains Mono", monospace';
        ctx.fillText(`Press [E] Hijack ${nearCar.spec.name}`, W - 28, H - 29);
      }
    }

    // Center-bottom Toast Notification
    if (toastTimer > 0 && toastText) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.font = '700 14px "Space Grotesk", sans-serif';
      const tw = ctx.measureText(toastText).width + 32;
      ctx.fillStyle = 'rgba(12, 14, 17, 0.86)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - tw / 2, H - 56, tw, 36, 8);
      ctx.fill();
      ctx.fillStyle = '#f4f1ea';
      ctx.fillText(toastText, W / 2, H - 31);
    }

    ctx.restore();
  }

  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.05, (ts - lastTime) / 1000);
    lastTime = ts;
    update(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
    if (e.code === 'KeyE' || e.code === 'KeyF') toggleVehicle();
    if (e.code === 'Digit1') { player.weaponIdx = 0; showToast('EQUIPPED: FISTS', 1.4); }
    if (e.code === 'Digit2') { player.weaponIdx = 1; showToast('EQUIPPED: 9MM PISTOL', 1.4); }
    if (e.code === 'Digit3') { player.weaponIdx = 2; showToast('EQUIPPED: MICRO SMG', 1.4); }
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * W;
    mouse.y = ((e.clientY - rect.top) / rect.height) * H;
  }

  function onMouseDown(e) {
    if (e.button === 0) {
      mouse.down = true;
      fireWeapon();
    }
  }

  function onMouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  reset();
  rafId = requestAnimationFrame(loop);

  return {
    restart: reset,
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
    },
  };
}
