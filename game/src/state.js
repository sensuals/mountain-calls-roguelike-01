// Run state: one adventurer, one seed, one quest. Movement spends a turn,
// creatures answer, and settling the quest changes the pass behind you.

import { generatePass, isPassable, regionAt, setTile, tileAt, GEAR_INFO } from './pass.js';
import { adjacentCreature, killCreature, makeCreature, markTelegraphs, spawnCreatures, stepCreatures } from './creatures.js';
import { resolveChoice, resolveTelegraphs } from './encounter.js';

export function newRun(seed) {
  const pass = generatePass(seed);
  const state = {
    seed,
    pass,
    player: {
      x: pass.entry.x,
      y: pass.entry.y,
      hp: 16,
      maxHp: 16,
      footing: false,
      bracing: false,
    },
    gear: new Set(),
    ropeSpentFor: null,
    flashSpentFor: null,
    pursuitFor: null,
    caption: null,
    creatures: spawnCreatures(pass, seed),
    turn: 0,
    log: [`Seed ${seed}. ${pass.quest.name}.`, pass.clue[0]],
    over: null,
    beastDriven: false,
    lastHitBy: null,
    kills: 0,
  };
  markTelegraphs(state);
  return state;
}

export function questReady(state) {
  return state.pass.quest.needs.every((gearId) => state.gear.has(gearId));
}

export function missingGear(state) {
  return state.pass.quest.needs.filter((gearId) => !state.gear.has(gearId));
}

function finishTurn(state) {
  if (state.over) return;
  // The flooded ford keeps rising: every turn spent standing in it costs
  // 1 HP, so slow lines at the ford pay for their extra turns.
  if (state.pass.flooded && tileAt(state.pass, state.player.x, state.player.y) === '~') {
    state.player.hp -= 1;
    state.deathCause = 'the rising flood';
    state.log.push('The flood rises around your boots (1 dmg).');
  }
  resolveTelegraphs(state);
  if (state.player.hp <= 0) {
    endRun(state, false);
    return;
  }
  stepCreatures(state);
  if (state.player.hp <= 0) {
    endRun(state, false);
    return;
  }
  state.turn++;
  markTelegraphs(state);
  trimLog(state);
}

function trimLog(state) {
  if (state.log.length > 40) state.log = state.log.slice(-40);
}

export function movePlayer(state, dx, dy) {
  if (state.over) return;
  const player = state.player;
  // Footing is a stance, not a banked bonus: moving gives it up.
  if (player.footing) {
    player.footing = false;
    state.log.push('You move and give up your footing.');
  }
  const nx = player.x + dx;
  const ny = player.y + dy;
  // Stepping off a marked tile is not free: the foe that marked it pursues.
  const marker = state.creatures.find((c) => c.alive && !c.fled && c.telegraph.some((m) => m.x === player.x && m.y === player.y));
  if (marker && (nx !== player.x || ny !== player.y)) state.pursuitFor = marker.id;
  const target = state.creatures.find((c) => c.alive && !c.fled && c.x === nx && c.y === ny);
  if (target) {
    resolveChoice(state, target, 'strike');
    finishTurn(state);
    return;
  }
  const tile = tileAt(state.pass, nx, ny);
  if (tile === 'I' && !state.gear.has('crampons')) {
    state.log.push('Ice wall: impassable without crampons.');
    trimLog(state);
    return;
  }
  if (tile === '~' && !state.gear.has('rope')) {
    state.log.push('Deep water: impassable without a rope. The ford is marked =.');
    trimLog(state);
    return;
  }
  if (!isPassable(state.pass, nx, ny, state.gear)) {
    state.log.push('Rock blocks the way.');
    trimLog(state);
    return;
  }
  player.x = nx;
  player.y = ny;
  if (tile === '=' && !state.gear.has('crampons')) {
    const sx = nx + dx;
    const sy = ny + dy;
    if (isPassable(state.pass, sx, sy, state.gear) && !state.creatures.some((c) => c.alive && c.x === sx && c.y === sy)) {
      player.x = sx;
      player.y = sy;
      state.log.push('Ice: you slide one extra tile (crampons would hold you).');
    }
  }
  if (tile === ':' && !state.gear.has('shield')) {
    player.hp -= 1;
    state.lastHitBy = 'rockfall';
    state.log.push(`Rockfall: stones strike you (-1 HP, now ${Math.max(0, player.hp)}/${player.maxHp}). A shield would pass unhurt.`);
    if (player.hp <= 0) {
      endRun(state, false);
      return;
    }
  }
  if (tile === '~' && state.gear.has('rope')) {
    state.log.push('Rope across the deep water: you cross dry.');
  }
  pickUpGear(state);
  checkTiles(state);
  finishTurn(state);
}

function pickUpGear(state) {
  const { player } = state;
  for (const item of state.pass.gear) {
    if (!item.taken && item.x === player.x && item.y === player.y) {
      item.taken = true;
      state.gear.add(item.id);
      state.log.push(`Gear taken: ${GEAR_INFO[item.id].name} — ${GEAR_INFO[item.id].use}.`);
      if (item.id === 'herbs' && state.player.hp < state.player.maxHp) {
        state.player.hp = Math.min(state.player.maxHp, state.player.hp + 3);
        state.log.push(`You chew a bitter leaf: +3 HP (now ${state.player.hp}/${state.player.maxHp}).`);
      }
    }
  }
}

function checkTiles(state) {
  const { player, pass } = state;
  if (player.x === pass.shrine.x && player.y === pass.shrine.y && !pass.quest.done) {
    settleQuest(state);
  }
  if (pass.quest.done && player.x === pass.entry.x && player.y === pass.entry.y) {
    endRun(state, true);
  }
}

export function settleQuest(state) {
  const { pass } = state;
  if (pass.quest.id === 'beast' && !state.beastDriven) {
    state.log.push('The beast still holds its den. Drive it out first (shove it onto scree, or wear it down).');
    return;
  }
  if (!questReady(state)) {
    const missing = missingGear(state).map((g) => GEAR_INFO[g].name).join(' and ');
    state.log.push(`The shrine is dark and unreadable. You still need: ${missing}.`);
    return;
  }
  pass.quest.done = true;
  const verb = { relic: 'You take the relic from the shrine.', curse: 'Salt and lantern-light break the curse.', beast: 'The den stands empty; the quest is settled.' }[pass.quest.id];
  state.log.push(verb);
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + 4);
  state.log.push(`Shrine warmth: +4 HP (now ${state.player.hp}/${state.player.maxHp}).`);
  applyReturnChange(state);
}

export function applyReturnChange(state) {
  const { pass } = state;
  pass.flooded = true;
  // The ford drowns under a three-tile flood; rope still crosses.
  setTile(pass, pass.river.x, pass.river.fordY, '~');
  setTile(pass, pass.river.x - 1, pass.river.fordY, '~');
  setTile(pass, pass.river.x + 1, pass.river.fordY, '~');
  setTile(pass, pass.river.x, pass.river.fordY - 1, '~');
  setTile(pass, pass.river.x, pass.river.fordY + 1, '~');
  const door = pass.doors['5-6'];
  if (door) {
    // Rockfall seals the gate: fallen stone you can see, not just a wall.
    setTile(pass, door.x, door.y, '#');
    setTile(pass, door.x - 1, door.y, '#');
    setTile(pass, door.x - 1, door.y - 1, ':');
    setTile(pass, door.x - 1, door.y + 1, ':');
    setTile(pass, door.x - 2, door.y, ':');
    setTile(pass, door.x - 2, door.y - 1, ':');
    setTile(pass, door.x - 2, door.y + 1, ':');
    setTile(pass, door.x, door.y - 1, ':');
    setTile(pass, door.x, door.y + 1, ':');
    pass.rockfallBlocked = true;
  }
  let id = 100 + state.creatures.length;
  state.creatures.push(makeCreature(id++, 'wolf', 18, 13));
  state.creatures.push(makeCreature(id++, 'wolf', 8, 14));
  state.log.push('THE PASS HAS CHANGED: the ford is flooded, rockfall blocks the Region 5 gate, wolves hunt the low road. Walk home to the west gate.');
}

export function chooseEncounter(state, choiceId) {
  if (state.over) return;
  const creature = adjacentCreature(state);
  if (!creature) return;
  resolveChoice(state, creature, choiceId);
  if (creature.kind === 'beast' && state.beastDriven && !state.pass.quest.done) {
    state.log.push('The beast is driven out. Step onto the shrine to settle the quest.');
  }
  finishTurn(state);
}

export function endRun(state, won) {
  const { player, pass } = state;
  state.over = {
    won,
    turns: state.turn,
    region: regionAt(player.x, player.y),
    quest: pass.quest.name,
    questDone: pass.quest.done,
    cause: won ? 'reached the west gate' : (state.lastHitBy || 'the mountain'),
    gear: [...state.gear].map((g) => GEAR_INFO[g].name),
  };
  state.log.push(won
    ? `You reach the west gate. The mountain lets you go. (${state.turn} turns)`
    : `Death ends the run in Region ${state.over.region}. The mountain keeps you.`);
}

export function outcomeText(state) {
  const over = state.over;
  if (!over) return '';
  return over.won
    ? `QUEST SETTLED — ${over.quest}. Home in ${over.turns} turns. Gear: ${over.gear.join(', ') || 'none'}. Seed ${state.seed}.`
    : `THE MOUNTAIN KEEPS YOU — fell in Region ${over.region} to ${over.cause} after ${over.turns} turns. Quest: ${over.quest}${over.questDone ? ' (settled, but the road home won)' : ' (unsettled)'}. Seed ${state.seed}.`;
}

export { killCreature };
