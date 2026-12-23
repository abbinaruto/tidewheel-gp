// Tidewheel GP items: comeback-weighted pickups that read at a glance.
// Leaders mostly draw defence; trailers draw the race-changing tools.

export const ITEMS = {
  pearl:  { name: 'Pearl Boost',   icon: '◉', colour: '#ffe9a8', blurb: 'A burst of tide-speed' },
  bubble: { name: 'Bubble Shield', icon: '○', colour: '#9be7ff', blurb: 'Blocks one hit' },
  slick:  { name: 'Starfish Slick',icon: '★', colour: '#ff9e7d', blurb: 'Drop a spinning hazard' },
  gull:   { name: 'Seagull Seeker',icon: '➤', colour: '#ffffff', blurb: 'Homes on the kart ahead' },
  anchor: { name: 'Anchor Slam',   icon: '⚓', colour: '#c4b5fd', blurb: 'Slows every rival briefly' },
};

// Position 1..8 -> weighted table. Comebacks are real, runaway wins are not free.
const TABLES = [
  [['slick', 45], ['bubble', 40], ['pearl', 15]],
  [['slick', 30], ['bubble', 30], ['pearl', 25], ['gull', 15]],
  [['pearl', 35], ['gull', 25], ['bubble', 20], ['slick', 20]],
  [['pearl', 40], ['gull', 30], ['bubble', 15], ['slick', 15]],
  [['pearl', 45], ['gull', 35], ['anchor', 10], ['bubble', 10]],
  [['pearl', 45], ['gull', 35], ['anchor', 20]],
  [['pearl', 50], ['gull', 30], ['anchor', 20]],
  [['pearl', 55], ['gull', 25], ['anchor', 20]],
];

export function rollItem(position, rnd) {
  const table = TABLES[Math.max(0, Math.min(7, position - 1))];
  let roll = rnd() * 100;
  for (const [id, weight] of table) { roll -= weight; if (roll <= 0) return id; }
  return 'pearl';
}

export function makeItemBoxes(track) {
  const boxes = [];
  for (const fraction of track.def.itemRows) {
    for (const lateral of [-52, 0, 52]) {
      const m = track.samples.length;
      const s = track.samples[Math.floor(fraction * m) % m];
      boxes.push({ x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, active: true, respawn: 0, spin: fraction * 9 });
    }
  }
  return boxes;
}

export function makeBoostPads(track) {
  return track.def.boostPads.map((fraction) => {
    const m = track.samples.length;
    const s = track.samples[Math.floor(fraction * m) % m];
    return { x: s.x, y: s.y, angle: Math.atan2(s.ty, s.tx), fraction };
  });
}
