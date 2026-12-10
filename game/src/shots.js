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
    // Region 5 ford edge: a wolf marks the player's tile, scree waits east.
    setTile(state.pass, 19, 13, ',');
    setTile(state.pass, 19, 12, ',');
    placePlayer(state, 17, 13);
    carry(state, ['rope', 'crampons', 'lantern']);
    state.player.hp = 9;
    state.turn = 42;
    onlyCreature(state, makeCreature(1, 'wolf', 18, 13));
    state.caption = 'SEED 6 — WOLF LUNGES FOR 2: SHOVE · BRACE · PULL · STEP OFF';
    state.log = [
      'Wolf on the ford path. Its lunge marks your tile for 2.',
      'Shove it east onto scree: 2 dmg and stunned. Or brace, or step off the red tile.',
    ];
  } else if (shot === 'quest') {
    // A different seed, a different quest: Seed 8 hunts the beast. The ice
    // wall bars Region 9, crampons pass it, and the beast guards the shrine.
    const gate = state.pass.iceGate;
    placePlayer(state, gate.x - 1, gate.y);
    carry(state, ['rope', 'crampons', 'lantern', 'bell']);
    state.player.hp = 12;
    state.turn = 68;
    state.creatures = [
      makeCreature(2, 'sprite', gate.x - 3, gate.y - 2),
      makeCreature(3, 'beast', state.pass.shrine.x - 2, state.pass.shrine.y),
    ];
    state.caption = 'SEED 8 — BEAST QUEST · ICE WALL: CRAMPONS PASS';
    state.log = [
      'Seed 8 re-rolls the pass: ford at row 5 (Seed 6: row 4); the beast dens by the shrine.',
      'Ice wall bars Region 9. Crampons: PASS. Lantern carried — the clue named it; the bell drives beasts.',
    ];
  } else if (shot === 'return') {
    // Quest settled: the ford is flooded, the gate rockfalled, and a goat
    // charges down the flooded bank — step off its line, or shove it.
    carry(state, ['rope', 'crampons', 'lantern', 'shield']);
    state.pass.quest.done = true;
    applyReturnChange(state);
    setTile(state.pass, 17, 11, ',');
    placePlayer(state, 17, 13);
    state.player.hp = 9;
    state.turn = 79;
    onlyCreature(state, makeCreature(3, 'goat', 17, 12));
    state.caption = 'RETURN — FORD FLOODED · GATE ROCKFALLED · GOAT CHARGES 3';
    state.log = [
      'THE PASS HAS CHANGED: ford flooded, Region 5 gate rockfalled.',
      'Relic carried. Rope crosses the flood; the goat charges your column for 3.',
    ];
  } else if (shot === 'end') {
    carry(state, ['rope', 'crampons', 'lantern', 'shield']);
    state.pass.quest.done = true;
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
