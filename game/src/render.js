// Bloomfield — canvas rendering. Every pixel is drawn from the world's own state:
// beds with crops at several stages, the watering can in the gardener's hand, the seed
// and harvest inventories, and the season's calendar — the four things the screenshots
// must show. Layout is fixed at a logical 1280x800 and scaled to the window.
import {
  COLS, ROWS, DAYS_PER_SEASON, SEASONS, YEAR_DAYS,
  CROPS, CROP_IDS, WEATHERS, TOOLS, seasonOf, dayInSeason,
} from './config.js';
import { season, plotAt, stageOf, isMature, priceOf, score } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;

const GARDEN = { x: 28, y: 92, plot: 108, gap: 10 };
const PANEL = { x: 764, y: 92, w: 488 };

export function layout() {
  const gardenW = COLS * GARDEN.plot + (COLS - 1) * GARDEN.gap;
  const gardenH = ROWS * GARDEN.plot + (ROWS - 1) * GARDEN.gap;
  return {
    garden: { x: GARDEN.x, y: GARDEN.y, w: gardenW, h: gardenH },
    panel: { x: PANEL.x, y: PANEL.y, w: PANEL.w },
    tools: { x: PANEL.x, y: PANEL.y + 30, w: PANEL.w, h: 66 },
    seeds: { x: PANEL.x, y: PANEL.y + 126, w: PANEL.w, h: 178 },
    harvest: { x: PANEL.x, y: PANEL.y + 334, w: PANEL.w, h: 150 },
    orders: { x: PANEL.x, y: PANEL.y + 514, w: PANEL.w, h: 168 },
    log: { x: GARDEN.x, y: GARDEN.y + gardenH + 12, w: gardenW, h: 68 },
  };
}

function plotRect(col, row) {
  return {
    x: GARDEN.x + col * (GARDEN.plot + GARDEN.gap),
    y: GARDEN.y + row * (GARDEN.plot + GARDEN.gap),
    w: GARDEN.plot,
    h: GARDEN.plot,
  };
}

export function hitTest(x, y) {
  const L = layout();
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const r = plotRect(col, row);
      if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return { kind: 'plot', col, row };
    }
  }
  const t = L.tools;
  const toolIds = ['hoe', 'water', 'trowel', 'basket'];
  for (let i = 0; i < 4; i += 1) {
    const r = { x: t.x + i * (t.w / 4) + 2, y: t.y, w: t.w / 4 - 4, h: t.h };
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return { kind: 'tool', tool: toolIds[i] };
  }
  const s = L.seeds;
  for (let i = 0; i < CROP_IDS.length; i += 1) {
    const r = { x: s.x, y: s.y + 28 + i * 30, w: s.w, h: 28 };
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) {
      return { kind: 'seed', crop: CROP_IDS[i], buy: x > s.x + s.w - 92 };
    }
  }
  const h = L.harvest;
  const sell = { x: h.x + h.w - 116, y: h.y + 28, w: 116, h: 30 };
  if (x >= sell.x && x < sell.x + sell.w && y >= sell.y && y < sell.y + sell.h) return { kind: 'sell' };
  const o = L.orders;
  for (let i = 0; i < 3; i += 1) {
    const r = { x: o.x, y: o.y + 28 + i * 44, w: o.w, h: 40 };
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return { kind: 'order', index: i };
  }
  return { kind: 'none' };
}

// Deterministic sparkle positions: a hash of (day, index) so screenshots are stable.
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawLeaf(ctx, x, y, len, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(len / 2, 0, len / 2, len / 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCrop(ctx, cropId, stage, cx, baseY, size) {
  const crop = CROPS[cropId];
  const s = size / 100;
  ctx.lineWidth = 3 * s;
  if (stage === 0) {
    drawLeaf(ctx, cx - 4 * s, baseY - 6 * s, 16 * s, -0.7, crop.leaf);
    drawLeaf(ctx, cx + 4 * s, baseY - 6 * s, 16 * s, -2.4, crop.leaf);
    return;
  }
  const stemH = stage === 1 ? 22 * s : stage === 2 ? 34 * s : 44 * s;
  ctx.strokeStyle = '#2e7d32';
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.lineTo(cx, baseY - stemH);
  ctx.stroke();
  drawLeaf(ctx, cx, baseY - stemH * 0.45, 22 * s, -0.6, crop.leaf);
  drawLeaf(ctx, cx, baseY - stemH * 0.7, 22 * s, -2.5, crop.leaf);
  if (stage === 2) {
    ctx.fillStyle = crop.petal;
    ctx.beginPath();
    ctx.arc(cx, baseY - stemH - 4 * s, 7 * s, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // Mature: each crop gets its own silhouette.
  const top = baseY - stemH;
  if (cropId === 'sunpetal') {
    ctx.fillStyle = crop.bloom;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * 13 * s, top + Math.sin(a) * 13 * s, 9 * s, 5 * s, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6b4423';
    ctx.beginPath();
    ctx.arc(cx, top, 9 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (cropId === 'moonberry') {
    ctx.fillStyle = crop.bloom;
    for (const [dx, dy, r] of [[-10, -4, 6], [0, -10, 7], [10, -3, 6], [-4, 4, 5], [7, 6, 5]]) {
      ctx.beginPath();
      ctx.arc(cx + dx * s, top + dy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#d9ccff';
    ctx.beginPath();
    ctx.arc(cx + 2 * s, top - 11 * s, 2 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (cropId === 'starMelon') {
    ctx.fillStyle = crop.bloom;
    ctx.beginPath();
    ctx.arc(cx, baseY - 14 * s, 17 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 2.5 * s;
    for (const dx of [-8, 0, 8]) {
      ctx.beginPath();
      ctx.arc(cx, baseY - 14 * s, 17 * s, Math.PI * 1.15 + dx * 0.03, Math.PI * 1.85 - dx * 0.03);
      ctx.stroke();
    }
  } else if (cropId === 'emberPumpkin') {
    ctx.fillStyle = crop.bloom;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 13 * s, 19 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c2410c';
    ctx.lineWidth = 2 * s;
    for (const dx of [-8, 8]) {
      ctx.beginPath();
      ctx.ellipse(cx + dx * s, baseY - 13 * s, 6 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = '#4d7c0f';
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 27 * s);
    ctx.quadraticCurveTo(cx + 6 * s, baseY - 34 * s, cx + 10 * s, baseY - 30 * s);
    ctx.stroke();
  } else {
    // frostTurnip: pale bulb half-buried, purple crown, leafy top.
    ctx.fillStyle = crop.bloom;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 10 * s, 13 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7e57c2';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 19 * s, 9 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    drawLeaf(ctx, cx, baseY - 24 * s, 16 * s, -1.1, crop.leaf);
    drawLeaf(ctx, cx, baseY - 24 * s, 16 * s, -2.0, crop.leaf);
  }
}

function drawPlot(ctx, world, col, row) {
  const plot = plotAt(world, col, row);
  const r = plotRect(col, row);
  const cx = r.x + r.w / 2;
  const baseY = r.y + r.h - 16;
  ctx.save();
  roundRect(ctx, r.x, r.y, r.w, r.h, 12);
  ctx.fillStyle = plot.tilled ? (plot.water >= 50 ? '#5d3f27' : '#7a5230') : '#9dbb7a';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (!plot.tilled) {
    // Untilled grass with a few blades.
    ctx.strokeStyle = '#6da34f';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      const bx = r.x + 14 + i * 18 + hash01(col * 7 + row * 13 + i) * 6;
      ctx.beginPath();
      ctx.moveTo(bx, r.y + r.h - 12);
      ctx.lineTo(bx + 3, r.y + r.h - 24 - hash01(i + col + row) * 6);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  // Furrows.
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(r.x + 8, r.y + (r.h / 4) * i);
    ctx.lineTo(r.x + r.w - 8, r.y + (r.h / 4) * i);
    ctx.stroke();
  }
  if (plot.crop) {
    drawCrop(ctx, plot.crop, stageOf(plot), cx, baseY, 92);
    if (isMature(plot)) {
      // Ripe sparkle: a soft halo so the eye finds harvests.
      ctx.fillStyle = 'rgba(255, 240, 150, 0.9)';
      for (let i = 0; i < 3; i += 1) {
        const sx = r.x + 16 + hash01(col * 31 + row * 17 + i * 7) * (r.w - 32);
        const sy = r.y + 14 + hash01(col * 11 + row * 23 + i * 13) * 40;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (plot.water < 20) {
      // Thirsty cracks.
      ctx.strokeStyle = 'rgba(40,20,5,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r.x + 16, r.y + r.h - 22);
      ctx.lineTo(r.x + 30, r.y + r.h - 12);
      ctx.lineTo(r.x + 44, r.y + r.h - 20);
      ctx.stroke();
    }
  }
  if (plot.weed) {
    ctx.strokeStyle = '#2d5a27';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      const wx = r.x + 18 + i * 24;
      ctx.beginPath();
      ctx.moveTo(wx, r.y + r.h - 10);
      ctx.lineTo(wx + 4, r.y + r.h - 30);
      ctx.moveTo(wx + 8, r.y + r.h - 10);
      ctx.lineTo(wx + 4, r.y + r.h - 32);
      ctx.stroke();
    }
  }
  if (plot.pest) {
    ctx.fillStyle = '#1f2937';
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.arc(r.x + 20 + i * 20 + hash01(row * 5 + col * 3 + i) * 8, r.y + 26 + hash01(i + row) * 30, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(r.x + r.w - 16, r.y + 16, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', r.x + r.w - 16, r.y + 20);
  }
  if (plot.tilled && plot.water >= 50) {
    // Water droplet badge: this bed is happily soaked.
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(r.x + 16, r.y + r.h - 16, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('💧', r.x + 16, r.y + r.h - 12);
  }
  ctx.restore();
}

function drawGardener(ctx, world, mouse, time) {
  // The gardener walks toward the mouse and holds the selected tool in hand —
  // the watering can is drawn in hand whenever the can is the selected tool.
  const gx = mouse.x;
  const gy = mouse.y;
  const bob = Math.sin(time / 280) * 2;
  ctx.save();
  ctx.translate(gx, gy + bob);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 26, 22, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: green apron over a cream shirt.
  ctx.fillStyle = '#fef3c7';
  roundRect(ctx, -13, -6, 26, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#3f9e4d';
  roundRect(ctx, -13, 6, 26, 16, 6);
  ctx.fill();
  // Head + straw hat.
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(0, -14, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5d76e';
  ctx.beginPath();
  ctx.ellipse(0, -20, 17, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath();
  ctx.arc(0, -21, 8, Math.PI, 0);
  ctx.fill();
  // Arm holding the tool out to the right.
  ctx.strokeStyle = '#f2c89b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(10, -2);
  ctx.lineTo(24, 4);
  ctx.stroke();
  const tool = world.tool;
  if (tool === 'water') {
    // Watering can in hand, tipped forward, with a drip.
    ctx.fillStyle = '#38bdf8';
    roundRect(ctx, 20, -8, 20, 14, 4);
    ctx.fill();
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(38, -4, 10, 4);
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.arc(24, -10, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7dd3fc';
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(50 + i * 4, 2 + ((time / 90 + i * 7) % 12), 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tool === 'hoe') {
    ctx.strokeStyle = '#8b5a2b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(24, 2);
    ctx.lineTo(40, -14);
    ctx.stroke();
    ctx.fillStyle = '#9ca3af';
    ctx.beginPath();
    ctx.moveTo(40, -14);
    ctx.lineTo(50, -8);
    ctx.lineTo(44, -2);
    ctx.closePath();
    ctx.fill();
  } else if (tool === 'trowel') {
    ctx.fillStyle = '#9ca3af';
    ctx.beginPath();
    ctx.moveTo(24, 2);
    ctx.lineTo(42, -6);
    ctx.lineTo(46, 2);
    ctx.lineTo(28, 8);
    ctx.closePath();
    ctx.fill();
  } else {
    // Basket: woven, held low, with a harvest peeking out.
    ctx.fillStyle = '#b45309';
    roundRect(ctx, 20, 0, 22, 12, 4);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(26, -2, 5, 0, Math.PI * 2);
    ctx.arc(36, -3, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCalendar(ctx, world) {
  // The season's calendar: four season cells, seven day-dots each, the current day lit.
  const x0 = 470;
  const y0 = 12;
  ctx.save();
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('YEAR CALENDAR', x0, y0 + 2);
  for (let s = 0; s < SEASONS.length; s += 1) {
    const cx = x0 + s * 108;
    const cur = season(world) === SEASONS[s];
    ctx.fillStyle = cur ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.10)';
    roundRect(ctx, cx, y0 + 8, 100, 38, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(SEASONS[s][0].toUpperCase() + SEASONS[s].slice(1), cx + 8, y0 + 24);
    for (let d = 0; d < DAYS_PER_SEASON; d += 1) {
      const dayNum = s * DAYS_PER_SEASON + d + 1;
      const dx = cx + 10 + d * 12;
      const dy = y0 + 36;
      ctx.beginPath();
      ctx.arc(dx, dy, 4, 0, Math.PI * 2);
      if (dayNum < world.day) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fill();
      } else if (dayNum === world.day) {
        ctx.fillStyle = '#ffd23d';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function sectionTitle(ctx, x, y, text) {
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(text, x, y);
}

function drawPanel(ctx, world) {
  const L = layout();
  const t = L.tools;
  const toolIds = ['hoe', 'water', 'trowel', 'basket'];
  sectionTitle(ctx, t.x, t.y - 6, 'TOOLS  (keys 1–4)');
  for (let i = 0; i < 4; i += 1) {
    const id = toolIds[i];
    const r = { x: t.x + i * (t.w / 4) + 2, y: t.y, w: t.w / 4 - 4, h: t.h };
    const sel = world.tool === id;
    ctx.fillStyle = sel ? '#3f9e4d' : '#ffffff';
    roundRect(ctx, r.x, r.y, r.w, r.h, 10);
    ctx.fill();
    ctx.strokeStyle = sel ? '#2e7d32' : '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = sel ? '#fff' : '#1e293b';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(TOOLS[id].name, r.x + r.w / 2, r.y + 26);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = sel ? 'rgba(255,255,255,0.85)' : '#64748b';
    ctx.fillText(`[${TOOLS[id].key}]  ${TOOLS[id].blurb}`, r.x + r.w / 2, r.y + 46);
  }

  // Seeds + shop.
  const s = L.seeds;
  sectionTitle(ctx, s.x, s.y - 6, 'SEEDS & SHOP  (click a row to plant it · Buy adds one)');
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, s.x, s.y, s.w, s.h, 10);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (let i = 0; i < CROP_IDS.length; i += 1) {
    const id = CROP_IDS[i];
    const crop = CROPS[id];
    const y = s.y + 28 + i * 30;
    const sel = world.selectedSeed === id;
    if (sel) {
      ctx.fillStyle = '#dcfce7';
      roundRect(ctx, s.x + 6, y - 18, s.w - 12, 26, 6);
      ctx.fill();
    }
    ctx.fillStyle = crop.bloom;
    ctx.beginPath();
    ctx.arc(s.x + 22, y - 5, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(crop.name, s.x + 36, y);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText(`${crop.days}d · ${crop.seasons.join('/')} · sells ${priceOf(world, id)}`, s.x + 150, y);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`×${world.seeds[id] ?? 0}`, s.x + s.w - 100, y);
    ctx.fillStyle = '#3f9e4d';
    roundRect(ctx, s.x + s.w - 88, y - 17, 80, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Buy ${crop.seed}c`, s.x + s.w - 48, y - 2);
  }

  // Harvest inventory + sell.
  const h = L.harvest;
  sectionTitle(ctx, h.x, h.y - 6, 'HARVEST BASKET  (click Sell to take it to market)');
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, h.x, h.y, h.w, h.h, 10);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  let hx = h.x + 16;
  let hy = h.y + 34;
  let any = false;
  for (const id of CROP_IDS) {
    const n = world.harvest[id] ?? 0;
    if (n <= 0) continue;
    any = true;
    ctx.fillStyle = CROPS[id].bloom;
    ctx.beginPath();
    ctx.arc(hx, hy - 4, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${CROPS[id].name} ×${n}`, hx + 12, hy);
    hx += 150;
    if (hx > h.x + h.w - 140) {
      hx = h.x + 16;
      hy += 26;
    }
  }
  if (!any) {
    ctx.fillStyle = '#64748b';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      world.stats.harvested > 0
        ? 'Basket is empty — ripe crops sparkle. Pick them!'
        : 'Nothing harvested yet — ripe crops sparkle. Pick them!',
      h.x + 16, h.y + 34,
    );
  }
  ctx.fillStyle = '#b45309';
  roundRect(ctx, h.x + h.w - 116, h.y + 28, 116, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Sell All (S)', h.x + h.w - 58, h.y + 48);
  ctx.fillStyle = '#64748b';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Today's weather: ${WEATHERS[world.weather].label} ${WEATHERS[world.weather].icon} — rain waters for free.`, h.x + 16, h.y + h.h - 18);
  ctx.fillText(`Coins earned this year: ${world.earned}  ·  Harvested: ${world.stats.harvested}`, h.x + 16, h.y + h.h - 40);

  // Orders board.
  const o = L.orders;
  sectionTitle(ctx, o.x, o.y - 6, `ORDERS — ${season(world).toUpperCase()} MARKET  (click to deliver)`);
  for (let i = 0; i < 3; i += 1) {
    const order = world.orders[i];
    if (!order) continue;
    const y = o.y + 28 + i * 44;
    const have = world.harvest[order.crop] ?? 0;
    const can = have >= order.qty && !order.done;
    ctx.fillStyle = order.done ? '#dcfce7' : can ? '#fef9c3' : '#ffffff';
    roundRect(ctx, o.x, y, o.w, 40, 8);
    ctx.fill();
    ctx.strokeStyle = order.done ? '#86efac' : '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = CROPS[order.crop].bloom;
    ctx.beginPath();
    ctx.arc(o.x + 22, y + 20, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${order.qty} × ${CROPS[order.crop].name}`, o.x + 38, y + 16);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText(`have ${have} · reward ${order.reward} coins`, o.x + 38, y + 32);
    ctx.fillStyle = order.done ? '#15803d' : can ? '#b45309' : '#94a3b8';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(order.done ? '✓ Done' : can ? 'Deliver →' : '…', o.x + o.w - 14, y + 25);
  }
}

function drawWeatherBits(ctx, world) {
  // Ambient season life, placed deterministically from the day so screenshots are stable.
  const s = season(world);
  const n = s === 'winter' ? 26 : s === 'autumn' ? 18 : s === 'spring' ? 14 : 8;
  for (let i = 0; i < n; i += 1) {
    const x = hash01(world.day * 3 + i * 11) * VIEW_W;
    const y = hash01(world.day * 7 + i * 17) * 620 + 70;
    if (s === 'winter') {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (s === 'autumn') {
      ctx.fillStyle = i % 2 ? '#e2701d' : '#f59e0b';
      ctx.beginPath();
      ctx.ellipse(x, y, 6, 3, 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (s === 'spring') {
      ctx.fillStyle = 'rgba(255,143,179,0.8)';
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function draw(ctx, world, ui) {
  const s = season(world);
  const info = { spring: null, summer: null, autumn: null, winter: null };
  const sky = { spring: '#bfe8ff', summer: '#ffe9a8', autumn: '#ffd9a0', winter: '#dfe9f5' }[s];
  const ground = { spring: '#8fce6e', summer: '#7cc24f', autumn: '#c98f4e', winter: '#a8b8c8' }[s];
  void info;
  ctx.save();
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Ground.
  ctx.fillStyle = ground;
  ctx.fillRect(0, 76, VIEW_W, VIEW_H - 76);
  drawWeatherBits(ctx, world);

  // Top bar.
  ctx.fillStyle = '#166534';
  ctx.fillRect(0, 0, VIEW_W, 64);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('🌻 Bloomfield', 20, 28);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('A Gardener\'s Year', 20, 48);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(`Day ${world.day} / ${YEAR_DAYS}`, 300, 28);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(`${s[0].toUpperCase() + s.slice(1)} · day ${dayInSeason(world.day)} of ${DAYS_PER_SEASON}`, 300, 48);
  drawCalendar(ctx, world);
  ctx.textAlign = 'right';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23d';
  ctx.fillText(`🪙 ${world.coins}`, 1256, 28);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(`Score ${score(world)}`, 1256, 48);

  // Garden + panel.
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) drawPlot(ctx, world, col, row);
  }
  drawPanel(ctx, world);

  // Message log under the garden.
  const L = layout();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, L.log.x, L.log.y, L.log.w, L.log.h, 10);
  ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const lines = world.log.slice(0, 2);
  lines.forEach((line, i) => ctx.fillText(line, L.log.x + 14, L.log.y + 20 + i * 18));
  ctx.fillStyle = '#64748b';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('1–4 tools · Q/W/E/R/T seeds · Space end day · P pause · M mute · S sell', L.log.x + 14, L.log.y + L.log.h - 10);

  // Day progress ring around the gardener's feet: how far into the day we are.
  if (!world.over && ui.screen === 'play') {
    drawGardener(ctx, world, ui.mouse, ui.time);
    if (world.dayClock > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(28, 692, 200, 8);
      ctx.fillStyle = '#ffd23d';
      ctx.fillRect(28, 692, 200 * Math.min(1, world.dayClock / 45), 8);
      ctx.fillStyle = '#1e293b';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('daylight', 236, 700);
    }
  }

  // Overlays.
  if (ui.screen === 'title') drawTitle(ctx, world);
  if (ui.screen === 'over') drawYearEnd(ctx, world);
  if (ui.screen === 'play' && ui.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', VIEW_W / 2, VIEW_H / 2);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Press P to keep gardening', VIEW_W / 2, VIEW_H / 2 + 32);
  }
  ctx.restore();
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(20,60,30,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#fffbeb';
  roundRect(ctx, 290, 150, 700, 470, 20);
  ctx.fill();
  ctx.fillStyle = '#166534';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🌻 Bloomfield', 640, 230);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#b45309';
  ctx.fillText('A Gardener\'s Year', 640, 266);
  ctx.fillStyle = '#1e293b';
  ctx.font = '16px system-ui, sans-serif';
  const lines = [
    'Till the beds, plant five crops, water them through sun and rain,',
    'and harvest before the season turns. Sell at the market, fill the',
    'orders board, and grow the best year this little valley has seen.',
    '',
    'A year is 28 days — one week for each season. Crops love their',
    'own season and sulk in the wrong one. Rain waters for free.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 310 + i * 26));
  ctx.fillStyle = '#3f9e4d';
  roundRect(ctx, 490, 500, 300, 54, 12);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Click to start gardening', 640, 535);
  ctx.fillStyle = '#64748b';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Mouse + keys 1–4 · Space ends the day · best score ' + (world.best ?? 0), 640, 585);
}

function drawYearEnd(ctx, world) {
  ctx.fillStyle = 'rgba(20,60,30,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#fffbeb';
  roundRect(ctx, 340, 170, 600, 440, 20);
  ctx.fill();
  ctx.fillStyle = '#166534';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('The year is done!', 640, 240);
  ctx.fillStyle = '#b45309';
  ctx.font = 'bold 96px system-ui, sans-serif';
  ctx.fillText(`Grade ${world.grade ?? 'C'}`, 640, 350);
  ctx.fillStyle = '#1e293b';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(`Score ${score(world)}  ·  Coins earned ${world.earned}`, 640, 400);
  ctx.fillText(`Harvested ${world.stats.harvested} crops  ·  Planted ${world.stats.planted} seeds`, 640, 430);
  ctx.fillText(`Orders delivered ${world.stats.ordersDone}  ·  Weeds pulled ${world.stats.weedsCleared}`, 640, 460);
  ctx.fillStyle = '#3f9e4d';
  roundRect(ctx, 490, 500, 300, 54, 12);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Play another year (R)', 640, 535);
  ctx.fillStyle = '#64748b';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('best score ' + (world.best ?? 0), 640, 585);
}
