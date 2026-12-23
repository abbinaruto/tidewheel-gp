// Tidewheel GP renderer: dusk-reef world, readable karts, race HUD, menus and podium.
// Everything is drawn with canvas paths — no images, so the game plays fully offline.

export const VIEW_W = 1280, VIEW_H = 720;
const FONT = '"Trebuchet MS", Verdana, sans-serif';

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, str, x, y, size, colour = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(3,24,38,.55)'; ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = colour; ctx.fillText(str, x, y);
}
function panel(ctx, x, y, w, h, alpha = 0.72) {
  roundRect(ctx, x, y, w, h, 16); ctx.fillStyle = `rgba(4,32,48,${alpha})`; ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,.65)'; ctx.lineWidth = 2; ctx.stroke();
}

function drawSceneryItem(ctx, item, theme, time) {
  ctx.save(); ctx.translate(item.x, item.y); ctx.scale(item.scale, item.scale); ctx.rotate(item.rot * 0.06);
  if (item.kind === 'palm' || item.kind === 'mangrove') {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, 18); ctx.quadraticCurveTo(8, -14, 2, -34); ctx.stroke();
    ctx.strokeStyle = item.kind === 'palm' ? '#2fae72' : '#1f7a4d'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + item.hue * 2;
      ctx.beginPath(); ctx.moveTo(2, -34);
      ctx.quadraticCurveTo(2 + Math.cos(a) * 30, -34 + Math.sin(a) * 22 - 12, 2 + Math.cos(a) * 52, -34 + Math.sin(a) * 34 + 8); ctx.stroke();
    }
    ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.arc(-4, -28, 7, 0, 7); ctx.arc(9, -27, 6, 0, 7); ctx.fill();
  } else if (item.kind === 'coral') {
    ctx.strokeStyle = item.hue > 0.5 ? '#ff8fa3' : '#ff7b54'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const [dx, dy] of [[0, -26], [-15, -14], [15, -17], [-8, -32], [11, -34]]) {
      ctx.beginPath(); ctx.moveTo(0, 14); ctx.quadraticCurveTo(dx * 0.4, -6, dx, dy); ctx.stroke();
      ctx.fillStyle = '#ffd6e0'; ctx.beginPath(); ctx.arc(dx, dy, 6, 0, 7); ctx.fill();
    }
  } else if (item.kind === 'lantern') {
    const glow = ctx.createRadialGradient(0, -26, 2, 0, -26, 52);
    glow.addColorStop(0, 'rgba(255,214,120,.75)'); glow.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -26, 52, 0, 7); ctx.fill();
    ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 20); ctx.lineTo(0, -34); ctx.stroke();
    ctx.fillStyle = '#ffb703'; roundRect(ctx, -13, -46, 26, 30, 8); ctx.fill();
    ctx.fillStyle = '#fff3c4'; roundRect(ctx, -8, -41, 16, 20, 5); ctx.fill();
    ctx.fillStyle = '#8a3b2e'; ctx.beginPath(); ctx.moveTo(-17, -46); ctx.lineTo(0, -60); ctx.lineTo(17, -46); ctx.closePath(); ctx.fill();
  } else if (item.kind === 'hut') {
    ctx.fillStyle = '#a9744f'; roundRect(ctx, -34, -12, 68, 44, 6); ctx.fill();
    ctx.fillStyle = '#7c4a2d'; ctx.beginPath(); ctx.moveTo(-44, -10); ctx.lineTo(0, -46); ctx.lineTo(44, -10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; roundRect(ctx, -10, 2, 20, 26, 4); ctx.fill();
  } else {
    ctx.fillStyle = '#7d8a99'; ctx.beginPath();
    ctx.moveTo(-34, 16); ctx.lineTo(-18, -22); ctx.lineTo(8, -34); ctx.lineTo(34, -8); ctx.lineTo(26, 16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath();
    ctx.moveTo(-18, -22); ctx.lineTo(8, -34); ctx.lineTo(14, -8); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function traceTrack(ctx, track, offset = 0) {
  const s = track.samples;
  ctx.beginPath();
  s.forEach((p, i) => {
    const x = p.x + p.nx * offset, y = p.y + p.ny * offset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

export function drawWorld(ctx, G, cam) {
  const { track } = G, theme = track.def.theme;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, theme.water); grad.addColorStop(1, theme.waterDeep);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(VIEW_W / 2 - cam.x * cam.zoom, VIEW_H / 2 - cam.y * cam.zoom);
  ctx.scale(cam.zoom, cam.zoom);
  // water sparkles (deterministic grid, twinkles with time)
  ctx.fillStyle = 'rgba(255,255,255,.16)';
  const gx = Math.floor((cam.x - 900) / 150), gy = Math.floor((cam.y - 620) / 150);
  for (let i = gx; i < gx + 14; i++) for (let j = gy; j < gy + 10; j++) {
    const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5, f = h - Math.floor(h);
    if (f > 0.45) { ctx.beginPath(); ctx.ellipse(i * 150 + f * 90, j * 150 + f * 60, 16 + f * 18, 3.5, 0.2, 0, 7); ctx.fill(); }
  }
  // sandy island bed, grass rim, then the road ribbon
  ctx.lineJoin = 'round';
  traceTrack(ctx, track); ctx.strokeStyle = theme.sand; ctx.lineWidth = track.width + 92; ctx.stroke();
  traceTrack(ctx, track); ctx.strokeStyle = theme.grass; ctx.lineWidth = track.width + 44; ctx.stroke();
  traceTrack(ctx, track); ctx.strokeStyle = theme.roadEdge; ctx.lineWidth = track.width + 14; ctx.stroke();
  traceTrack(ctx, track); ctx.strokeStyle = theme.road; ctx.lineWidth = track.width; ctx.stroke();
  // shortcut ribbon (the discoverable cut)
  const sc = track.def.shortcut, a = track.samples[Math.floor(sc.from * track.samples.length)];
  const b = track.samples[Math.floor(sc.to * track.samples.length)];
  ctx.strokeStyle = 'rgba(242,212,146,.9)'; ctx.lineWidth = track.width * 0.52; ctx.setLineDash([26, 20]);
  ctx.beginPath(); ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo((a.x + b.x) / 2 + (b.y - a.y) * 0.12, (a.y + b.y) / 2 - (b.x - a.x) * 0.12, b.x, b.y); ctx.stroke();
  ctx.setLineDash([]);
  // centre dashes + edge kerbs
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 5; ctx.setLineDash([34, 42]);
  traceTrack(ctx, track); ctx.stroke(); ctx.setLineDash([]);
  for (const side of [-1, 1]) {
    const s = track.samples;
    for (let i = 0; i < s.length; i += 8) {
      const p = s[i], q = s[(i + 8) % s.length], off = side * (track.width / 2 + 4);
      ctx.strokeStyle = (i / 8) % 2 ? '#e63946' : '#f8f9fa'; ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(p.x + p.nx * off, p.y + p.ny * off); ctx.lineTo(q.x + q.nx * off, q.y + q.ny * off); ctx.stroke();
    }
  }
  // start/finish chequers + gantry
  drawFinishLine(ctx, track);
  for (const item of G.scenery) {
    if (Math.abs(item.x - cam.x) < 1050 && Math.abs(item.y - cam.y) < 760) drawSceneryItem(ctx, item, theme, G.time);
  }
  for (const pad of G.boostPads) drawBoostPad(ctx, pad, G.time);
  for (const slick of G.slicks) drawSlick(ctx, slick);
  for (const box of G.itemBoxes) if (box.active) drawItemBox(ctx, box, G.time);
  // skid marks under karts
  ctx.strokeStyle = 'rgba(10,16,24,.45)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  for (const mark of G.skids) { ctx.beginPath(); ctx.moveTo(mark.x1, mark.y1); ctx.lineTo(mark.x2, mark.y2); ctx.stroke(); }
  for (const kart of [...G.karts].sort((p, q) => p.y - q.y)) drawKart(ctx, kart, G.time);
  for (const gull of G.gulls) drawGull(ctx, gull, G.time);
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawFinishLine(ctx, track) {
  const s = track.samples[0];
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.ty, s.tx));
  const w = track.width, cell = w / 8;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#14213d' : '#ffffff';
    ctx.fillRect(-cell * 0.75 + r * cell * 0.5, -w / 2 + c * cell, cell * 0.5, cell);
  }
  // gantry posts + banner across the line
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#8a3b2e'; roundRect(ctx, -9, side * (w / 2 + 16) - 9, 18, 18, 5); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, side * (w / 2 + 16), 8, 0, 7); ctx.fill();
  }
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#e63946'; roundRect(ctx, -w / 2 - 8, -30, w + 16, 34, 9); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, '★ TIDEWHEEL GP ★', 0, -12, 25, '#ffffff', 'center', 900);
  ctx.restore();
}

function drawBoostPad(ctx, pad, time) {
  ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
  const pulse = 0.75 + Math.sin(time * 6) * 0.25;
  ctx.fillStyle = `rgba(255,150,40,${0.28 * pulse})`; roundRect(ctx, -40, -52, 80, 104, 16); ctx.fill();
  ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  for (const dx of [-24, 4]) {
    ctx.beginPath(); ctx.moveTo(dx, -34); ctx.lineTo(dx + 30, 0); ctx.lineTo(dx, 34); ctx.lineTo(dx + 12, 0); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3.4 + box.spin) * 6;
  ctx.save(); ctx.translate(box.x, box.y + bob); ctx.rotate(Math.sin(time * 2 + box.spin) * 0.22);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
  glow.addColorStop(0, 'rgba(155,231,255,.8)'); glow.addColorStop(1, 'rgba(155,231,255,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 52, 0, 7); ctx.fill();
  const g = ctx.createLinearGradient(-24, -24, 24, 24);
  g.addColorStop(0, '#7bf1ff'); g.addColorStop(0.55, '#4361ee'); g.addColorStop(1, '#b5179e');
  ctx.fillStyle = g; roundRect(ctx, -25, -25, 50, 50, 12); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5; ctx.stroke();
  text(ctx, '?', 0, 2, 36, '#ffffff', 'center', 900);
  ctx.restore();
}

function drawSlick(ctx, slick) {
  ctx.save(); ctx.translate(slick.x, slick.y); ctx.rotate(slick.rot);
  ctx.fillStyle = 'rgba(255,120,80,.9)';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, r = i % 2 ? 13 : 27;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe0d1'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill();
  ctx.restore();
}

function drawGull(ctx, gull, time) {
  ctx.save(); ctx.translate(gull.x, gull.y); ctx.rotate(gull.angle);
  const flap = Math.sin(time * 22) * 14;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(0, 0, 20, 10, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-2, 0); ctx.quadraticCurveTo(-12, -26 - flap, -30, -30 - flap);
  ctx.quadraticCurveTo(-12, -10, 4, -4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-2, 0); ctx.quadraticCurveTo(-12, 26 + flap, -30, 30 + flap);
  ctx.quadraticCurveTo(-12, 10, 4, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.moveTo(18, -3); ctx.lineTo(32, 0); ctx.lineTo(18, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#14213d'; ctx.beginPath(); ctx.arc(11, -3, 3, 0, 7); ctx.fill();
  ctx.restore();
}

export function drawKart(ctx, kart, time) {
  ctx.save(); ctx.translate(kart.x, kart.y);
  ctx.fillStyle = 'rgba(3,20,32,.38)'; ctx.beginPath(); ctx.ellipse(4, 10, 34, 20, 0, 0, 7); ctx.fill();
  ctx.rotate(kart.angle + (kart.spin > 0 ? kart.spinAngle : 0));
  // boost flames
  if (kart.boost > 0) {
    const f = 26 + Math.sin(time * 42 + kart.id) * 10;
    const g = ctx.createLinearGradient(-26, 0, -26 - f - 22, 0);
    g.addColorStop(0, '#fff3c4'); g.addColorStop(0.45, '#ffb703'); g.addColorStop(1, 'rgba(230,57,70,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-24, -11); ctx.lineTo(-26 - f - 24, 0); ctx.lineTo(-24, 11); ctx.closePath(); ctx.fill();
  }
  // wheels
  ctx.fillStyle = '#14213d';
  for (const [wx, wy] of [[16, -21], [16, 21], [-17, -22], [-17, 22]]) { roundRect(ctx, wx - 10, wy - 7, 20, 14, 5); ctx.fill(); }
  ctx.fillStyle = '#e9ecef';
  for (const [wx, wy] of [[16, -21], [16, 21], [-17, -22], [-17, 22]]) { ctx.beginPath(); ctx.arc(wx, wy, 4.5, 0, 7); ctx.fill(); }
  // body + nose + spoiler
  const body = ctx.createLinearGradient(-26, -18, 30, 18);
  body.addColorStop(0, kart.colourDark); body.addColorStop(0.55, kart.colour); body.addColorStop(1, kart.colourLight);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-26, -15); ctx.quadraticCurveTo(6, -21, 26, -10); ctx.quadraticCurveTo(38, 0, 26, 10);
  ctx.quadraticCurveTo(6, 21, -26, 15); ctx.quadraticCurveTo(-33, 0, -26, -15); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = kart.colourDark; roundRect(ctx, -34, -24, 12, 48, 5); ctx.fill();
  ctx.fillStyle = '#ffffff'; roundRect(ctx, -14, -13, 30, 26, 9); ctx.fill();
  // driver: suit + helmet with visor
  ctx.fillStyle = kart.colourDark; ctx.beginPath(); ctx.arc(-2, 0, 13, 0, 7); ctx.fill();
  ctx.fillStyle = kart.helmet; ctx.beginPath(); ctx.arc(3, 0, 11.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#14213d'; ctx.beginPath(); ctx.ellipse(9, 0, 6, 8.5, 0, -1.2, 1.2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(3, 0, 11.5, -0.7, 0.7); ctx.stroke();
  // race number roundel
  ctx.fillStyle = '#14213d'; ctx.beginPath(); ctx.arc(-19, 0, 8.5, 0, 7); ctx.fill();
  text(ctx, String(kart.id + 1), -19, 1, 12, '#ffffff', 'center', 900);
  ctx.restore();
  if (kart.shield > 0) {
    ctx.save(); ctx.translate(kart.x, kart.y);
    ctx.strokeStyle = 'rgba(155,231,255,.95)'; ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(155,231,255,.18)';
    ctx.beginPath(); ctx.arc(0, 0, 46 + Math.sin(time * 5) * 3, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 40, -2.4, -1.5); ctx.stroke();
    ctx.restore();
  }
  if (kart.spin > 0) {
    ctx.save(); ctx.translate(kart.x, kart.y - 46);
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + (i / 3) * Math.PI * 2;
      text(ctx, '★', Math.cos(a) * 22, Math.sin(a) * 7, 20, '#ffd166', 'center', 900);
    }
    ctx.restore();
  }
  // name tag for rivals, arrow for the player
  if (kart.isPlayer) {
    ctx.save(); ctx.translate(kart.x, kart.y - 58 + Math.sin(time * 5) * 4);
    ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#14213d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(-13, -8); ctx.lineTo(13, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  } else {
    text(ctx, kart.name, kart.x, kart.y - 50, 15, 'rgba(255,255,255,.92)', 'center', 800);
  }
}

export function formatTime(sec) {
  if (!isFinite(sec) || sec == null) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export function drawHUD(ctx, G) {
  const player = G.karts[0];
  // lap + clock, top-left
  panel(ctx, 18, 16, 252, 92);
  text(ctx, `LAP ${Math.min(player.lap, G.track.def.laps)}/${G.track.def.laps}`, 36, 44, 36, '#ffd166');
  text(ctx, `${formatTime(G.raceTime)}   BEST ${formatTime(player.bestLap)}`, 36, 82, 19, '#dff6ff');
  // position, top-right
  panel(ctx, VIEW_W - 218, 16, 200, 92);
  text(ctx, ORDINALS[player.position - 1] || `${player.position}th`, VIEW_W - 118, 50, 46, '#ffffff', 'center', 900);
  text(ctx, `of ${G.karts.length} karts`, VIEW_W - 118, 88, 17, '#9be7ff', 'center');
  // live standings, right edge
  panel(ctx, VIEW_W - 218, 120, 200, 8 * 27 + 18, 0.58);
  [...G.karts].sort((a, b) => a.position - b.position).forEach((kart, i) => {
    const y = 142 + i * 27;
    ctx.fillStyle = kart.colour; ctx.beginPath(); ctx.arc(VIEW_W - 192, y, 8, 0, 7); ctx.fill();
    text(ctx, `${kart.position}. ${kart.name}`, VIEW_W - 176, y, 17, kart.isPlayer ? '#ffd166' : '#eaf6ff');
    if (kart.finished) text(ctx, '🏁', VIEW_W - 36, y, 16, '#fff', 'center');
  });
  drawMinimap(ctx, G);
  // item slot + speed, bottom-right
  panel(ctx, VIEW_W - 234, VIEW_H - 128, 216, 110);
  const item = player.item ? G.itemInfo[player.item] : null;
  ctx.strokeStyle = item ? item.colour : 'rgba(255,255,255,.35)'; ctx.lineWidth = 3;
  roundRect(ctx, VIEW_W - 216, VIEW_H - 112, 64, 64, 14); ctx.stroke();
  if (player.roulette > 0) text(ctx, '?', VIEW_W - 184, VIEW_H - 78, 42, '#9be7ff', 'center', 900);
  else if (item) text(ctx, item.icon, VIEW_W - 184, VIEW_H - 78, 40, item.colour, 'center', 900);
  text(ctx, item && player.roulette <= 0 ? item.name : 'ITEM', VIEW_W - 142, VIEW_H - 92, 15, '#ffffff');
  text(ctx, 'SPACE to use', VIEW_W - 142, VIEW_H - 66, 14, '#9be7ff');
  const kmh = Math.round(Math.hypot(player.vx, player.vy) * 0.42);
  text(ctx, `${kmh}`, VIEW_W - 92, VIEW_H - 34, 30, '#ffd166', 'right', 900);
  text(ctx, 'km/h', VIEW_W - 84, VIEW_H - 32, 15, '#dff6ff');
  if (player.driftCharge > 0.05) {
    panel(ctx, VIEW_W / 2 - 130, VIEW_H - 58, 260, 34, 0.6);
    ctx.fillStyle = player.driftCharge >= 1 ? '#ff7b54' : '#ffd166';
    roundRect(ctx, VIEW_W / 2 - 118, VIEW_H - 48, 236 * Math.min(1, player.driftCharge), 14, 7); ctx.fill();
    text(ctx, player.driftCharge >= 1 ? 'DRIFT BOOST READY!' : 'DRIFT…', VIEW_W / 2, VIEW_H - 40, 14, '#14213d', 'center', 900);
  }
  if (G.message && G.messageUntil > G.time) {
    text(ctx, G.message, VIEW_W / 2, 92, 38, '#ffd166', 'center', 900);
  }
  if (G.state === 'countdown') {
    const n = Math.ceil(G.countdown);
    text(ctx, G.countdown > 0.15 ? String(Math.min(3, n)) : 'GO!', VIEW_W / 2, VIEW_H / 2 - 120, 120,
         G.countdown > 0.15 ? '#ffffff' : '#7bf1a8', 'center', 900);
    text(ctx, `${G.track.def.name} · ${G.track.def.laps} laps · beat 7 rivals`, VIEW_W / 2, VIEW_H / 2 - 34, 26, '#dff6ff', 'center');
  }
  if (player.wrongWay) text(ctx, '⚠ WRONG WAY!', VIEW_W / 2, 150, 40, '#ff5964', 'center', 900);
}

function drawMinimap(ctx, G) {
  const x = 18, y = VIEW_H - 218, w = 232, h = 200, { bounds } = G.track;
  panel(ctx, x, y, w, h, 0.62);
  const sx = (w - 36) / (bounds.maxX - bounds.minX), sy = (h - 36) / (bounds.maxY - bounds.minY);
  const s = Math.min(sx, sy);
  const px = (wx) => x + w / 2 + (wx - (bounds.minX + bounds.maxX) / 2) * s;
  const py = (wy) => y + h / 2 + (wy - (bounds.minY + bounds.maxY) / 2) * s;
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  ctx.beginPath();
  G.track.samples.forEach((p, i) => { if (i % 4) return; const X = px(p.x), Y = py(p.y); if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y); });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.stroke();
  const start = G.track.samples[0];
  ctx.fillStyle = '#ffffff'; ctx.fillRect(px(start.x) - 5, py(start.y) - 5, 10, 10);
  for (const kart of G.karts) {
    ctx.fillStyle = kart.colour; ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,.5)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(px(kart.x), py(kart.y), kart.isPlayer ? 7 : 5.5, 0, 7); ctx.fill(); ctx.stroke();
  }
  text(ctx, G.track.def.name.toUpperCase(), x + w / 2, y + h - 15, 14, '#9be7ff', 'center', 900);
}

export function drawMenu(ctx, G, buttons) {
  drawWorld(ctx, G, { x: 0, y: 0, zoom: 0.34 });
  ctx.fillStyle = 'rgba(3,24,38,.42)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '🌊 TIDEWHEEL GP 🏮', VIEW_W / 2, 86, 76, '#ffd166', 'center', 900);
  text(ctx, 'Lantern Reef Kart Cup — drift, boost and out-item 7 rivals over 3 laps', VIEW_W / 2, 142, 25, '#eaf6ff', 'center');
  G.trackDefs.forEach((def, i) => {
    const x = 92 + i * 376, y = 196, w = 348, h = 252, selected = G.menuTrack === i;
    panel(ctx, x, y, w, h, selected ? 0.88 : 0.66);
    if (selected) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 5; roundRect(ctx, x, y, w, h, 16); ctx.stroke(); }
    // mini circuit outline inside the card
    const built = G.menuTracks[i], { bounds } = built;
    const s = Math.min((w - 70) / (bounds.maxX - bounds.minX), 118 / (bounds.maxY - bounds.minY));
    ctx.strokeStyle = def.theme.roadEdge; ctx.lineWidth = 9; ctx.lineJoin = 'round'; ctx.beginPath();
    built.samples.forEach((p, j) => {
      if (j % 6) return;
      const X = x + w / 2 + (p.x - (bounds.minX + bounds.maxX) / 2) * s;
      const Y = y + 86 + (p.y - (bounds.minY + bounds.maxY) / 2) * s;
      if (j === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    });
    ctx.closePath(); ctx.stroke();
    text(ctx, def.name, x + w / 2, y + 168, 29, '#ffffff', 'center', 900);
    text(ctx, def.tagline, x + w / 2, y + 202, 15.5, '#cfeeff', 'center', 700);
    text(ctx, `${def.laps} laps · shortcut: ${def.shortcut.label}`, x + w / 2, y + 228, 15, '#ffd166', 'center', 800);
    buttons.push({ x, y, w, h, action: 'track', value: i });
  });
  const diffs = ['Cruise', 'Cup', 'Typhoon'];
  diffs.forEach((label, i) => {
    const x = VIEW_W / 2 - 330 + i * 228, y = 478, w = 204, h = 58;
    panel(ctx, x, y, w, h, G.difficulty === i ? 0.92 : 0.6);
    if (G.difficulty === i) { ctx.strokeStyle = '#7bf1a8'; ctx.lineWidth = 4; roundRect(ctx, x, y, w, h, 16); ctx.stroke(); }
    text(ctx, `${label}${i === 1 ? ' ★' : ''}`, x + w / 2, y + 30, 25, '#ffffff', 'center', 900);
    buttons.push({ x, y, w, h, action: 'difficulty', value: i });
  });
  const bx = VIEW_W / 2 - 190, by = 562, bw = 380, bh = 72;
  ctx.fillStyle = '#e63946'; roundRect(ctx, bx, by, bw, bh, 20); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.stroke();
  text(ctx, '🏁  START RACE', VIEW_W / 2, by + 38, 36, '#ffffff', 'center', 900);
  buttons.push({ x: bx, y: by, w: bw, h: bh, action: 'start' });
  const cx = VIEW_W / 2 + 220, cy = 562;
  panel(ctx, cx, cy, 300, 72, 0.75);
  text(ctx, '🏆 3-RACE CUP', cx + 150, cy + 38, 27, '#ffd166', 'center', 900);
  buttons.push({ x: cx, y: cy, w: 300, h: 72, action: 'cup' });
  text(ctx, 'WASD / arrows drive · SHIFT drift (release = boost) · SPACE item · mouse steers · P pause · R reset · M mute',
       VIEW_W / 2, 678, 19, '#dff6ff', 'center', 700);
}

export function drawResults(ctx, G, buttons) {
  drawWorld(ctx, G, G.camera);
  ctx.fillStyle = 'rgba(3,24,38,.55)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const player = G.karts[0];
  text(ctx, player.position === 1 ? '🏆 YOU WIN THE RACE!' : `🏁 FINISHED ${ORDINALS[player.position - 1]}`,
       VIEW_W / 2, 74, 58, '#ffd166', 'center', 900);
  // podium: top three karts on steps
  const order = [...G.karts].sort((a, b) => a.position - b.position);
  const steps = [[VIEW_W / 2 - 110, 238, 220, 120], [VIEW_W / 2 - 330, 282, 200, 76], [VIEW_W / 2 + 130, 300, 200, 58]];
  const podiumOrder = [order[0], order[1], order[2]];
  steps.forEach(([x, y, w, h], i) => {
    const kart = podiumOrder[i];
    ctx.fillStyle = ['#ffd166', '#cfd8dc', '#e0a370'][i]; roundRect(ctx, x, y, w, h, 10); ctx.fill();
    text(ctx, String(i + 1), x + w / 2, y + 34, 40, '#14213d', 'center', 900);
    if (kart) {
      const ghost = { ...kart, name: '', x: x + w / 2, y: y - 40, angle: -Math.PI / 2, spin: 0, shield: 0, boost: i === 0 ? 1 : 0, isPlayer: false };
      drawKart(ctx, ghost, G.time);
      text(ctx, kart.name, x + w / 2, y - 96, 24, kart.isPlayer ? '#ffd166' : '#ffffff', 'center', 900);
    }
  });
  panel(ctx, VIEW_W / 2 - 330, 384, 660, 218, 0.82);
  order.forEach((kart, i) => {
    const y = 410 + i * 24;
    ctx.fillStyle = kart.colour; ctx.beginPath(); ctx.arc(VIEW_W / 2 - 292, y, 8, 0, 7); ctx.fill();
    text(ctx, `${kart.position}. ${kart.name}`, VIEW_W / 2 - 272, y, 19, kart.isPlayer ? '#ffd166' : '#eaf6ff');
    text(ctx, kart.finishTime ? formatTime(kart.finishTime) : 'racing…', VIEW_W / 2 + 120, y, 18, '#cfeeff', 'right');
    text(ctx, `+${G.pointsFor(kart.position)} pts`, VIEW_W / 2 + 300, y, 18, '#ffd166', 'right', 900);
  });
  if (G.cup.active) {
    text(ctx, `Cup standings after race ${G.cup.raceIndex + 1}/3 — leader: ${G.cupLeaderName()}`,
         VIEW_W / 2, 626, 21, '#9be7ff', 'center', 800);
  }
  const label = G.cup.active && G.cup.raceIndex < 2 ? 'NEXT CUP RACE →' : 'RACE AGAIN';
  ctx.fillStyle = '#e63946'; roundRect(ctx, VIEW_W / 2 - 300, 646, 280, 56, 16); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, label, VIEW_W / 2 - 160, 675, 24, '#ffffff', 'center', 900);
  buttons.push({ x: VIEW_W / 2 - 300, y: 646, w: 280, h: 56, action: 'again' });
  panel(ctx, VIEW_W / 2 + 20, 646, 280, 56, 0.85);
  text(ctx, 'CHANGE TRACK', VIEW_W / 2 + 160, 675, 24, '#ffffff', 'center', 900);
  buttons.push({ x: VIEW_W / 2 + 20, y: 646, w: 280, h: 56, action: 'menu' });
}

export function drawPaused(ctx, G, buttons) {
  ctx.fillStyle = 'rgba(3,24,38,.62)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 260, 190, 520, 330, 0.9);
  text(ctx, '⏸ PAUSED', VIEW_W / 2, 248, 48, '#ffd166', 'center', 900);
  text(ctx, 'WASD / arrows · SHIFT drift · SPACE item', VIEW_W / 2, 302, 20, '#dff6ff', 'center');
  text(ctx, 'Hold drift through a bend, release for boost.', VIEW_W / 2, 334, 19, '#9be7ff', 'center');
  text(ctx, 'Item boxes favour racers who are behind.', VIEW_W / 2, 364, 19, '#9be7ff', 'center');
  ctx.fillStyle = '#e63946'; roundRect(ctx, VIEW_W / 2 - 150, 398, 300, 58, 16); ctx.fill();
  text(ctx, 'RESUME', VIEW_W / 2, 428, 28, '#ffffff', 'center', 900);
  buttons.push({ x: VIEW_W / 2 - 150, y: 398, w: 300, h: 58, action: 'resume' });
  panel(ctx, VIEW_W / 2 - 150, 468, 300, 48, 0.8);
  text(ctx, 'QUIT TO MENU', VIEW_W / 2, 493, 21, '#ffffff', 'center', 900);
  buttons.push({ x: VIEW_W / 2 - 150, y: 468, w: 300, h: 48, action: 'menu' });
}
