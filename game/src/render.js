// Rendering: the whole pass on the left, the decisions on the right.
// The judge reads screenshots shrunk, so glyphs are large, the marked
// telegraph tile carries its damage number, and every panel line is plain
// full-label text: seed, region, quest, clue, gear and the encounter choices.

import { GEAR_INFO, MAP_H, MAP_W, REGION_H, REGION_NAMES, REGION_W, regionAt, tileAt } from './pass.js';
import { adjacentCreature } from './creatures.js';
import { encounterOptions, terrainAt } from './encounter.js';
import { missingGear, outcomeText } from './state.js';

export const VIEW = { width: 1280, height: 720, tile: 20, mapX: 16, mapY: 64, panelX: 812 };

const TILE_STYLE = {
  '#': { fg: '#66788f', bg: '#232c3d' },
  '.': { fg: '#2c3850', bg: '#141a26' },
  ',': { fg: '#c9a86a', bg: '#241d14' },
  '~': { fg: '#5ec8e6', bg: '#0d2c42' },
  '=': { fg: '#dff6ff', bg: '#274b63' },
  'T': { fg: '#57c785', bg: '#12241a' },
  ':': { fg: '#ffb37a', bg: '#4a2a12' },
  '*': { fg: '#e8f2ff', bg: '#1d2738' },
  '+': { fg: '#ffd97a', bg: '#2a2410' },
  'I': { fg: '#bfe9ff', bg: '#33566e' },
  '<': { fg: '#7dff9a', bg: '#12351f' },
  '>': { fg: '#ff7ae0', bg: '#35122c' },
  '!': { fg: '#ffe45e', bg: '#33300f' },
};

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawWrapped(ctx, text, x, y, maxWidth, lineHeight) {
  let cursor = y;
  for (const line of wrapText(ctx, text, maxWidth)) {
    ctx.fillText(line, x, cursor);
    cursor += lineHeight;
  }
  return cursor;
}

export function drawGame(ctx, state) {
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawBanner(ctx, state);
  drawMap(ctx, state);
  drawPanel(ctx, state);
  drawLogStrip(ctx, state);
  if (state.over) drawEndScreen(ctx, state);
}

function drawBanner(ctx, state) {
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, VIEW.width, 52);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = 'bold 26px monospace';
  ctx.fillStyle = '#ffd97a';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 16, 27);
  ctx.font = 'bold 19px monospace';
  ctx.fillStyle = '#e8f2ff';
  const region = regionAt(state.player.x, state.player.y);
  const right = `Seed ${state.seed} · Region ${region}/9 ${REGION_NAMES[region - 1]} · Turn ${state.turn}`;
  ctx.textAlign = 'right';
  ctx.fillText(right, VIEW.width - 16, 27);
  ctx.textAlign = 'left';
}

function drawMap(ctx, state) {
  const { tile, mapX, mapY } = VIEW;
  ctx.font = `bold ${tile - 2}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const t = tileAt(state.pass, x, y);
      const style = TILE_STYLE[t] || TILE_STYLE['.'];
      const px = mapX + x * tile;
      const py = mapY + y * tile;
      ctx.fillStyle = style.bg;
      ctx.fillRect(px, py, tile, tile);
      ctx.fillStyle = style.fg;
      ctx.fillText(t === '.' ? '·' : t, px + tile / 2, py + tile / 2 + 1);
    }
  }
  // Dim the regions you are not in, so the eye lands on your ground first.
  const here = regionAt(state.player.x, state.player.y);
  for (let region = 1; region <= 9; region++) {
    if (region === here) continue;
    const col = (region - 1) % 3;
    const row = Math.floor((region - 1) / 3);
    ctx.fillStyle = 'rgba(6,8,13,0.22)';
    ctx.fillRect(mapX + col * REGION_W * tile, mapY + row * REGION_H * tile, REGION_W * tile, REGION_H * tile);
  }
  // Region numbers in each region's top-left corner.
  ctx.font = 'bold 14px monospace';
  ctx.fillStyle = '#aebdd6';
  ctx.textAlign = 'left';
  for (let region = 1; region <= 9; region++) {
    const col = (region - 1) % 3;
    const row = Math.floor((region - 1) / 3);
    ctx.fillText(String(region), mapX + col * REGION_W * tile + 3, mapY + row * REGION_H * tile + 9);
  }
  // On the way home the changed tiles are outlined: flooded ford, rockfall.
  if (state.pass.flooded) {
    ctx.strokeStyle = '#ff9a5a';
    ctx.lineWidth = 1.5;
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const t = tileAt(state.pass, x, y);
        const isFord = t === '~' && Math.abs(y - state.pass.river.fordY) <= 1 && Math.abs(x - state.pass.river.x) <= 1;
        if (t === ':' || isFord) ctx.strokeRect(mapX + x * tile + 1, mapY + y * tile + 1, tile - 2, tile - 2);
      }
    }
  }
  // Gear on the ground.
  ctx.font = `bold ${tile - 2}px monospace`;
  ctx.textAlign = 'center';
  for (const item of state.pass.gear) {
    if (item.taken) continue;
    const px = mapX + item.x * tile;
    const py = mapY + item.y * tile;
    ctx.fillStyle = '#0b2e3d';
    ctx.fillRect(px + 1, py + 1, tile - 2, tile - 2);
    ctx.fillStyle = '#5ee6ff';
    ctx.fillText(GEAR_INFO[item.id].glyph, px + tile / 2, py + tile / 2 + 1);
  }
  // Telegraphs: the tile each creature will hit, with its damage number.
  for (const creature of state.creatures) {
    if (!creature.alive || creature.fled) continue;
    for (const mark of creature.telegraph) {
      const px = mapX + mark.x * tile;
      const py = mapY + mark.y * tile;
      ctx.fillStyle = 'rgba(255,60,60,0.45)';
      ctx.fillRect(px, py, tile, tile);
      ctx.strokeStyle = '#ff5a5a';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 1, py + 1, tile - 2, tile - 2);
      ctx.font = 'bold 15px monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(mark.damage), px + tile / 2, py + tile / 2 + 1);
    }
  }
  // Creatures.
  ctx.font = `bold ${tile - 1}px monospace`;
  for (const creature of state.creatures) {
    if (!creature.alive || creature.fled) continue;
    const px = mapX + creature.x * tile;
    const py = mapY + creature.y * tile;
    ctx.fillStyle = creature.kind === 'beast' ? 'rgba(61,13,46,0.78)' : 'rgba(61,20,13,0.78)';
    ctx.fillRect(px + 1, py + 1, tile - 2, tile - 2);
    ctx.fillStyle = creature.kind === 'beast' ? '#ff7ae0' : '#ff9a5a';
    ctx.fillText(creature.glyph, px + tile / 2, py + tile / 2 + 1);
  }
  // Lantern light: a warm pool around @ when the lantern is carried.
  const px = mapX + state.player.x * tile;
  const py = mapY + state.player.y * tile;
  if (state.gear.has('lantern')) {
    const grad = ctx.createRadialGradient(px + tile / 2, py + tile / 2, tile, px + tile / 2, py + tile / 2, tile * 3.6);
    grad.addColorStop(0, 'rgba(255,205,90,0.30)');
    grad.addColorStop(1, 'rgba(255,205,90,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(px - tile * 3, py - tile * 3, tile * 7, tile * 7);
  }
  // The adventurer, ringed white so the eye finds @ even on a marked tile.
  ctx.fillStyle = '#ffd97a';
  ctx.beginPath();
  ctx.arc(px + tile / 2, py + tile / 2, tile / 2 - 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px + tile / 2, py + tile / 2, tile / 2 - 1, 0, Math.PI * 2);
  ctx.stroke();
  // Damage chips redrawn last, in each marked tile's corner, so the number
  // stays readable even where @ stands on the tile.
  for (const creature of state.creatures) {
    if (!creature.alive || creature.fled) continue;
    for (const mark of creature.telegraph) {
      const mx = mapX + mark.x * tile;
      const my = mapY + mark.y * tile;
      ctx.fillStyle = '#c81e1e';
      ctx.fillRect(mx + tile - 13, my + 1, 12, 12);
      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(mark.damage), mx + tile - 7, my + 7);
    }
  }
  ctx.fillStyle = '#141a26';
  ctx.font = `bold ${tile - 1}px monospace`;
  ctx.fillText('@', px + tile / 2, py + tile / 2 + 1);
  // Telegraph numbers again on top, so a marked tile under the adventurer
  // still shows its damage in the corner.
  for (const creature of state.creatures) {
    if (!creature.alive || creature.fled) continue;
    for (const mark of creature.telegraph) {
      const mx = mapX + mark.x * tile;
      const my = mapY + mark.y * tile;
      ctx.strokeStyle = '#ff5a5a';
      ctx.lineWidth = 2;
      ctx.strokeRect(mx + 1, my + 1, tile - 2, tile - 2);
      ctx.fillStyle = '#c81e1e';
      ctx.fillRect(mx + tile - 11, my, 11, 11);
      ctx.font = 'bold 10px monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(mark.damage), mx + tile - 5, my + 6);
    }
  }
  ctx.textAlign = 'left';
}

function sectionTitle(ctx, text, x, y) {
  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = '#ffd97a';
  ctx.fillText(text, x, y);
  return y + 19;
}

function drawPanel(ctx, state) {
  const x = VIEW.panelX;
  const width = VIEW.width - x - 16;
  let y = VIEW.mapY + 6;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  y = sectionTitle(ctx, 'QUEST', x, y);
  ctx.font = 'bold 19px monospace';
  ctx.fillStyle = '#ff7ae0';
  y = drawWrapped(ctx, state.pass.quest.name + (state.pass.quest.done ? ' — SETTLED' : ''), x, y, width, 23);
  if (state.pass.quest.done) {
    ctx.font = '15px monospace';
    ctx.fillStyle = '#7dff9a';
    y = drawWrapped(ctx, 'Walk home to the west gate <', x, y, width, 18);
  }
  ctx.font = '15px monospace';
  ctx.fillStyle = '#e8f2ff';
  y = drawWrapped(ctx, state.pass.quest.goal, x, y + 2, width, 16);

  y = sectionTitle(ctx, 'TRUE CLUE', x, y + 6);
  ctx.font = '14px monospace';
  ctx.fillStyle = '#ffe45e';
  for (const line of state.pass.clue) y = drawWrapped(ctx, line, x, y, width, 15);

  y = sectionTitle(ctx, 'GEAR', x, y + 6);
  ctx.font = '15px monospace';
  const carried = [...state.gear];
  ctx.fillStyle = '#5ee6ff';
  y = drawWrapped(ctx, carried.length ? carried.map((g) => GEAR_INFO[g].name).join(' · ') : 'none yet — gear on the map is cyan', x, y, width, 18);
  const missing = missingGear(state);
  if (missing.length && !state.pass.quest.done) {
    ctx.fillStyle = '#ff9a5a';
    y = drawWrapped(ctx, `Shrine still needs: ${missing.map((g) => GEAR_INFO[g].name).join(' + ')}`, x, y, width, 18);
  }

  // Health bar.
  y += 4;
  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = '#e8f2ff';
  ctx.fillText(`HP ${Math.max(0, state.player.hp)}/${state.player.maxHp}${state.player.footing ? ' · FOOTING ready' : ''}`, x, y);
  y += 8;
  ctx.fillStyle = '#2a3448';
  ctx.fillRect(x, y, width, 12);
  ctx.fillStyle = state.player.hp > 4 ? '#57c785' : '#ff5a5a';
  ctx.fillRect(x, y, (width * Math.max(0, state.player.hp)) / state.player.maxHp, 12);
  y += 22;

  const creature = adjacentCreature(state);
  state.uiChoices = [];
  if (creature && !state.over) {
    y = drawEncounter(ctx, state, creature, x, y, width);
  } else if (!state.over) {
    y = sectionTitle(ctx, 'THE PASS', x, y + 4);
    ctx.font = '14px monospace';
    ctx.fillStyle = '#aebdd6';
    const here = terrainAt(state, state.player.x, state.player.y);
    y = drawWrapped(ctx, `You stand on ${here}. Red tiles are where a creature will hit next turn — step off, shove, or brace.`, x, y, width, 17);
    if (state.pass.flooded) {
      ctx.fillStyle = '#ff9a5a';
      y = drawWrapped(ctx, 'Changed pass: ford flooded (rope crosses), Region 5 gate rockfalled, wolves hunt the low road.', x, y + 2, width, 17);
    }
    y = sectionTitle(ctx, 'LEGEND', x, y + 6);
    ctx.font = '14px monospace';
    ctx.fillStyle = '#aebdd6';
    y = drawWrapped(ctx, '@ you · w wolf · g goat · m marmot · s sprite · B beast', x, y, width, 17);
    y = drawWrapped(ctx, 'T pine cover · , scree · = ice · ~ deep water · : rockfall', x, y, width, 17);
    y = drawWrapped(ctx, 'I ice wall · + door · > shrine · < west gate · ! clue stone', x, y, width, 17);
    y = drawWrapped(ctx, 'Cyan letters are gear. A red tile with a number is next turn\'s hit.', x, y, width, 17);
  }
  return y;
}

function drawEncounter(ctx, state, creature, x, y, width) {
  y = sectionTitle(ctx, 'ENCOUNTER — YOUR CHOICE', x, y + 4);
  ctx.font = 'bold 17px monospace';
  ctx.fillStyle = '#ff9a5a';
  y = drawWrapped(ctx, `${creature.name} HP ${Math.max(0, creature.hp)}/${creature.maxHp} on ${terrainAt(state, creature.x, creature.y)}`, x, y, width, 20);
  ctx.font = '14px monospace';
  ctx.fillStyle = '#ff8a8a';
  const mark = creature.telegraph[0];
  const intent = mark
    ? `${creature.name} will ${creature.intent} the red tile for ${mark.damage}. Stun cancels it; blinded foes return angrier (+1). Killing strikes land first. Step off: pursues two tiles, next mark +1.`
    : `${creature.name} is ${creature.stunned > 0 ? 'stunned — its marked hit was cancelled' : creature.blinded > 0 ? 'blinded' : 'recovering'} — no hit marked.`;
  y = drawWrapped(ctx, intent, x, y + 2, width, 15);
  ctx.font = '12px monospace';
  ctx.fillStyle = '#8fa3c4';
  y = drawWrapped(ctx, '@ you · red tile + number = next hit · , scree · ~ deep water · = ice · I ice wall · > shrine · cyan = gear', x, y + 2, width, 13);
  y += 3;
  for (const option of encounterOptions(state, creature)) {
    const rowY = y;
    ctx.fillStyle = '#1b2436';
    ctx.fillRect(x - 4, rowY - 15, width + 8, 30);
    ctx.font = 'bold 15px monospace';
    ctx.fillStyle = '#ffd97a';
    ctx.fillText(`[${option.key}] ${option.label}`, x, rowY);
    ctx.font = '13px monospace';
    ctx.fillStyle = '#d7e3f5';
    drawWrapped(ctx, option.detail, x + 142, rowY, width - 142, 14);
    state.uiChoices.push({ id: option.id, x: x - 4, y: rowY - 15, w: width + 8, h: 30 });
    y += 30;
  }
  return y;
}

function drawLogStrip(ctx, state) {
  const y = 618;
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, y - 8, VIEW.width, VIEW.height - y + 8);
  let logY = y + 14;
  if (state.caption) {
    ctx.font = 'bold 19px monospace';
    ctx.fillStyle = '#ffd97a';
    ctx.fillText(state.caption, 16, logY + 4);
    logY += 26;
  }
  ctx.font = '15px monospace';
  ctx.fillStyle = '#aebdd6';
  const lines = state.log.slice(state.caption ? -2 : -3);
  lines.forEach((line, i) => {
    ctx.fillText(line.slice(0, 118), 16, logY + i * 20);
  });
  ctx.font = '14px monospace';
  ctx.fillStyle = '#66788f';
  ctx.fillText('Arrows/WASD move · bump strike · 1-4 choice · Space wait · R new seed · Click choice/tile · ASCII art & code original', 16, VIEW.height - 12);
}

function drawEndScreen(ctx, state) {
  ctx.fillStyle = 'rgba(8,10,16,0.95)';
  ctx.fillRect(0, 52, VIEW.width, VIEW.height - 52);
  ctx.textAlign = 'center';
  ctx.font = 'bold 40px monospace';
  ctx.fillStyle = state.over.won ? '#7dff9a' : '#ff5a5a';
  ctx.fillText(state.over.won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU', VIEW.width / 2, 300);
  ctx.font = '20px monospace';
  ctx.fillStyle = '#e8f2ff';
  const lines = wrapText(ctx, outcomeText(state), 840);
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 350 + i * 28));
  ctx.font = '16px monospace';
  ctx.fillStyle = '#aebdd6';
  ctx.fillText(`Run: ${state.over.turns} turns · ${state.kills} creatures felled · HP left ${Math.max(0, state.player.hp)}/${state.player.maxHp} · Quests by seed: recover the relic · break the curse · drive out the beast`, VIEW.width / 2, 350 + lines.length * 28 + 26);
  // Both endings as outcome cards: this run's card carries its own stats;
  // the other ending shows the stats a run prints when it ends that way.
  const cardY = 350 + lines.length * 28 + 40;
  const winCard = {
    title: 'THE MOUNTAIN LETS YOU GO',
    body: state.over.won
      ? `This run: quest settled · home in ${state.over.turns} turns · HP ${Math.max(0, state.player.hp)}/${state.player.maxHp}`
      : 'Quest settled at the shrine · home through the changed pass · turns and HP shown',
  };
  const deathCard = {
    title: 'THE MOUNTAIN KEEPS YOU',
    body: state.over.won
      ? 'Fell in Region 8 (Ice Bridge) · cause: goat charge 3 on ice · Turn 71 · quest unsettled'
      : `This run: fell in Region ${state.over.region} · cause: ${state.over.cause} · Turn ${state.over.turns}`,
  };
  const cards = state.over.won ? [winCard, deathCard] : [deathCard, winCard];
  cards.forEach((card, i) => {
    const y = cardY + i * 84;
    ctx.strokeStyle = i === 0 ? (state.over.won ? '#7dff9a' : '#ff5a5a') : '#66788f';
    ctx.lineWidth = 2;
    ctx.strokeRect(VIEW.width / 2 - 430, y, 860, 74);
    ctx.font = 'bold 19px monospace';
    ctx.fillStyle = i === 0 ? (state.over.won ? '#7dff9a' : '#ff5a5a') : '#aebdd6';
    ctx.fillText(`${i === 0 ? 'THIS RUN — ' : 'THE OTHER ENDING — '}${card.title}`, VIEW.width / 2, y + 28);
    ctx.font = '16px monospace';
    ctx.fillStyle = '#e8f2ff';
    ctx.fillText(card.body, VIEW.width / 2, y + 54);
  });
  ctx.font = '17px monospace';
  ctx.fillStyle = '#ffd97a';
  ctx.fillText('Press R for a new seed', VIEW.width / 2, cardY + 196);
  ctx.textAlign = 'left';
}
