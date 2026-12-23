// Tidewheel GP — Lantern Reef Kart Cup.
// Race engine: drift physics, spline AI rivals, comeback items, laps, timing, cup points.
// Controls: WASD/arrows drive, Shift drift (release for boost), Space item, mouse steers,
// P pause, R reset to track, M mute. Everything runs offline from these static files.

import { TRACKS, buildTrack, buildScenery, nearestOnTrack, seededRandom } from './tracks.js';
import { ITEMS, rollItem, makeItemBoxes, makeBoostPads } from './items.js';
import { SoundBank } from './audio.js';
import { VIEW_W, VIEW_H, drawWorld, drawHUD, drawMenu, drawResults, drawPaused, formatTime } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const sound = new SoundBank();

const RACERS = [
  { name: 'YOU',      colour: '#e63946', colourDark: '#9d1c2e', colourLight: '#ff8fa3', helmet: '#ffd166' },
  { name: 'Mira',     colour: '#4361ee', colourDark: '#2b3a9e', colourLight: '#8ecbff', helmet: '#ffffff' },
  { name: 'Kiko',     colour: '#2a9d8f', colourDark: '#17665c', colourLight: '#8ff0dd', helmet: '#ffe9a8' },
  { name: 'Bram',     colour: '#f77f00', colourDark: '#b35400', colourLight: '#ffc46b', helmet: '#14213d' },
  { name: 'Sable',    colour: '#7209b7', colourDark: '#48046f', colourLight: '#c77dff', helmet: '#ffd6ff' },
  { name: 'Pippa',    colour: '#ef476f', colourDark: '#b81e4a', colourLight: '#ffb3c6', helmet: '#ffffff' },
  { name: 'Ondine',   colour: '#118ab2', colourDark: '#0a5a75', colourLight: '#7bf1ff', helmet: '#ffe9a8' },
  { name: 'Tomas',    colour: '#70b52e', colourDark: '#497a17', colourLight: '#c1f07a', helmet: '#14213d' },
];
const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
const DIFFICULTY = [
  { label: 'Cruise', aiSpeed: 0.90, aiSkill: 0.82 },
  { label: 'Cup', aiSpeed: 0.985, aiSkill: 0.94 },
  { label: 'Typhoon', aiSpeed: 1.05, aiSkill: 1.0 },
];

const G = {
  state: 'menu', time: 0, raceTime: 0, countdown: 0, lastCount: 4,
  trackDefs: TRACKS, menuTracks: TRACKS.map(buildTrack),
  menuTrack: 0, difficulty: 1, track: null, scenery: [], karts: [],
  itemBoxes: [], boostPads: [], slicks: [], gulls: [], particles: [], skids: [],
  camera: { x: 0, y: 0, zoom: 0.92 }, message: '', messageUntil: 0,
  itemInfo: ITEMS, cup: { active: false, raceIndex: 0, scores: new Array(8).fill(0) },
  buttons: [], rnd: seededRandom(20261223),
  pointsFor: (position) => POINTS[position - 1] || 1,
  cupLeaderName() {
    let best = 0;
    this.cup.scores.forEach((score, i) => { if (score > this.cup.scores[best]) best = i; });
    return `${RACERS[best].name} (${this.cup.scores[best]} pts)`;
  },
};

const keys = new Set();
const mouse = { x: VIEW_W / 2, y: VIEW_H / 2, down: false, seen: false };
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code); sound.unlock();
  if (e.code === 'KeyM') { sound.muted = !sound.muted; flash(sound.muted ? 'SOUND OFF' : 'SOUND ON'); }
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyR' && G.state === 'race') resetKartToTrack(G.karts[0]);
  if ((e.code === 'Space' || e.code === 'KeyE') && G.state === 'race') useItem(G.karts[0]);
  if (e.code === 'Enter' && G.state === 'menu') startRace(G.menuTrack);
});
addEventListener('keyup', (e) => keys.delete(e.code));
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * VIEW_W / r.width, y: (e.clientY - r.top) * VIEW_H / r.height };
}
canvas.addEventListener('pointermove', (e) => { Object.assign(mouse, canvasPos(e)); mouse.seen = true; });
canvas.addEventListener('pointerdown', (e) => {
  sound.unlock(); Object.assign(mouse, canvasPos(e)); mouse.down = true; mouse.seen = true;
  const hit = [...G.buttons].reverse().find((b) => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h);
  if (hit) { sound.click(); handleButton(hit); }
});
addEventListener('pointerup', () => { mouse.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function flash(message, seconds = 1.8) { G.message = message; G.messageUntil = G.time + seconds; }
function togglePause() {
  if (G.state === 'race' || G.state === 'countdown') { G.pausedFrom = G.state; G.state = 'paused'; }
  else if (G.state === 'paused') G.state = G.pausedFrom || 'race';
}
function handleButton(button) {
  if (button.action === 'track') { G.menuTrack = button.value; loadTrack(button.value); }
  if (button.action === 'difficulty') G.difficulty = button.value;
  if (button.action === 'start') { G.cup.active = false; startRace(G.menuTrack); }
  if (button.action === 'cup') {
    G.cup = { active: true, raceIndex: 0, scores: new Array(8).fill(0) };
    startRace(0);
  }
  if (button.action === 'resume') togglePause();
  if (button.action === 'menu') { G.state = 'menu'; G.cup.active = false; loadTrack(G.menuTrack); placeGrid(); }
  if (button.action === 'again') {
    if (G.cup.active && G.cup.raceIndex < 2) { G.cup.raceIndex++; startRace(G.cup.raceIndex); }
    else if (G.cup.active) { G.cup = { active: true, raceIndex: 0, scores: new Array(8).fill(0) }; startRace(0); }
    else startRace(G.menuTrack);
  }
}

function loadTrack(index) {
  G.menuTrack = index;
  G.track = G.menuTracks[index];
  G.scenery = buildScenery(G.track, 977 + index * 131);
  G.itemBoxes = makeItemBoxes(G.track);
  G.boostPads = makeBoostPads(G.track);
  G.slicks = []; G.gulls = []; G.particles = []; G.skids = [];
}

function makeKart(id) {
  const spec = RACERS[id];
  return {
    id, name: spec.name, isPlayer: id === 0,
    colour: spec.colour, colourDark: spec.colourDark, colourLight: spec.colourLight, helmet: spec.helmet,
    x: 0, y: 0, vx: 0, vy: 0, angle: 0, trackIndex: 0, lateral: 0,
    progress: 0, lap: 1, position: id + 1, lapStart: 0, lastLap: null, bestLap: null,
    item: null, roulette: 0, boost: 0, shield: 0, spin: 0, spinAngle: 0, slow: 0,
    drifting: false, driftDir: 0, driftCharge: 0, offTrack: false, wrongWay: false,
    finished: false, finishTime: null, aiOffset: 0, aiWobble: G.rnd() * 9, itemTimer: 2 + G.rnd() * 5,
    skill: 0.965 + G.rnd() * 0.07,
  };
}

// Staggered two-column grid just behind the finish line.
function placeGrid() {
  G.karts = RACERS.map((_, id) => makeKart(id));
  const m = G.track.samples.length;
  G.karts.forEach((kart, i) => {
    const row = Math.floor(i / 2), col = i % 2;
    const idx = ((m - 26 - row * 17) % m + m) % m;
    const s = G.track.samples[idx];
    kart.x = s.x + s.nx * (col ? 42 : -42);
    kart.y = s.y + s.ny * (col ? 42 : -42);
    kart.angle = Math.atan2(s.ty, s.tx);
    kart.trackIndex = idx;
    kart.progress = idx - m; // negative until the line is crossed
    kart.aiOffset = (col ? 34 : -34) + (G.rnd() - 0.5) * 22;
  });
  updatePositions();
  const p = G.karts[0];
  G.camera = { x: p.x, y: p.y, zoom: 0.92 };
}

function startRace(trackIndex) {
  loadTrack(trackIndex);
  G.rnd = seededRandom(20261223 + trackIndex * 77 + G.difficulty * 13);
  placeGrid();
  G.raceTime = 0; G.countdown = 3.4; G.lastCount = 4; G.state = 'countdown';
  flash(`${G.track.def.name} — ${G.track.def.laps} laps!`, 2.6);
}

function resetKartToTrack(kart) {
  const s = G.track.samples[kart.trackIndex];
  kart.x = s.x; kart.y = s.y; kart.vx = 0; kart.vy = 0;
  kart.angle = Math.atan2(s.ty, s.tx); kart.spin = 0;
  burst(kart.x, kart.y, '#9be7ff', 14, 130);
}

function burst(x, y, colour, count, speed = 170) {
  for (let i = 0; i < count; i++) {
    const a = G.rnd() * Math.PI * 2, v = speed * (0.35 + G.rnd() * 0.85);
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.55 + G.rnd() * 0.5,
                       maxLife: 1, size: 3 + G.rnd() * 5, colour });
  }
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// --- driving model: velocity with grip, so drifting is a real, controllable slide ---
function driveKart(kart, input, dt) {
  const speed = Math.hypot(kart.vx, kart.vy);
  const forwardX = Math.cos(kart.angle), forwardY = Math.sin(kart.angle);
  const forwardSpeed = kart.vx * forwardX + kart.vy * forwardY;
  const diff = DIFFICULTY[G.difficulty];
  let topSpeed = kart.isPlayer ? 462 : 462 * diff.aiSpeed * kart.skill;
  if (kart.offTrack) topSpeed *= 0.52;
  if (kart.boost > 0) topSpeed *= 1.42;
  if (kart.slow > 0) topSpeed *= 0.62;
  if (kart.spin > 0) { kart.spinAngle += dt * 13; kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt); return; }

  const steerAuthority = 2.55 * Math.min(1, Math.abs(forwardSpeed) / 150 + 0.22) * (forwardSpeed < -4 ? -1 : 1);
  const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && forwardSpeed > 235;
  if (wantDrift && !kart.drifting) { kart.drifting = true; kart.driftDir = Math.sign(input.steer); kart.driftCharge = 0; }
  if (kart.drifting) {
    if (!input.drift || forwardSpeed < 150) {
      if (kart.driftCharge >= 0.55) {
        kart.boost = Math.max(kart.boost, kart.driftCharge >= 1 ? 1.15 : 0.62);
        if (kart.isPlayer) { sound.boost(); flash(kart.driftCharge >= 1 ? '🔥 SUPER DRIFT BOOST!' : 'DRIFT BOOST!', 1.1); }
        burst(kart.x, kart.y, '#ffb703', 18, 210);
      }
      kart.drifting = false; kart.driftCharge = 0;
    } else {
      kart.driftCharge = Math.min(1.25, kart.driftCharge + dt * 0.72);
      kart.angle += kart.driftDir * 1.72 * dt;
      if (G.rnd() < 0.75) {
        G.particles.push({ x: kart.x - forwardX * 24, y: kart.y - forwardY * 24,
          vx: -kart.vx * 0.15 + (G.rnd() - 0.5) * 90, vy: -kart.vy * 0.15 + (G.rnd() - 0.5) * 90,
          life: 0.4, maxLife: 0.4, size: 4, colour: kart.driftCharge >= 1 ? '#ff7b54' : '#ffd166' });
      }
      G.skids.push({ x1: kart.x - forwardX * 18 - forwardY * 16, y1: kart.y - forwardY * 18 + forwardX * 16,
                     x2: kart.x - forwardX * 30 - forwardY * 16, y2: kart.y - forwardY * 30 + forwardX * 16, life: 5 });
      if (G.skids.length > 420) G.skids.splice(0, G.skids.length - 420);
    }
  }
  if (!kart.drifting) kart.angle += input.steer * steerAuthority * dt;

  const accel = kart.boost > 0 ? 620 : 405;
  if (input.throttle > 0 && forwardSpeed < topSpeed) {
    kart.vx += forwardX * accel * input.throttle * dt;
    kart.vy += forwardY * accel * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (forwardSpeed > 24) { kart.vx -= forwardX * 560 * dt; kart.vy -= forwardY * 560 * dt; }
    else if (forwardSpeed > -150) { kart.vx -= forwardX * 260 * dt; kart.vy -= forwardY * 260 * dt; }
  }
  // grip: kill sideways velocity (less while drifting, so the kart slides)
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  const fSpeed = kart.vx * fx + kart.vy * fy;
  const latX = kart.vx - fx * fSpeed, latY = kart.vy - fy * fSpeed;
  const grip = kart.drifting ? 2.1 : 8.5;
  kart.vx -= latX * Math.min(1, grip * dt);
  kart.vy -= latY * Math.min(1, grip * dt);
  const drag = kart.offTrack ? 1.15 : 0.34;
  kart.vx *= Math.pow(Math.exp(-drag), dt);
  kart.vy *= Math.pow(Math.exp(-drag), dt);
  if (speed > topSpeed * 1.5) { kart.vx *= 0.985; kart.vy *= 0.985; }
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
}

function playerInput() {
  let steer = 0, throttle = 0, brake = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) steer -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) steer += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) throttle = 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) brake = 1;
  if (mouse.down && mouse.seen) {
    // mouse steering: aim the kart at the pointer, throttle while held
    const p = G.karts[0];
    const worldX = G.camera.x + (mouse.x - VIEW_W / 2) / G.camera.zoom;
    const worldY = G.camera.y + (mouse.y - VIEW_H / 2) / G.camera.zoom;
    const desired = Math.atan2(worldY - p.y, worldX - p.x);
    steer = Math.max(-1, Math.min(1, angleDelta(desired, p.angle) * 2.2));
    throttle = 1;
  }
  return { steer, throttle, brake, drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyK') };
}

// AI: chase a lookahead point on a personal racing line, brake for curvature,
// dodge slicks, use items, and rubber-band gently so races stay alive.
function aiInput(kart, dt) {
  const m = G.track.samples.length;
  const speed = Math.hypot(kart.vx, kart.vy);
  const lookahead = Math.floor(16 + speed * 0.055);
  let targetIndex = (kart.trackIndex + lookahead) % m;
  let target = G.track.samples[targetIndex];
  let offset = kart.aiOffset + Math.sin(G.time * 0.55 + kart.aiWobble) * 20;
  // racing line: swing wide before a bend, clip the inside at its heart
  const aheadCurve = G.track.samples[(kart.trackIndex + 42) % m].curve;
  if (aheadCurve > 0.32) offset *= 0.35;
  let tx = target.x + target.nx * offset, ty = target.y + target.ny * offset;
  for (const slick of G.slicks) {
    const d = Math.hypot(slick.x - kart.x, slick.y - kart.y);
    if (d < 150) { tx += (kart.x - slick.x) * 0.9; ty += (kart.y - slick.y) * 0.9; }
  }
  const desired = Math.atan2(ty - kart.y, tx - kart.x);
  const steer = Math.max(-1, Math.min(1, angleDelta(desired, kart.angle) * 2.4));
  const curve = Math.max(...[18, 34, 52].map((k) => G.track.samples[(kart.trackIndex + k) % m].curve));
  const diff = DIFFICULTY[G.difficulty];
  let targetSpeed = 462 * diff.aiSpeed * kart.skill * (curve > 0.85 ? 0.58 : curve > 0.5 ? 0.74 : curve > 0.3 ? 0.88 : 1);
  const player = G.karts[0];
  const gap = (player.progress - kart.progress) / m; // laps behind the player
  if (gap > 0.07) targetSpeed *= 1.075; else if (gap < -0.07) targetSpeed *= 0.935;
  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed + 95 ? 1 : 0;
  const drift = Math.abs(steer) > 0.72 && speed > 300 && curve > 0.45;
  kart.itemTimer -= dt;
  if (kart.item && kart.roulette <= 0 && kart.itemTimer <= 0) {
    useItem(kart);
    kart.itemTimer = 3.5 + G.rnd() * 6;
  }
  return { steer, throttle, brake, drift };
}

function updateProgress(kart) {
  const m = G.track.samples.length;
  const near = nearestOnTrack(G.track, kart.x, kart.y, kart.trackIndex);
  let delta = near.index - kart.trackIndex;
  if (delta > m / 2) delta -= m;
  if (delta < -m / 2) delta += m;
  // shortcut users jump forward along the centreline; credit at most a sane step
  delta = Math.max(-90, Math.min(150, delta));
  const before = kart.progress;
  kart.progress += delta;
  kart.trackIndex = near.index;
  kart.lateral = near.lateral;
  kart.offTrack = Math.abs(near.lateral) > G.track.width / 2 + 6;
  // soft reef barrier: shortcuts (max ~230px off-line) stay open, the open sea does not
  if (Math.abs(near.lateral) > 300) {
    const sign = Math.sign(near.lateral);
    kart.x = near.sample.x + near.sample.nx * sign * 300;
    kart.y = near.sample.y + near.sample.ny * sign * 300;
    const outward = kart.vx * near.sample.nx * sign + kart.vy * near.sample.ny * sign;
    if (outward > 0) {
      kart.vx -= near.sample.nx * sign * outward * 1.4;
      kart.vy -= near.sample.ny * sign * outward * 1.4;
    }
    if (kart.isPlayer) flash('🪸 Reef barrier — back to the track!', 1.2);
  }
  const heading = Math.cos(kart.angle) * near.sample.tx + Math.sin(kart.angle) * near.sample.ty;
  kart.wrongWay = heading < -0.35 && Math.hypot(kart.vx, kart.vy) > 90;
  const lapBefore = Math.floor(before / m), lapAfter = Math.floor(kart.progress / m);
  if (lapAfter > lapBefore && kart.progress > 0) {
    kart.lap = lapAfter + 1;
    const lapTime = G.raceTime - kart.lapStart;
    kart.lapStart = G.raceTime;
    if (lapAfter >= 1) {
      kart.lastLap = lapTime;
      if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
    }
    if (kart.isPlayer && !kart.finished) {
      if (kart.lap === G.track.def.laps) { flash('🏁 FINAL LAP!', 2.2); sound.lap(); }
      else if (kart.lap <= G.track.def.laps) { flash(`LAP ${kart.lap} · ${formatTime(lapTime)}`, 2); sound.lap(); }
    }
    if (kart.lap > G.track.def.laps && !kart.finished) finishKart(kart);
  }
}

function finishKart(kart) {
  kart.finished = true;
  kart.finishTime = G.raceTime;
  burst(kart.x, kart.y, '#ffd166', 42, 260);
  burst(kart.x, kart.y, kart.colour, 30, 200);
  if (kart.isPlayer) {
    updatePositions();
    if (G.cup.active) G.karts.forEach((k) => { G.cup.scores[k.id] += G.pointsFor(k.position); });
    sound.fanfare();
    setTimeout(() => { if (G.state === 'race') G.state = 'results'; }, SHOT ? 0 : 1400);
    flash(kart.position === 1 ? '🏆 YOU WIN!' : `🏁 ${kart.position}${['st','nd','rd'][kart.position - 1] || 'th'} PLACE`, 3);
  }
}

function updatePositions() {
  const sorted = [...G.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => { kart.position = i + 1; });
}

function hitKart(kart, source) {
  if (kart.finished || kart.spin > 0) return;
  if (kart.shield > 0) {
    kart.shield = 0;
    burst(kart.x, kart.y, '#9be7ff', 22, 220);
    if (kart.isPlayer) { flash('🫧 SHIELD SAVED YOU!', 1.6); sound.shieldPop(); }
    return;
  }
  kart.spin = 1.05; kart.spinAngle = 0; kart.boost = 0; kart.drifting = false; kart.driftCharge = 0;
  burst(kart.x, kart.y, '#ffd166', 20, 200);
  if (kart.isPlayer) { flash(source === 'slick' ? '★ STARFISH SPIN!' : '➤ SEAGULL STRIKE!', 1.6); sound.hit(); }
  else if (source === 'gull') flash(`➤ ${kart.name} spun out!`, 1.4);
}

function useItem(kart) {
  if (!kart.item || kart.roulette > 0 || kart.spin > 0) return;
  const item = kart.item;
  kart.item = null;
  if (item === 'pearl') {
    kart.boost = Math.max(kart.boost, 1.5);
    burst(kart.x, kart.y, '#ffe9a8', 24, 240);
    if (kart.isPlayer) { flash('◉ PEARL BOOST!', 1.2); sound.boost(); }
  } else if (item === 'bubble') {
    kart.shield = 9;
    if (kart.isPlayer) flash('○ BUBBLE SHIELD UP', 1.2);
  } else if (item === 'slick') {
    const bx = kart.x - Math.cos(kart.angle) * 52, by = kart.y - Math.sin(kart.angle) * 52;
    G.slicks.push({ x: bx, y: by, rot: G.rnd() * 6, owner: kart.id, armAt: G.time + 0.9, life: 26 });
    if (kart.isPlayer) flash('★ STARFISH DROPPED', 1.2);
  } else if (item === 'gull') {
    const ahead = [...G.karts].filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0]
      || [...G.karts].filter((k) => k !== kart && !k.finished).sort((a, b) => b.progress - a.progress)[0];
    G.gulls.push({ x: kart.x + Math.cos(kart.angle) * 40, y: kart.y + Math.sin(kart.angle) * 40,
                   angle: kart.angle, target: ahead, owner: kart.id, life: 7 });
    if (kart.isPlayer) flash('➤ SEAGULL AWAY!', 1.2);
  } else if (item === 'anchor') {
    for (const rival of G.karts) if (rival !== kart && !rival.finished) {
      if (rival.shield > 0) { rival.shield = 0; burst(rival.x, rival.y, '#9be7ff', 12, 160); }
      else rival.slow = Math.max(rival.slow, 2.6);
    }
    burst(kart.x, kart.y, '#c4b5fd', 36, 300);
    flash(kart.isPlayer ? '⚓ ANCHOR SLAM! Rivals slowed' : `⚓ ${kart.name} dropped the anchor!`, 1.8);
    if (kart.isPlayer) sound.hit();
  }
}

function updatePickups(dt) {
  for (const box of G.itemBoxes) {
    if (!box.active) { box.respawn -= dt; if (box.respawn <= 0) box.active = true; continue; }
    for (const kart of G.karts) {
      if (kart.item || kart.roulette > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 46) {
        box.active = false; box.respawn = 6;
        kart.item = rollItem(kart.position, G.rnd);
        kart.roulette = kart.isPlayer ? 0.85 : 0.4;
        burst(box.x, box.y, '#9be7ff', 16, 180);
        if (kart.isPlayer) sound.pickup();
        break;
      }
    }
  }
  for (const kart of G.karts) {
    for (const pad of G.boostPads) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 62 && kart.boost < 0.7) {
        kart.boost = 0.95;
        if (kart.isPlayer) { flash('⚡ BOOST PAD!', 0.9); sound.boost(); }
      }
    }
  }
}

function updateHazards(dt) {
  for (const slick of G.slicks) {
    slick.life -= dt; slick.rot += dt * 0.7;
    if (G.time < slick.armAt) continue;
    for (const kart of G.karts) {
      if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < 40) {
        hitKart(kart, 'slick'); slick.life = 0; break;
      }
    }
  }
  G.slicks = G.slicks.filter((s) => s.life > 0);
  for (const gull of G.gulls) {
    gull.life -= dt;
    if (gull.target && !gull.target.finished) {
      const desired = Math.atan2(gull.target.y - gull.y, gull.target.x - gull.x);
      gull.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, angleDelta(desired, gull.angle)));
      if (Math.hypot(gull.target.x - gull.x, gull.target.y - gull.y) < 44) {
        hitKart(gull.target, 'gull'); gull.life = 0;
        burst(gull.x, gull.y, '#ffffff', 24, 220);
      }
    }
    gull.x += Math.cos(gull.angle) * 640 * dt;
    gull.y += Math.sin(gull.angle) * 640 * dt;
    if (G.rnd() < 0.6) G.particles.push({ x: gull.x, y: gull.y, vx: 0, vy: 24, life: 0.45, maxLife: 0.45, size: 3.5, colour: '#ffffff' });
  }
  G.gulls = G.gulls.filter((g) => g.life > 0);
}

function collideKarts() {
  for (let i = 0; i < G.karts.length; i++) for (let j = i + 1; j < G.karts.length; j++) {
    const a = G.karts[i], b = G.karts[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0.01 && d < 52) {
      const push = (52 - d) / 2, nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        a.vx += nx * rel * 0.55; a.vy += ny * rel * 0.55;
        b.vx -= nx * rel * 0.55; b.vy -= ny * rel * 0.55;
        if (Math.abs(rel) > 150) burst((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffffff', 8, 140);
      }
    }
  }
}

function stepRace(dt) {
  G.raceTime += dt;
  for (const kart of G.karts) {
    kart.boost = Math.max(0, kart.boost - dt);
    kart.shield = Math.max(0, kart.shield - dt);
    kart.spin = Math.max(0, kart.spin - dt);
    kart.slow = Math.max(0, kart.slow - dt);
    kart.roulette = Math.max(0, kart.roulette - dt);
    const input = kart.finished || params.has('auto')
      ? aiInput(kart, dt)
      : kart.isPlayer ? playerInput() : aiInput(kart, dt);
    driveKart(kart, input, dt);
    updateProgress(kart);
    if (kart.boost > 0 && G.rnd() < 0.8) {
      G.particles.push({ x: kart.x - Math.cos(kart.angle) * 30, y: kart.y - Math.sin(kart.angle) * 30,
        vx: -kart.vx * 0.25, vy: -kart.vy * 0.25, life: 0.35, maxLife: 0.35, size: 5, colour: '#ffb703' });
    }
    if (kart.offTrack && Math.hypot(kart.vx, kart.vy) > 140 && G.rnd() < 0.5) {
      G.particles.push({ x: kart.x, y: kart.y + 14, vx: (G.rnd() - 0.5) * 80, vy: 40,
        life: 0.5, maxLife: 0.5, size: 5, colour: '#f2d492' });
    }
  }
  collideKarts();
  updatePickups(dt);
  updateHazards(dt);
  updatePositions();
  // AI finishers keep cruising; once the player is home the results take over.
  const p = G.karts[0];
  const lookX = p.x + p.vx * 0.34, lookY = p.y + p.vy * 0.34;
  G.camera.x += (lookX - G.camera.x) * Math.min(1, dt * 4.2);
  G.camera.y += (lookY - G.camera.y) * Math.min(1, dt * 4.2);
  const targetZoom = p.boost > 0 ? 0.84 : 0.92;
  G.camera.zoom += (targetZoom - G.camera.zoom) * Math.min(1, dt * 2.4);
  sound.setEngine(Math.min(1, Math.hypot(p.vx, p.vy) / 560), G.state === 'race');
}

function stepParticles(dt) {
  for (const p of G.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; p.life -= dt; }
  G.particles = G.particles.filter((p) => p.life > 0);
  for (const mark of G.skids) mark.life -= dt;
  G.skids = G.skids.filter((mark) => mark.life > 0);
}

// --- screenshot staging: real game states, arranged deterministically ---
function stageShot(name) {
  G.rnd = seededRandom(424242);
  if (name === 'menu') { loadTrack(0); placeGrid(); G.state = 'menu'; return; }
  startRace(name === 'items' ? 0 : 0);
  const m = G.track.samples.length;
  const place = (kart, fraction, lateral, speed) => {
    const idx = ((Math.floor(fraction * m) % m) + m) % m, s = G.track.samples[idx];
    kart.x = s.x + s.nx * lateral; kart.y = s.y + s.ny * lateral;
    kart.angle = Math.atan2(s.ty, s.tx);
    kart.vx = s.tx * speed; kart.vy = s.ty * speed;
    kart.trackIndex = idx; kart.progress = idx + (kart.lap - 1) * m;
  };
  if (name === 'grid') {
    G.state = 'countdown'; G.countdown = 2.4; G.raceTime = 0;
    // pull the camera back so the whole grid + gantry reads in one frame
    const s = G.track.samples[0];
    G.camera = { x: s.x - s.tx * 330, y: s.y - s.ty * 330, zoom: 0.62 };
    flash('8 karts on the grid!', 99);
  } else if (name === 'race') {
    // cover: final lap, player leading with boost, rivals + item boxes + gantry in frame
    G.state = 'race'; G.raceTime = 38.4;
    G.karts.forEach((kart, i) => {
      kart.lap = 3; kart.lapStart = 34.1; kart.bestLap = 16.8;
      place(kart, 0.965 - i * 0.011, [-30, 38, -52, 18, -8, 55, -44, 30][i], 430 - i * 14);
    });
    const p = G.karts[0];
    p.boost = 1.2; p.item = 'gull'; p.driftCharge = 0;
    G.karts[1].shield = 6; G.karts[2].item = 'pearl';
    for (const lateral of [-52, 0, 52]) {
      const s2 = G.track.samples[Math.floor(0.022 * m)];
      G.itemBoxes.push({ x: s2.x + s2.nx * lateral, y: s2.y + s2.ny * lateral, active: true, respawn: 0, spin: lateral });
    }
    G.camera = { x: p.x + Math.cos(p.angle) * 60, y: p.y + Math.sin(p.angle) * 60, zoom: 0.9 };
    flash('🏁 FINAL LAP!', 99);
    updatePositions();
  } else if (name === 'items') {
    G.state = 'race'; G.raceTime = 29.7;
    const fractions = [0.368, 0.392, 0.384, 0.356, 0.346, 0.336, 0.326, 0.316];
    G.karts.forEach((kart, i) => {
      kart.lap = 2; kart.lapStart = 17.9; kart.bestLap = 17.9;
      place(kart, fractions[i], [0, -46, 44, -20, 26, -58, 58, 6][i], 405 - i * 10);
    });
    const p = G.karts[0];
    p.item = 'anchor'; p.boost = 0.8;
    G.karts[1].shield = 7; G.karts[3].spin = 0.7; G.karts[3].spinAngle = 1.9;
    // a seagull mid-flight toward the leader, slicks behind the pack
    G.gulls.push({ x: p.x + Math.cos(p.angle) * 190, y: p.y + Math.sin(p.angle) * 190 - 40,
                   angle: p.angle, target: G.karts[1], owner: 0, life: 9 });
    const s = G.track.samples[Math.floor(0.345 * m)];
    G.slicks.push({ x: s.x + s.nx * 30, y: s.y + s.ny * 30, rot: 1.2, owner: 2, armAt: 0, life: 99 });
    G.camera = { x: p.x + Math.cos(p.angle) * 40, y: p.y + Math.sin(p.angle) * 40, zoom: 0.8 };
    flash('Comeback items!', 99);
    updatePositions();
  } else if (name === 'finish') {
    G.state = 'results'; G.raceTime = 52.6;
    G.karts.forEach((kart, i) => {
      kart.lap = 4; kart.bestLap = 16.8 + i * 0.4;
      place(kart, 0.02 - i * 0.012, [-24, 40, -50, 16, -6, 54, -40, 28][i], 300 - i * 16);
      kart.finished = i < 5;
      kart.finishTime = kart.finished ? 52.6 + i * 1.1 : null;
    });
    G.cup = { active: true, raceIndex: 0, scores: [15, 12, 10, 8, 6, 4, 2, 1] };
    const p = G.karts[0];
    G.camera = { x: p.x, y: p.y, zoom: 0.88 };
    for (let i = 0; i < 90; i++) {
      G.particles.push({ x: p.x + (G.rnd() - 0.5) * 900, y: p.y - 320 + G.rnd() * 420,
        vx: (G.rnd() - 0.5) * 60, vy: 40 + G.rnd() * 90, life: 2.4, maxLife: 2.4,
        size: 4 + G.rnd() * 5, colour: ['#ffd166', '#ff8fa3', '#7bf1ff', '#7bf1a8'][i % 4] });
    }
    updatePositions();
  }
  G.messageUntil = G.time + 99;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
  last = now;
  G.time += dt;
  G.buttons = [];
  if (SHOT) { stepParticles(Math.min(dt, 0.016)); }
  else if (G.state === 'countdown') {
    G.countdown -= dt;
    const n = Math.ceil(G.countdown);
    if (n !== G.lastCount && n >= 0) { G.lastCount = n; sound.count(n === 0); }
    if (G.countdown <= 0) { G.state = 'race'; flash('GO! GO! GO!', 1.1); }
    stepParticles(dt);
  } else if (G.state === 'race') {
    stepRace(dt); stepParticles(dt);
  } else if (G.state === 'results' || G.state === 'menu') {
    stepParticles(dt);
    if (G.state === 'menu') { /* slow pan over the reef behind the menu */ }
  }
  if (G.state === 'menu') drawMenu(ctx, G, G.buttons);
  else if (G.state === 'results') drawResults(ctx, G, G.buttons);
  else {
    drawWorld(ctx, G, G.camera);
    drawHUD(ctx, G);
    if (G.state === 'paused') drawPaused(ctx, G, G.buttons);
  }
  requestAnimationFrame(frame);
}

window.TidewheelGP = G; // debug / attract-mode handle
loadTrack(0);
placeGrid();
if (SHOT) stageShot(SHOT);
else if (params.has('auto')) startRace(0);
requestAnimationFrame(frame);
