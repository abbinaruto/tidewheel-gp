// Tidewheel GP circuits: three original spline tracks with themes, shortcuts and item rows.
// A track is a closed Catmull-Rom centreline sampled once; every other system (physics,
// AI racing lines, lap counting, minimap, scenery) reads the same samples.

export const TRACK_WIDTH = 168;

export const TRACKS = [
  {
    id: 'lantern-reef', name: 'Lantern Reef', laps: 3,
    tagline: 'Dusk reef · drift the S-bends',
    theme: { water: '#0b5e73', waterDeep: '#073f57', sand: '#f2d492', road: '#3d4a63', roadEdge: '#ffd166',
             grass: '#2e8b6e', accent: '#ff8fa3', decor: ['palm', 'coral', 'lantern', 'rock', 'hut'] },
    points: [[0,-980],[620,-900],[980,-520],[900,-60],[1180,330],[820,700],[300,610],[-80,920],[-650,820],[-1020,380],[-780,-80],[-1080,-520],[-620,-860]],
    shortcut: { from: 0.30, to: 0.40, label: 'Pearl Channel cut' },
    itemRows: [0.12, 0.38, 0.62, 0.86],
    boostPads: [0.22, 0.55, 0.78],
  },
  {
    id: 'mangrove-switchbacks', name: 'Mangrove Switchbacks', laps: 3,
    tagline: 'Hairpins · late braking wins',
    theme: { water: '#14532d', waterDeep: '#0b3520', sand: '#d9c08a', road: '#6b4a2f', roadEdge: '#ffe8a3',
             grass: '#1f7a4d', accent: '#a7f3d0', decor: ['mangrove', 'lantern', 'rock', 'hut', 'coral'] },
    points: [[0,-1050],[520,-820],[240,-420],[760,-180],[980,260],[420,420],[700,860],[80,1020],[-480,760],[-240,360],[-820,520],[-1020,40],[-560,-260],[-900,-700],[-420,-980]],
    shortcut: { from: 0.52, to: 0.61, label: 'Root Bridge cut' },
    itemRows: [0.10, 0.34, 0.58, 0.82],
    boostPads: [0.18, 0.46, 0.72, 0.93],
  },
  {
    id: 'ember-boardwalk', name: 'Ember Boardwalk', laps: 3,
    tagline: 'Volcano pier · fast sweepers',
    theme: { water: '#1e2a5a', waterDeep: '#111a3d', sand: '#c9a37e', road: '#43404f', roadEdge: '#ffb703',
             grass: '#5b4a68', accent: '#ff7b54', decor: ['lantern', 'rock', 'hut', 'palm', 'coral'] },
    points: [[0,-900],[700,-980],[1120,-560],[760,-160],[1150,300],[760,760],[140,560],[-260,980],[-820,720],[-620,220],[-1120,-140],[-820,-640],[-380,-760]],
    shortcut: { from: 0.66, to: 0.75, label: 'Ember Pier cut' },
    itemRows: [0.14, 0.40, 0.64, 0.88],
    boostPads: [0.26, 0.50, 0.80],
  },
];

export function seededRandom(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build sampled centreline with tangent, normal, curvature and cumulative length.
export function buildTrack(def) {
  const pts = def.points, n = pts.length, per = 48, samples = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < per; j++) {
      const [x, y] = catmullRom(pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n], j / per);
      samples.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, curve: 0, dist: 0 });
    }
  }
  const m = samples.length;
  let length = 0;
  for (let i = 0; i < m; i++) {
    const a = samples[(i - 1 + m) % m], b = samples[(i + 1) % m], s = samples[i];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    s.tx = dx / len; s.ty = dy / len; s.nx = -s.ty; s.ny = s.tx;
    const prev = samples[(i - 1 + m) % m];
    length += Math.hypot(s.x - prev.x, s.y - prev.y); s.dist = length;
  }
  for (let i = 0; i < m; i++) {
    const a = samples[(i - 6 + m) % m], b = samples[(i + 6) % m];
    samples[i].curve = Math.abs(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx));
    if (samples[i].curve > Math.PI) samples[i].curve = 2 * Math.PI - samples[i].curve;
  }
  const bounds = samples.reduce((r, s) => ({
    minX: Math.min(r.minX, s.x), maxX: Math.max(r.maxX, s.x),
    minY: Math.min(r.minY, s.y), maxY: Math.max(r.maxY, s.y),
  }), { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9 });
  return { def, samples, length, bounds, width: TRACK_WIDTH };
}

export function sampleAt(track, fraction) {
  const m = track.samples.length;
  const idx = ((Math.floor(fraction * m) % m) + m) % m;
  return { ...track.samples[idx], index: idx };
}

// Nearest centreline sample near a hint index (window search keeps it cheap and stable).
export function nearestOnTrack(track, x, y, hint = 0) {
  const m = track.samples.length;
  let best = hint, bestD = Infinity;
  for (let k = -70; k <= 70; k++) {
    const i = (((hint + k) % m) + m) % m, s = track.samples[i];
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  const s = track.samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, sample: s, lateral, distance: Math.sqrt(bestD) };
}

export function globalNearestOnTrack(track, x, y) {
  let best = 0, bestD = Infinity;
  track.samples.forEach((s, i) => {
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return nearestOnTrack(track, x, y, best);
}

// Scenery scattered off the racing surface, deterministic per track.
export function buildScenery(track, seed) {
  const rnd = seededRandom(seed), items = [], { bounds } = track;
  for (let tries = 0; tries < 900 && items.length < 150; tries++) {
    const x = bounds.minX - 260 + rnd() * (bounds.maxX - bounds.minX + 520);
    const y = bounds.minY - 260 + rnd() * (bounds.maxY - bounds.minY + 520);
    if (globalNearestOnTrack(track, x, y).distance < track.width * 0.78) continue;
    items.push({ x, y, kind: track.def.theme.decor[Math.floor(rnd() * track.def.theme.decor.length)],
                 scale: 0.7 + rnd() * 0.9, rot: rnd() * Math.PI * 2, hue: rnd() });
  }
  return items;
}
