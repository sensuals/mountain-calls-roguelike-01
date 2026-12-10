// Boot and input: keyboard turns first, mouse as a second way to answer.
// One keypress is one turn; the render loop only draws, it never advances time.

import { chooseEncounter, movePlayer, newRun } from './state.js';
import { adjacentCreature } from './creatures.js';
import { encounterOptions } from './encounter.js';
import { VIEW, drawGame } from './render.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const startSeed = Number(params.get('seed') || 6);
const shot = params.get('shot');

let state = newRun(startSeed);
if (shot) applyShot(state, shot);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

function render() {
  drawGame(ctx, state);
  const creature = adjacentCreature(state);
  status.textContent = state.over
    ? state.log[state.log.length - 1]
    : creature
      ? `${creature.name} encounter. HP ${state.player.hp}. ${state.log[state.log.length - 1]}`
      : state.log[state.log.length - 1];
}

function restart() {
  state = newRun(state.seed + 1);
  render();
}

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
};

addEventListener('keydown', (event) => {
  if (event.key === 'r' || event.key === 'R') {
    restart();
    return;
  }
  if (state.over) return;
  const creature = adjacentCreature(state);
  if (creature && ['1', '2', '3', '4'].includes(event.key)) {
    const option = encounterOptions(state, creature).find((o) => o.key === event.key);
    if (option) {
      chooseEncounter(state, option.id);
      render();
      return;
    }
  }
  if (event.key === ' ') {
    movePlayer(state, 0, 0);
    render();
    event.preventDefault();
    return;
  }
  const move = MOVES[event.key];
  if (move) {
    movePlayer(state, move[0], move[1]);
    render();
    event.preventDefault();
  }
});

canvas.addEventListener('click', (event) => {
  if (state.over) return;
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * VIEW.width;
  const y = ((event.clientY - rect.top) / rect.height) * VIEW.height;
  const choice = (state.uiChoices || []).find((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
  if (choice) {
    chooseEncounter(state, choice.id);
    render();
    return;
  }
  const tileX = Math.floor((x - VIEW.mapX) / VIEW.tile);
  const tileY = Math.floor((y - VIEW.mapY) / VIEW.tile);
  const dx = tileX - state.player.x;
  const dy = tileY - state.player.y;
  if (Math.abs(dx) + Math.abs(dy) === 1) {
    movePlayer(state, dx, dy);
    render();
  }
});

render();
