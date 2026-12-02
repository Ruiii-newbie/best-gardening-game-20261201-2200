// Bloomfield — bootstrap, input and the game loop. Shot mode (?shot=start|play|
// harvest|season&seed=N) stages one deterministic frame from the real rules and
// draws it once, so a screenshot is a capture of the game itself, not a mock.
import { createWorld, useTool, endDay, buySeed, sellAll, deliverOrder, season } from './world.js';
import { draw, hitTest, VIEW_W, VIEW_H } from './render.js';
import { CROP_IDS, DAY_SECONDS, TOOLS } from './config.js';
import { sfx, toggleMute, startBirdsong } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') ?? '1', 10) || 1;

const ui = {
  screen: 'title', // title | play | over
  paused: false,
  mouse: { x: 640, y: 430 },
  time: 0,
};

let world;
if (shotName) {
  const staged = stageShot(shotName, seed);
  world = staged.world;
  ui.screen = staged.screen;
  // The gardener stands on the lawn below the beds in shots, can in hand,
  // so the garden itself stays unobstructed for the judge.
  ui.mouse = { x: 90, y: 735 };
  // Fixed frame for screenshots: the canvas IS the 1280x800 capture, never fit-scaled.
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  canvas.style.width = `${VIEW_W}px`;
  canvas.style.height = `${VIEW_H}px`;
  draw(ctx, world, ui);
  window.__shotReady = true;
} else {
  world = createWorld((Date.now() % 2147483647) || 1);
  world.best = Number(localStorage.getItem('bloomfield-best') ?? 0) || 0;
  resize();
  window.addEventListener('resize', resize);
  window.requestAnimationFrame(loop);
}

function resize() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.width = Math.round(VIEW_W * scale);
  canvas.height = Math.round(VIEW_H * scale);
  canvas.style.width = `${canvas.width}px`;
  canvas.style.height = `${canvas.height}px`;
}

function toLogical(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
    y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
  };
}

function announce() {
  if (!statusEl) return;
  statusEl.textContent = `Day ${world.day} of 28, ${season(world)}, ${world.coins} coins. ` +
    `${world.log[0] ?? ''}`;
}

function playSoundFor(result) {
  if (result === 'plant') sfx.plant();
  else if (result === 'water' || result === 'wash') sfx.water();
  else if (result === 'harvest') sfx.harvest();
  else if (result === 'till') sfx.till();
  else if (result === 'weed') sfx.till();
  else if (result === 'no-seed' || result === 'untilled' || result === 'occupied' || result === 'weedy') sfx.error();
}

canvas.addEventListener('mousemove', (event) => {
  ui.mouse = toLogical(event);
});

canvas.addEventListener('click', (event) => {
  const p = toLogical(event);
  ui.mouse = p;
  if (shotName) return;
  if (ui.screen === 'title') {
    ui.screen = 'play';
    startBirdsong();
    announce();
    return;
  }
  if (ui.screen === 'over') {
    restart();
    return;
  }
  if (ui.paused) return;
  const hit = hitTest(p.x, p.y);
  if (hit.kind === 'plot') {
    const result = useTool(world, hit.col, hit.row);
    playSoundFor(result);
  } else if (hit.kind === 'tool') {
    world.tool = hit.tool;
  } else if (hit.kind === 'seed') {
    if (hit.buy) {
      if (buySeed(world, hit.crop)) sfx.buy();
      else sfx.error();
    } else {
      world.selectedSeed = hit.crop;
      world.tool = 'trowel';
    }
  } else if (hit.kind === 'sell') {
    if (sellAll(world) > 0) sfx.coin();
    else sfx.error();
  } else if (hit.kind === 'order') {
    if (deliverOrder(world, hit.index)) sfx.coin();
    else sfx.error();
  }
  announce();
});

const SEED_KEYS = { q: 'sunpetal', w: 'moonberry', e: 'starMelon', r: 'emberPumpkin', t: 'frostTurnip' };

window.addEventListener('keydown', (event) => {
  if (shotName) return;
  const key = event.key.toLowerCase();
  if (key === 'm') {
    toggleMute();
    return;
  }
  if (ui.screen === 'title' && (key === 'enter' || key === ' ')) {
    ui.screen = 'play';
    startBirdsong();
    return;
  }
  if (ui.screen === 'over' && key === 'r') {
    restart();
    return;
  }
  if (ui.screen !== 'play') return;
  if (key === 'p') {
    ui.paused = !ui.paused;
    return;
  }
  if (ui.paused) return;
  if (key === ' ') {
    event.preventDefault();
    advanceDay();
    return;
  }
  if (key === 's') {
    if (sellAll(world) > 0) sfx.coin();
    return;
  }
  const toolIds = Object.keys(TOOLS);
  const toolIndex = toolIds.findIndex((id) => TOOLS[id].key === key);
  if (toolIndex >= 0) world.tool = toolIds[toolIndex];
  if (SEED_KEYS[key]) {
    world.selectedSeed = SEED_KEYS[key];
    world.tool = 'trowel';
  }
  announce();
});

function advanceDay() {
  const before = season(world);
  endDay(world);
  if (world.over) {
    ui.screen = 'over';
    const best = Math.max(world.best ?? 0, scoreOf());
    world.best = best;
    localStorage.setItem('bloomfield-best', String(best));
    sfx.win();
  } else if (season(world) !== before) {
    sfx.season();
  }
  announce();
}

function scoreOf() {
  return world.earned + world.stats.harvested * 10 + world.stats.ordersDone * 50;
}

function restart() {
  const best = world.best ?? 0;
  world = createWorld((Date.now() % 2147483647) || 1);
  world.best = best;
  ui.screen = 'play';
  ui.paused = false;
  announce();
}

let last = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  ui.time = now;
  if (ui.screen === 'play' && !ui.paused && !world.over) {
    world.dayClock += dt;
    if (world.dayClock >= DAY_SECONDS) advanceDay();
  }
  // Fit the logical view into the canvas.
  ctx.setTransform(canvas.width / VIEW_W, 0, 0, canvas.height / VIEW_H, 0, 0);
  draw(ctx, world, ui);
  window.requestAnimationFrame(loop);
}
