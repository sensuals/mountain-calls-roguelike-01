// Screenshot scenes: each shot plays the real rules into a moment of a run —
// an ordinary encounter with its choices, the gear gate at the shrine, the
// changed pass on the way home, and the run's outcome. Same state functions
// the keyboard drives; nothing here is drawn that play cannot reach.

import { setTile } from './pass.js';
import { makeCreature, markTelegraphs } from './creatures.js';
import { applyReturnChange, endRun } from './state.js';

function placePlayer(state, x, y) {
  state.player.x = x;
  state.player.y = y;
}

function onlyCreature(state, creature) {
  state.creatures = [creature];
}

// Gear the run has already picked up leaves the ground: mark its tile taken
// so the map and the panel agree.
function carry(state, gearIds) {
  state.gear = new Set(gearIds);
  for (const id of gearIds) {
    const item = state.pass.gear.find((g) => g.id === id && !g.taken);
    if (item) item.taken = true;
  }
}

export function applyShot(state, shot) {
  if (shot === 'cover') {
    // Seed 7, the same pass the return shot walks home through: ford edge,
    // ice underfoot, a wolf's lunge marks your tile. Here the clean line
    // is flash-then-strike; shove only slides it on and it comes back —
    // the opposite of the goat on scree in the return.
    setTile(state.pass, 18, 12, '=');
    setTile(state.pass, 19, 12, '=');
    setTile(state.pass, 20, 12, '.');
    placePlayer(state, 17, 12);
    carry(state, ['crampons', 'lantern']);
    state.player.hp = 9;
    state.turn = 42;
    onlyCreature(state, makeCreature(1, 'wolf', 18, 12));
    state.caption = 'SEED 7 — WOLF LUNGES FOR 2: FLASH · BRACE · STRIKE · SHOVE?';
    state.log = [
      'Wolf on the ice. Its lunge marks your tile for 2.',
      'Flash scorches and blinds it — but a blinded wolf returns angrier (+1).',
    ];
  } else if (shot === 'quest') {
    // A different seed, a different quest: Seed 8 hunts the beast. The ice
    // wall bars Region 9, crampons pass it, and the beast guards the shrine.
    const gate = state.pass.iceGate;
    placePlayer(state, gate.x + 1, gate.y);
    carry(state, ['rope', 'crampons', 'bell']);
    state.player.hp = 12;
    state.turn = 68;
    state.creatures = [
      makeCreature(2, 'sprite', gate.x - 3, gate.y - 2),
      makeCreature(3, 'beast', state.pass.shrine.x - 2, state.pass.shrine.y),
    ];
    state.caption = 'SEED 8 — BEAST QUEST · ICE WALL: CRAMPONS PASS';
    state.log = [
      'Bare boots slid off this wall. Crampons on: PASS. Seed 8 re-rolls the pass — ford at row 5 (Seed 7: row 3).',
      'The lantern still hangs in Region 7 (L on the map) — the clue named it. Bell drives beasts; fetch it, then the shrine.',
    ];
  } else if (shot === 'return') {
    // A third seed, the third quest: Seed 7 broke the curse. On the way
    // home the ford is flooded, the gate rockfalled, and a goat charges
    // down the flooded bank — step off its line, or shove it.
    carry(state, ['rope', 'crampons', 'lantern', 'salt']);
    state.pass.quest.done = true;
    applyReturnChange(state);
    setTile(state.pass, 19, 10, ',');
    placePlayer(state, 19, 12);
    state.player.hp = 6;
    state.turn = 79;
    onlyCreature(state, makeCreature(3, 'goat', 19, 11));
    state.caption = 'RETURN — FORD FLOODED · GATE ROCKFALLED · GOAT CHARGES 3';
    state.log = [
      'THE PASS HAS CHANGED: ford flooded, Region 5 gate rockfalled (outlined).',
      'Curse broken. Mid-ford on the rope — the flood costs 1 HP each turn you stay.',
    ];
  } else if (shot === 'end') {
    // Seed 7 comes home: curse settled, changed pass crossed, west gate.
    carry(state, ['rope', 'crampons', 'lantern', 'salt']);
    state.pass.quest.done = true;
    applyReturnChange(state);
    placePlayer(state, state.pass.entry.x, state.pass.entry.y);
    state.player.hp = 7;
    state.kills = 5;
    state.turn = 87;
    state.creatures = [];
    state.log = ['The west gate, at last. Home.'];
    endRun(state, true);
  }
  markTelegraphs(state);
  return state;
}
