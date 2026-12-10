// Slope & Shove: every ordinary encounter is a readable choice.
// The creature marks the tile it will hit and the damage it will deal.
// You answer: strike it, shove it onto mountain terrain, brace behind your
// footing, step off the marked tile, or spend a gear verb. Terrain decides
// what a shove is worth: scree stuns, ice slides, water traps, rock bruises.

import { isPassable, tileAt } from './pass.js';
import { killCreature } from './creatures.js';

export const TERRAIN_NAMES = {
  '.': 'open ground',
  ',': 'scree',
  '=': 'ice',
  '~': 'deep water',
  'T': 'pine cover',
  ':': 'rockfall',
  '*': 'deep snow',
  '+': 'gate stones',
  '#': 'rock wall',
};

export function terrainAt(state, x, y) {
  return TERRAIN_NAMES[tileAt(state.pass, x, y)] || 'open ground';
}

function shoveTarget(state, creature, distance) {
  const dx = Math.sign(creature.x - state.player.x);
  const dy = Math.sign(creature.y - state.player.y);
  let x = creature.x;
  let y = creature.y;
  let hitWall = false;
  let slid = false;
  for (let step = 0; step < distance; step++) {
    const nx = x + dx;
    const ny = y + dy;
    if (!isPassable(state.pass, nx, ny, new Set(['rope', 'crampons']))) {
      hitWall = true;
      break;
    }
    x = nx;
    y = ny;
    if (tileAt(state.pass, x, y) === '=') {
      // Ice carries the shove one tile further.
      const sx = x + dx;
      const sy = y + dy;
      if (isPassable(state.pass, sx, sy, new Set(['rope', 'crampons']))) {
        x = sx;
        y = sy;
        slid = true;
      }
    }
  }
  return { x, y, hitWall, slid, tile: tileAt(state.pass, x, y) };
}

export function encounterOptions(state, creature) {
  const footing = state.player.footing;
  const strikeDamage = 3 + (footing ? 1 : 0) + (['=', ','].includes(tileAt(state.pass, creature.x, creature.y)) ? 1 : 0);
  const shove = shoveTarget(state, creature, footing ? 2 : 1);
  const shoveText = shove.hitWall
    ? 'into rock: 2 dmg, stunned 1 turn; you take its tile'
    : shove.slid
      ? `slides across ice to ${TERRAIN_NAMES[shove.tile] || 'open ground'}: 1 dmg, lunge falls short (hit cancelled)`
      : `onto ${TERRAIN_NAMES[shove.tile] || 'ground'}${shove.tile === ',' ? ': 2 dmg, stunned 1 turn; you take its tile' : shove.tile === '~' ? ': trapped 1 turn; you take its tile' : shove.tile === 'T' ? ': tangled 1 turn; you take its tile' : ': 1 dmg; its hit still lands'}`;
  const options = [
    {
      key: '1',
      id: 'strike',
      label: 'STRIKE',
      detail: strikeDamage >= creature.hp
        ? `deal ${strikeDamage} — kills it before its marked hit lands`
        : `deal ${strikeDamage}; marked tile still hits for ${creature.damage} if you stay`,
    },
    {
      key: '2',
      id: 'shove',
      label: 'SHOVE',
      detail: shoveText,
    },
    {
      key: '3',
      id: 'brace',
      label: 'BRACE',
      detail: state.gear.has('shield')
        ? `shield blunts it: take ${Math.max(0, creature.damage - 2)} of ${creature.damage}, gain Footing (lost if you move)`
        : `take ${Math.floor(creature.damage / 2)} of ${creature.damage}, gain Footing (+1 strike dmg, shove two tiles; lost if you move)`,
    },
  ];
  const gearVerb = gearVerbFor(state, creature);
  if (gearVerb) options.push({ key: '4', ...gearVerb });
  return options;
}

export function gearVerbFor(state, creature) {
  // The rope frays: one pull per foe, then the next gear verb takes the slot.
  if (state.gear.has('rope') && state.ropeSpentFor !== creature.id) {
    return { id: 'pull', label: 'ROPE PULL', detail: 'drag two tiles to worst ground: 4 dmg scree/water, else 2; stunned; rope frays (1x/foe)' };
  }
  if (state.gear.has('lantern') && (creature.kind === 'wolf' || creature.kind === 'sprite') && state.flashSpentFor !== creature.id) {
    return { id: 'flash', label: 'FLASH', detail: 'scorches 1, blinds 1 turn: hit cancelled (1x/foe)' };
  }
  if (state.gear.has('bell')) {
    return { id: 'bell', label: 'RING BELL', detail: 'it flees 3 tiles; the encounter ends' };
  }
  if (state.gear.has('herbs')) {
    return { id: 'herbs', label: 'EAT HERBS', detail: 'heal 4; the marked hit still lands' };
  }
  if (state.ropeSpentFor === creature.id || state.flashSpentFor === creature.id) {
    return { id: 'breath', label: 'CATCH BREATH', detail: 'gear verb spent on this foe: heal 1, gain Footing; hit still lands' };
  }
  return null;
}

function hurtCreature(state, creature, amount, cause) {
  creature.hp -= amount;
  state.log.push(`${creature.name} takes ${amount} (${cause}). HP ${Math.max(0, creature.hp)}/${creature.maxHp}.`);
  if (creature.hp <= 0) killCreature(state, creature, cause);
  if (creature.kind === 'beast' && creature.alive && (creature.hp <= 3 || creature.shovedOntoScree >= 2)) {
    creature.fled = true;
    creature.telegraph = [];
    state.beastDriven = true;
    state.log.push('The beast breaks and flees the pass. Driven out!');
  }
}

export function resolveChoice(state, creature, choiceId) {
  const player = state.player;
  if (choiceId === 'strike') {
    const damage = 3 + (player.footing ? 1 : 0) + (['=', ','].includes(tileAt(state.pass, creature.x, creature.y)) ? 1 : 0);
    player.footing = false;
    hurtCreature(state, creature, damage, 'your strike');
  } else if (choiceId === 'shove') {
    const distance = player.footing ? 2 : 1;
    player.footing = false;
    const oldX = creature.x;
    const oldY = creature.y;
    const target = shoveTarget(state, creature, distance);
    creature.x = target.x;
    creature.y = target.y;
    // A shove is body weight: when it staggers (scree, rock, water, pines)
    // you follow through onto the ground it held; on open ground it holds.
    const staggered = target.hitWall || [',', '~', 'T'].includes(target.tile);
    if (staggered && (creature.x !== oldX || creature.y !== oldY) && isPassable(state.pass, oldX, oldY, state.gear)) {
      player.x = oldX;
      player.y = oldY;
    }
    if (target.hitWall) {
      hurtCreature(state, creature, 2, 'shoved into rock');
      creature.stunned = Math.max(creature.stunned, 1);
    } else if (target.tile === ',') {
      creature.shovedOntoScree++;
      hurtCreature(state, creature, 2, 'shoved onto scree');
      creature.stunned = Math.max(creature.stunned, 1);
    } else if (target.slid || target.tile === '=') {
      hurtCreature(state, creature, 1, 'shoved across ice');
    } else if (target.tile === '~') {
      creature.stunned = Math.max(creature.stunned, 1);
      state.log.push(`${creature.name} flounders in deep water (trapped).`);
    } else if (target.tile === 'T') {
      creature.stunned = Math.max(creature.stunned, 1);
      state.log.push(`${creature.name} tangles in the pines (loses its turn).`);
    } else {
      hurtCreature(state, creature, 1, 'shoved back');
    }
  } else if (choiceId === 'brace') {
    player.bracing = true;
    player.footing = true;
    state.log.push(state.gear.has('shield') ? 'You brace behind the shield.' : 'You brace and take your footing.');
  } else if (choiceId === 'pull') {
    // The rope drags it two tiles onto the worst ground in reach — farther
    // than a shove, and around corners a shove cannot turn.
    const spots = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const t = { x: creature.x + dx, y: creature.y + dy };
      if (t.x === player.x && t.y === player.y) continue;
      if (state.creatures.some((c) => c.alive && !c.fled && c !== creature && c.x === t.x && c.y === t.y)) continue;
      if (!isPassable(state.pass, t.x, t.y, new Set(['rope', 'crampons']))) continue;
      spots.push(t);
    }
    spots.sort((a, b) => terrainRank(tileAt(state.pass, b.x, b.y)) - terrainRank(tileAt(state.pass, a.x, a.y)));
    state.ropeSpentFor = creature.id;
    if (spots.length) {
      creature.x = spots[0].x;
      creature.y = spots[0].y;
      creature.telegraph = [];
      const landed = tileAt(state.pass, creature.x, creature.y);
      if (landed === ',') creature.shovedOntoScree++;
      hurtCreature(state, creature, [',', '~'].includes(landed) ? 4 : landed === '=' ? 3 : 2, 'rope pull');
      creature.stunned = Math.max(creature.stunned, 1);
    }
  } else if (choiceId === 'flash') {
    state.flashSpentFor = creature.id;
    creature.blinded = 1;
    creature.angry = true;
    creature.telegraph = [];
    hurtCreature(state, creature, 1, 'lantern flash');
    state.log.push(`Lantern flash: ${creature.name} is blinded for 1 turn, its hit cancelled.`);
  } else if (choiceId === 'bell') {
    creature.fled = true;
    creature.telegraph = [];
    state.log.push(`The bell rings out; ${creature.name} flees.`);
  } else if (choiceId === 'breath') {
    player.hp = Math.min(player.maxHp, player.hp + 1);
    player.footing = true;
    state.log.push(`You catch your breath (+1 HP, now ${player.hp}/${player.maxHp}) and take your footing.`);
  } else if (choiceId === 'herbs') {
    state.gear.delete('herbs');
    player.hp = Math.min(player.maxHp, player.hp + 4);
    state.log.push(`You eat the herbs (+4 HP, now ${player.hp}/${player.maxHp}).`);
  }
}

function terrainRank(tile) {
  return { ',': 5, '~': 4, '=': 3, 'T': 2, ':': 1 }[tile] || 0;
}

export function resolveTelegraphs(state) {
  const player = state.player;
  for (const creature of state.creatures) {
    if (!creature.alive || creature.fled || creature.stunned > 0 || creature.blinded > 0 || creature.trapped > 0) continue;
    const dist = Math.abs(creature.x - player.x) + Math.abs(creature.y - player.y);
    // A shove that pushes a creature out of lunge range cancels its hit;
    // a goat only rams while it still lines up with you.
    if (creature.kind !== 'goat' && dist > 2) continue;
    if (creature.kind === 'goat' && creature.x !== player.x && creature.y !== player.y) continue;
    const hit = creature.telegraph.find((t) => t.x === player.x && t.y === player.y);
    if (!hit) continue;
    let damage = hit.damage;
    if (player.bracing) damage = state.gear.has('shield') ? Math.max(0, damage - 2) : Math.floor(damage / 2);
    if (tileAt(state.pass, player.x, player.y) === 'T') damage = Math.max(0, damage - 1);
    player.hp -= damage;
    state.lastHitBy = creature.name;
    state.log.push(`${creature.name} ${creature.intent.toLowerCase()}s the marked tile: you take ${damage}. HP ${Math.max(0, player.hp)}/${player.maxHp}.`);
    if (creature.kind === 'marmot' && state.gear.has('herbs') && damage > 0) {
      state.gear.delete('herbs');
      state.log.push('The marmot snatches your herbs and bolts.');
      creature.fled = true;
    }
  }
  player.bracing = false;
}
