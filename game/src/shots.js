// Screenshot scenes: each shot drives the real game state into a moment the
// judge must see — an ordinary encounter with its choices, the gear gate at
// the shrine, the changed pass on the way home, and the run's outcome.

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

export function applyShot(state, shot) {
  if (shot === 'cover') {
    // Region 5 ford edge: a wolf marks the player's tile, scree waits east.
    setTile(state.pass, 19, 13, ',');
    setTile(state.pass, 19, 12, ',');
    placePlayer(state, 17, 13);
    state.gear = new Set(['rope', 'crampons', 'lantern']);
    state.player.hp = 9;
    state.turn = 42;
    onlyCreature(state, makeCreature(1, 'wolf', 18, 13));
    state.log = [
      'Wolf on the ford path. Its lunge marks your tile for 2.',
      'Shove it east onto scree: 2 dmg and stunned. Or brace, or step off the red tile.',
    ];
  } else if (shot === 'quest') {
    // The ice wall before Region 9, crampons on, shrine in sight.
    const gate = state.pass.iceGate;
    placePlayer(state, gate.x - 1, gate.y);
    state.gear = new Set(['rope', 'crampons', 'lantern', 'shield']);
    state.player.hp = 11;
    state.turn = 68;
    onlyCreature(state, makeCreature(2, 'sprite', gate.x - 3, gate.y - 2));
    state.log = [
      'Ice wall at Region 9. Crampons: PASS. Without them, the long way round.',
      'Lantern carried: the shrine can be read. The relic waits east.',
    ];
  } else if (shot === 'return') {
    // Quest settled: the ford is flooded, the gate rockfalled, wolves hunt.
    state.gear = new Set(['rope', 'crampons', 'lantern', 'shield']);
    state.pass.quest.done = true;
    applyReturnChange(state);
    placePlayer(state, 17, 13);
    state.player.hp = 8;
    state.turn = 91;
    onlyCreature(state, makeCreature(3, 'wolf', 18, 13));
    state.log = [
      'THE PASS HAS CHANGED: ford flooded, Region 5 gate rockfalled.',
      'Relic carried. Rope crosses the flood; the wolf marks your tile for 2.',
    ];
  } else if (shot === 'end') {
    state.gear = new Set(['rope', 'crampons', 'lantern', 'shield']);
    state.pass.quest.done = true;
    placePlayer(state, state.pass.entry.x, state.pass.entry.y);
    state.player.hp = 7;
    state.turn = 87;
    state.creatures = [];
    state.log = ['The west gate, at last. Home.'];
    endRun(state, true);
  }
  markTelegraphs(state);
  return state;
}
