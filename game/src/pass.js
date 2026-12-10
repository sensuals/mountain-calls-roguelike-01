// The pass: nine connected regions in a 3x3 grid, generated from one seed.
// Region templates guarantee a solvable route; the seed scatters terrain,
// doors, gear and creatures, and picks the run's single quest.

import { makeRng } from './rng.js';

export const REGION_W = 13;
export const REGION_H = 9;
export const MAP_W = REGION_W * 3;
export const MAP_H = REGION_H * 3;

export const REGION_NAMES = [
  'Pine Shelf', 'High Pines', 'Salt Flats',
  'West Gate', 'River Ford', 'Rockfall Steps',
  'Lantern Hollow', 'Ice Bridge', 'Summit Shrine',
];

export const QUESTS = {
  relic: {
    name: 'Recover the relic',
    goal: 'Take the relic from the Summit Shrine (Region 9), then walk home.',
    needs: ['lantern'],
  },
  curse: {
    name: 'Break the curse',
    goal: 'Break the curse at the Summit Shrine (Region 9) with lantern and salt, then walk home.',
    needs: ['lantern', 'salt'],
  },
  beast: {
    name: 'Drive out the beast',
    goal: 'Drive the beast from its den by the Summit Shrine (Region 9), then walk home.',
    needs: ['lantern'],
  },
};

export const GEAR_INFO = {
  rope: { glyph: 'r', name: 'Rope', use: 'cross deep water; pull a creature onto scree' },
  crampons: { glyph: 'c', name: 'Crampons', use: 'climb the ice wall; steady footing on ice' },
  lantern: { glyph: 'L', name: 'Lantern', use: 'read the shrine; flash-blind wolves and sprites' },
  shield: { glyph: 'D', name: 'Shield', use: 'pass rockfall unhurt; brace takes no damage' },
  salt: { glyph: 'a', name: 'Salt', use: 'break the curse at the shrine' },
  bell: { glyph: 'b', name: 'Bell', use: 'ring to drive a creature off' },
  herbs: { glyph: 'h', name: 'Herbs', use: 'eat in an encounter to heal 4' },
};

const idx = (x, y) => y * MAP_W + x;

export function regionAt(x, y) {
  const col = Math.min(2, Math.floor(x / REGION_W));
  const row = Math.min(2, Math.floor(y / REGION_H));
  return row * 3 + col + 1;
}

export function tileAt(pass, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return '#';
  return pass.tiles[idx(x, y)];
}

export function setTile(pass, x, y, tile) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return;
  pass.tiles[idx(x, y)] = tile;
}

function regionRect(region) {
  const col = (region - 1) % 3;
  const row = Math.floor((region - 1) / 3);
  return { x0: col * REGION_W, y0: row * REGION_H };
}

function scatter(pass, rng, region, tile, count, avoid) {
  const { x0, y0 } = regionRect(region);
  let placed = 0;
  let guard = 0;
  while (placed < count && guard++ < 300) {
    const x = x0 + rng.int(1, REGION_W - 2);
    const y = y0 + rng.int(1, REGION_H - 2);
    if (tileAt(pass, x, y) !== '.') continue;
    if (avoid && avoid(x, y)) continue;
    setTile(pass, x, y, tile);
    placed++;
  }
}

function carveDoor(pass, rng, regionA, regionB) {
  const a = regionRect(regionA);
  const b = regionRect(regionB);
  if (a.y0 === b.y0) {
    // side by side: door on the shared vertical border
    const x = Math.max(a.x0, b.x0);
    const y = a.y0 + rng.int(2, REGION_H - 3);
    setTile(pass, x - 1, y, '+');
    setTile(pass, x, y, '+');
    return { x, y };
  }
  const y = Math.max(a.y0, b.y0);
  const x = a.x0 + rng.int(2, REGION_W - 3);
  setTile(pass, x, y - 1, '+');
  setTile(pass, x, y, '+');
  return { x, y };
}

function placeGear(pass, rng, gearId, region) {
  const { x0, y0 } = regionRect(region);
  for (let guard = 0; guard < 300; guard++) {
    const x = x0 + rng.int(1, REGION_W - 2);
    const y = y0 + rng.int(1, REGION_H - 2);
    if (tileAt(pass, x, y) !== '.') continue;
    pass.gear.push({ id: gearId, x, y, taken: false });
    return { x, y };
  }
  return null;
}

export function generatePass(seed) {
  const rng = makeRng(seed);
  const tiles = new Array(MAP_W * MAP_H).fill('.');
  const pass = {
    seed,
    tiles,
    gear: [],
    doors: {},
    entry: { x: 1, y: REGION_H + 4 },
    shrine: { x: MAP_W - 3, y: MAP_H - 3 },
    quest: null,
    clue: [],
    flooded: false,
    rockfallBlocked: false,
  };

  // Outer wall and region divider walls.
  for (let x = 0; x < MAP_W; x++) {
    setTile(pass, x, 0, '#');
    setTile(pass, x, MAP_H - 1, '#');
  }
  for (let y = 0; y < MAP_H; y++) {
    setTile(pass, 0, y, '#');
    setTile(pass, MAP_W - 1, y, '#');
    setTile(pass, REGION_W, y, '#');
    setTile(pass, REGION_W * 2, y, '#');
  }
  for (let x = 0; x < MAP_W; x++) {
    setTile(pass, x, REGION_H, '#');
    setTile(pass, x, REGION_H * 2, '#');
  }

  // Doors keep all nine regions connected; two doors are gear gates instead.
  const pairs = [[1, 2], [2, 3], [4, 5], [5, 6], [7, 8], [1, 4], [2, 5], [3, 6], [4, 7], [5, 8], [6, 9]];
  for (const [a, b] of pairs) pass.doors[`${a}-${b}`] = carveDoor(pass, rng, a, b);

  // Ice wall gate between Region 8 and Region 9: crampons or the long way round.
  const iceY = REGION_H * 2 + rng.int(3, 5);
  for (let y = REGION_H * 2 + 1; y < MAP_H - 1; y++) setTile(pass, REGION_W * 2, y, 'I');
  setTile(pass, REGION_W * 2, iceY, 'I');
  pass.iceGate = { x: REGION_W * 2, y: iceY };

  // River through Region 5 with one ford; deep water elsewhere needs the rope.
  const riverX = REGION_W + 6;
  const fordY = REGION_H + rng.int(3, 5);
  for (let y = REGION_H + 1; y < REGION_H * 2; y++) setTile(pass, riverX, y, '~');
  setTile(pass, riverX, fordY, '=');
  pass.river = { x: riverX, fordY };

  // Rockfall steps in Region 6: crossing hurts without the shield.
  scatter(pass, rng, 6, ':', 10);
  scatter(pass, rng, 3, ':', 5);
  scatter(pass, rng, 5, ',', 7);
  scatter(pass, rng, 4, ',', 5);
  scatter(pass, rng, 9, ',', 6);
  scatter(pass, rng, 1, 'T', 9);
  scatter(pass, rng, 2, 'T', 11);
  scatter(pass, rng, 7, 'T', 6);
  scatter(pass, rng, 8, '=', 12);
  scatter(pass, rng, 9, '*', 7);
  scatter(pass, rng, 3, '*', 4);
  scatter(pass, rng, 2, '#', 4);
  scatter(pass, rng, 6, '#', 4);
  scatter(pass, rng, 7, '#', 3);

  // Entry gate, clue stone and shrine.
  setTile(pass, pass.entry.x, pass.entry.y, '<');
  setTile(pass, pass.entry.x + 2, pass.entry.y - 1, '!');
  setTile(pass, pass.shrine.x, pass.shrine.y, '>');
  setTile(pass, pass.shrine.x - 1, pass.shrine.y, '.');
  setTile(pass, pass.shrine.x, pass.shrine.y - 1, '.');

  // Gear always lies before the danger it opens, but the seed chooses which
  // region holds it — so the true clue names a different place per seed.
  const gearAt = {
    rope: placeGear(pass, rng, 'rope', rng.pick([4, 1])),
    crampons: placeGear(pass, rng, 'crampons', rng.pick([2, 3])),
    lantern: placeGear(pass, rng, 'lantern', rng.pick([7, 7, 8])),
    shield: placeGear(pass, rng, 'shield', rng.pick([3, 6])),
    bell: placeGear(pass, rng, 'bell', rng.pick([1, 4])),
    herbs: placeGear(pass, rng, 'herbs', 5),
  };
  placeGear(pass, rng, 'herbs', 8);

  const questIds = ['relic', 'curse', 'beast'];
  const questId = questIds[Math.abs(Math.floor(seed)) % 3];
  if (questId === 'curse') gearAt.salt = placeGear(pass, rng, 'salt', 6);
  pass.quest = { id: questId, ...QUESTS[questId], done: false };

  const where = (pos) => `Region ${regionAt(pos.x, pos.y)} (${REGION_NAMES[regionAt(pos.x, pos.y) - 1]})`;
  pass.clue = [
    `True clue: the lantern hangs in ${where(gearAt.lantern)}.`,
    questId === 'curse'
      ? `Salt for the curse waits in ${where(gearAt.salt)}.`
      : `Ice bars Region 9; crampons sleep in ${where(gearAt.crampons)}.`,
    `Deep water stops the ropeless; the ford is at Region 5, row ${fordY - REGION_H}.`,
  ];
  return pass;
}

export function isPassable(pass, x, y, gear) {
  const tile = tileAt(pass, x, y);
  if (tile === '#') return false;
  if (tile === 'I') return gear.has('crampons');
  if (tile === '~') return gear.has('rope');
  return true;
}

export function findPath(pass, from, to, gear) {
  const key = (x, y) => y * MAP_W + x;
  const prev = new Map();
  const queue = [from];
  prev.set(key(from.x, from.y), null);
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) {
      const path = [];
      let node = cur;
      while (node) {
        path.unshift(node);
        node = prev.get(key(node.x, node.y));
      }
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (prev.has(key(nx, ny))) continue;
      if (!isPassable(pass, nx, ny, gear)) continue;
      prev.set(key(nx, ny), cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}
