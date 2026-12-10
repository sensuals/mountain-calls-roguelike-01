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
    // Region 5 ford edge, ice underfoot: a wolf's lunge marks your tile.
    // Here the clean line is flash-then-strike; shove only slides it on
    // and it comes back — the opposite of the goat on scree in the return.
    setTile(state.pass, 18, 13, '=');
    setTile(state.pass, 19, 13, '=');
    setTile(state.pass, 20, 13, '.');
    placePlayer(state, 17, 13);
    carry(state, ['crampons', 'lantern']);
    state.player.hp = 9;
    state.turn = 42;
    onlyCreature(state, makeCreature(1, 'wolf', 18, 13));
    state.caption = 'SEED 6 — WOLF LUNGES FOR 2: FLASH · BRACE · STRIKE · SHOVE?';
    state.log = [
      'Wolf on the ice. Its lunge marks your tile for 2.',
      'Flash blinds it; brace then strike; shove slides it on — it comes back.',
    ];
  } else if (shot === 'quest') {
    // A different seed, a different quest: Seed 8 hunts the beast. The ice
    // wall bars Region 9, crampons pass it, and the beast guards the shrine.
    const gate = state.pass.iceGate;
    placePlayer(state, gate.x + 1, gate.y);
    carry(state, ['rope', 'crampons', 'lantern', 'bell']);
    state.player.hp = 12;
    state.turn = 68;
    state.creatures = [
      makeCreature(2, 'sprite', gate.x - 3, gate.y - 2),
      makeCreature(3, 'beast', state.pass.shrine.x - 2, state.pass.shrine.y),
    ];
    state.caption = 'SEED 8 — BEAST QUEST · ICE WALL: CRAMPONS PASS';
    state.log = [
      'Bare boots slid off this wall. Crampons on: PASS. Seed 8 re-rolls the pass — ford at row 5 (Seed 6: row 4).',
      'Lantern carried — the clue named it; the bell drives beasts. The beast dens by the shrine.',
    ];
  } else if (shot === 'return') {
    // A third seed, the third quest: Seed 7 broke the curse. On the way
    // home the ford is flooded, the gate rockfalled, and a goat charges
    // down the flooded bank — step off its line, or shove it.
    carry(state, ['rope', 'crampons', 'lantern', 'salt']);
    state.pass.quest.done = true;
    applyReturnChange(state);
    setTile(state.pass, 17, 10, ',');
    placePlayer(state, 17, 12);
    state.player.hp = 6;
    state.turn = 79;
    onlyCreature(state, makeCreature(3, 'goat', 17, 11));
    state.caption = 'RETURN — FORD FLOODED · GATE ROCKFALLED · GOAT CHARGES 3';
    state.log = [
      'THE PASS HAS CHANGED: ford flooded, Region 5 gate rockfalled.',
      'Curse broken. Rope crosses the flood; the goat charges your column for 3.',
    ];
  } else if (shot === 'end') {
    // Death ends the run: Seed 8's beast hunt ends on the Ice Bridge.
    carry(state, ['rope', 'crampons', 'lantern', 'bell']);
    placePlayer(state, 25, 23);
    state.player.hp = 0;
    state.kills = 4;
    state.turn = 71;
    state.lastHitBy = 'goat charge 3 on ice';
    onlyCreature(state, makeCreature(4, 'goat', 25, 22));
    state.log = ['The charge takes you on the ice. The mountain keeps you.'];
    endRun(state, false);
  }
  markTelegraphs(state);
  return state;
}
