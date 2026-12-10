// Ordinary creatures of the pass. Each kind differs by its movement rule and
// its telegraph, not by bigger numbers: the wolf lunges at one marked tile,
// the goat charges down a marked line, the marmot nips and steals, the
// sprite flares and blinks. Every intent is shown a turn before it lands.

import { makeRng } from './rng.js';
import { isPassable, regionAt, tileAt } from './pass.js';

export const CREATURE_KINDS = {
  wolf: { glyph: 'w', name: 'Wolf', hp: 6, damage: 2, intent: 'LUNGE' },
  goat: { glyph: 'g', name: 'Goat', hp: 4, damage: 3, intent: 'CHARGE' },
  marmot: { glyph: 'm', name: 'Marmot', hp: 3, damage: 1, intent: 'NIP' },
  sprite: { glyph: 's', name: 'Rock sprite', hp: 3, damage: 2, intent: 'FLARE' },
  beast: { glyph: 'B', name: 'The beast', hp: 8, damage: 3, intent: 'MAUL' },
};

const SPAWN_TABLE = {
  1: ['goat'],
  2: ['goat', 'marmot'],
  3: ['marmot', 'goat'],
  4: ['wolf'],
  5: ['wolf'],
  6: ['goat'],
  7: ['sprite', 'marmot'],
  8: ['sprite'],
  9: ['sprite'],
};

export function spawnCreatures(pass, seed) {
  const rng = makeRng(`${seed}:creatures`);
  const creatures = [];
  let id = 0;
  for (let region = 1; region <= 9; region++) {
    const kinds = SPAWN_TABLE[region];
    const count = region === 4 || region === 1 ? 1 : rng.int(1, 2);
    for (let i = 0; i < count; i++) {
      const kind = kinds[rng.int(0, kinds.length - 1)];
      const spot = findSpawnTile(pass, rng, region, creatures);
      if (!spot) continue;
      creatures.push(makeCreature(id++, kind, spot.x, spot.y));
    }
  }
  if (pass.quest.id === 'beast') {
    creatures.push(makeCreature(id++, 'beast', pass.shrine.x - 2, pass.shrine.y));
  }
  return creatures;
}

export function makeCreature(id, kind, x, y) {
  const base = CREATURE_KINDS[kind];
  return {
    id,
    kind,
    glyph: base.glyph,
    name: base.name,
    x,
    y,
    hp: base.hp,
    maxHp: base.hp,
    damage: base.damage,
    intent: base.intent,
    telegraph: [],
    stunned: 0,
    blinded: 0,
    shovedOntoScree: 0,
    alive: true,
    fled: false,
  };
}

function findSpawnTile(pass, rng, region, creatures) {
  const col = (region - 1) % 3;
  const row = Math.floor((region - 1) / 3);
  for (let guard = 0; guard < 200; guard++) {
    const x = col * 13 + rng.int(1, 11);
    const y = row * 9 + rng.int(1, 7);
    if (!isPassable(pass, x, y, new Set(['rope', 'crampons']))) continue;
    if (tileAt(pass, x, y) === '~') continue;
    if (Math.abs(x - pass.entry.x) + Math.abs(y - pass.entry.y) < 5) continue;
    if (creatures.some((c) => c.x === x && c.y === y)) continue;
    return { x, y };
  }
  return null;
}

export function adjacentCreature(state) {
  return state.creatures.find(
    (c) => c.alive && !c.fled && Math.abs(c.x - state.player.x) + Math.abs(c.y - state.player.y) === 1,
  ) || null;
}

export function markTelegraphs(state) {
  const { player } = state;
  for (const creature of state.creatures) {
    creature.telegraph = [];
    if (!creature.alive || creature.fled || creature.stunned > 0 || creature.blinded > 0) continue;
    // A foe that spent its turn pursuing cannot mark that turn, but it
    // arrives angry: the mark after hits one harder. A foe you stunned or
    // blinded returns angrier too — cancelling a hit is never free.
    if (creature.pursued) {
      creature.pursued = false;
      creature.pursuitBonus = 1;
      continue;
    }
    const bonus = Math.min(1, (creature.pursuitBonus || 0) + (creature.angry ? 1 : 0));
    creature.pursuitBonus = 0;
    creature.angry = false;
    const dist = Math.abs(creature.x - player.x) + Math.abs(creature.y - player.y);
    if (dist > 6) continue;
    if (creature.kind === 'goat') {
      const dx = Math.sign(player.x - creature.x);
      const dy = Math.sign(player.y - creature.y);
      if (dx !== 0 && dy !== 0) continue;
      for (let step = 1; step <= 3; step++) {
        const tx = creature.x + dx * step;
        const ty = creature.y + dy * step;
        if (tileAt(state.pass, tx, ty) === '#') break;
        creature.telegraph.push({ x: tx, y: ty, damage: creature.damage + bonus });
      }
    } else if (dist <= 2) {
      creature.telegraph.push({ x: player.x, y: player.y, damage: creature.damage + bonus });
    }
  }
}

export function stepCreatures(state) {
  const { player, pass } = state;
  for (const creature of state.creatures) {
    if (!creature.alive || creature.fled) continue;
    if (creature.stunned > 0) {
      creature.stunned--;
      continue;
    }
    if (creature.blinded > 0) creature.blinded--;
    if (creature.kind === 'sprite' && state.turn % 2 === 0) {
      blinkToward(state, creature);
      continue;
    }
    // Pursuit: a foe whose marked tile you stepped off moves two tiles;
    // it cannot mark that turn, and its next mark hits one harder.
    const steps = state.pursuitFor === creature.id ? 2 : 1;
    if (steps === 2) creature.pursued = true;
    for (let s = 0; s < steps; s++) {
      const dist = Math.abs(creature.x - player.x) + Math.abs(creature.y - player.y);
      if (dist <= 1 || dist > 6) break;
      const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => ({ x: creature.x + dx, y: creature.y + dy }))
        .filter((t) => isPassable(pass, t.x, t.y, new Set(['rope', 'crampons'])))
        .filter((t) => tileAt(pass, t.x, t.y) !== '~')
        .filter((t) => !(t.x === player.x && t.y === player.y))
        .filter((t) => !state.creatures.some((c) => c.alive && c.x === t.x && c.y === t.y))
        .sort((a, b) => {
          const da = Math.abs(a.x - player.x) + Math.abs(a.y - player.y);
          const db = Math.abs(b.x - player.x) + Math.abs(b.y - player.y);
          return da - db;
        });
      if (!options.length) break;
      creature.x = options[0].x;
      creature.y = options[0].y;
      if (tileAt(pass, creature.x, creature.y) === ',') {
        creature.hp -= 1;
        creature.stunned = 1;
        state.log.push(`${creature.name} slips on scree (-1 HP, stunned).`);
        if (creature.hp <= 0) killCreature(state, creature, 'the scree');
        break;
      }
    }
  }
  state.pursuitFor = null;
}

function blinkToward(state, creature) {
  const { player, pass } = state;
  const spots = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) + Math.abs(dy) !== 2) continue;
      const x = creature.x + dx;
      const y = creature.y + dy;
      if (!isPassable(pass, x, y, new Set(['rope', 'crampons']))) continue;
      if (x === player.x && y === player.y) continue;
      spots.push({ x, y, d: Math.abs(x - player.x) + Math.abs(y - player.y) });
    }
  }
  spots.sort((a, b) => a.d - b.d);
  if (spots.length) {
    creature.x = spots[0].x;
    creature.y = spots[0].y;
  }
}

export function killCreature(state, creature, cause) {
  creature.alive = false;
  creature.telegraph = [];
  state.kills++;
  if (state.ropeSpentFor === creature.id) state.ropeSpentFor = null;
  if (state.flashSpentFor === creature.id) state.flashSpentFor = null;
  state.log.push(`${creature.name} is down (${cause}).`);
  if (creature.kind === 'beast') {
    state.beastDriven = true;
  }
}

export function creatureRegion(creature) {
  return regionAt(creature.x, creature.y);
}
