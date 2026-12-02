// Bloomfield — the world: plots, crops, water, weather, pests, weeds, shop, orders,
// seasons and the score. Pure logic (no DOM, no canvas) so the same code runs in the
// browser, in the screenshot stager and in a headless full-year test.
import {
  COLS, ROWS, DAYS_PER_SEASON, SEASONS, YEAR_DAYS, START_COINS,
  CROPS, CROP_IDS, WEATHERS, ORDER_REWARD_MULT, GRADE_CUTS,
  seasonOf, seasonFactor,
} from './config.js';
import { mulberry32, pick, chance } from './random.js';

export const TOOL_IDS = ['hoe', 'water', 'trowel', 'basket'];

export function emptyPlot() {
  return { tilled: false, crop: null, growth: 0, water: 0, weed: false, pest: false };
}

export function createWorld(seed = 1) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    rng,
    day: 1,
    coins: START_COINS,
    earned: 0, // coins earned over the year (sales + orders), the heart of the score
    seeds: { sunpetal: 6, moonberry: 4, starMelon: 0, emberPumpkin: 0, frostTurnip: 0 },
    harvest: { sunpetal: 0, moonberry: 0, starMelon: 0, emberPumpkin: 0, frostTurnip: 0 },
    plots: Array.from({ length: COLS * ROWS }, emptyPlot),
    tool: 'hoe',
    selectedSeed: 'sunpetal',
    weather: 'sunny',
    prices: {},
    orders: [],
    log: [],
    stats: { planted: 0, watered: 0, harvested: 0, ordersDone: 0, weedsCleared: 0, pestsWashed: 0 },
    over: false,
    grade: null,
    dayClock: 0, // seconds into the current day (the browser advances this)
  };
  rollPrices(world);
  rollWeather(world);
  makeOrders(world);
  say(world, 'Welcome to Bloomfield! Till a plot, plant a seed, water it, harvest it.');
  say(world, 'A year is 28 days — one week per season. Make it bloom.');
  return world;
}

export function season(world) {
  return seasonOf(world.day);
}

export function plotAt(world, col, row) {
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
  return world.plots[row * COLS + col];
}

export function stageOf(plot) {
  if (!plot.crop) return -1;
  if (plot.growth >= 1) return 3;
  return Math.min(3, Math.floor(plot.growth * 4));
}

export function isMature(plot) {
  return plot.crop !== null && plot.growth >= 1;
}

export function priceOf(world, cropId) {
  return Math.max(1, Math.round(CROPS[cropId].sell * (world.prices[cropId] ?? 1)));
}

export function score(world) {
  return world.earned + world.stats.harvested * 10 + world.stats.ordersDone * 50;
}

export function gradeFor(points) {
  if (points >= GRADE_CUTS.S) return 'S';
  if (points >= GRADE_CUTS.A) return 'A';
  if (points >= GRADE_CUTS.B) return 'B';
  return 'C';
}

export function say(world, text) {
  world.log.unshift(text);
  if (world.log.length > 4) world.log.length = 4;
}

// ---- the four tools: every click in the game goes through useTool ----

export function useTool(world, col, row) {
  const plot = plotAt(world, col, row);
  if (!plot || world.over) return 'nothing';
  if (world.tool === 'hoe') {
    if (plot.weed) {
      plot.weed = false;
      world.stats.weedsCleared += 1;
      say(world, 'Weed pulled. The bed breathes again.');
      return 'weed';
    }
    if (!plot.tilled) {
      plot.tilled = true;
      plot.water = 20;
      say(world, 'Soil tilled — ready for seed.');
      return 'till';
    }
    return 'already-tilled';
  }
  if (world.tool === 'water') {
    if (!plot.tilled) return 'dry-soil';
    if (plot.pest) {
      plot.pest = false;
      world.stats.pestsWashed += 1;
      plot.water = 100;
      world.stats.watered += 1;
      say(world, 'Aphids washed away, soil soaked.');
      return 'wash';
    }
    if (plot.water >= 100) return 'soaked';
    plot.water = 100;
    world.stats.watered += 1;
    say(world, plot.crop ? `Watered the ${CROPS[plot.crop].name}.` : 'Watered the bed.');
    return 'water';
  }
  if (world.tool === 'trowel') {
    if (!plot.tilled) return 'untilled';
    if (plot.crop) return 'occupied';
    if (plot.weed) return 'weedy';
    const seed = world.selectedSeed;
    if ((world.seeds[seed] ?? 0) <= 0) {
      say(world, `No ${CROPS[seed].name} seeds left — buy more in the shop.`);
      return 'no-seed';
    }
    world.seeds[seed] -= 1;
    plot.crop = seed;
    plot.growth = 0;
    plot.water = Math.max(plot.water, 40);
    world.stats.planted += 1;
    say(world, `Planted a ${CROPS[seed].name} seed.`);
    return 'plant';
  }
  // basket
  if (!isMature(plot)) return plot.crop ? 'unripe' : 'empty';
  const crop = plot.crop;
  world.harvest[crop] += 1;
  world.stats.harvested += 1;
  plot.crop = null;
  plot.growth = 0;
  plot.water = Math.max(0, plot.water - 10);
  say(world, `Harvested a ${CROPS[crop].name}! It goes to the basket.`);
  return 'harvest';
}

// ---- shop, market, orders ----

export function buySeed(world, cropId) {
  if (world.over) return false;
  const cost = CROPS[cropId].seed;
  if (world.coins < cost) {
    say(world, `Not enough coins for ${CROPS[cropId].name} seeds (${cost}).`);
    return false;
  }
  world.coins -= cost;
  world.seeds[cropId] = (world.seeds[cropId] ?? 0) + 1;
  say(world, `Bought a ${CROPS[cropId].name} seed for ${cost} coins.`);
  return true;
}

export function sellAll(world) {
  if (world.over) return 0;
  let total = 0;
  let count = 0;
  for (const id of CROP_IDS) {
    const n = world.harvest[id] ?? 0;
    if (n > 0) {
      total += n * priceOf(world, id);
      count += n;
      world.harvest[id] = 0;
    }
  }
  if (count === 0) {
    say(world, 'Basket is empty — harvest something ripe first.');
    return 0;
  }
  world.coins += total;
  world.earned += total;
  say(world, `Sold ${count} crops at the market for ${total} coins!`);
  return total;
}

export function deliverOrder(world, index) {
  const order = world.orders[index];
  if (!order || order.done || world.over) return false;
  if ((world.harvest[order.crop] ?? 0) < order.qty) {
    say(world, `Need ${order.qty} ${CROPS[order.crop].name} — you have ${world.harvest[order.crop] ?? 0}.`);
    return false;
  }
  world.harvest[order.crop] -= order.qty;
  world.coins += order.reward;
  world.earned += order.reward;
  order.done = true;
  world.stats.ordersDone += 1;
  say(world, `Order delivered: ${order.qty} ${CROPS[order.crop].name} for ${order.reward} coins!`);
  return true;
}

function rollPrices(world) {
  for (const id of CROP_IDS) {
    // Today's market: 0.8x–1.2x of the base price, re-rolled every morning.
    world.prices[id] = 0.8 + world.rng() * 0.4;
  }
}

function rollWeather(world) {
  const r = world.rng();
  world.weather = r < 0.45 ? 'sunny' : r < 0.7 ? 'cloudy' : r < 0.9 ? 'drizzle' : 'rain';
}

function makeOrders(world) {
  const s = season(world);
  const inSeason = CROP_IDS.filter((id) => CROPS[id].seasons.includes(s));
  const pool = inSeason.length >= 2 ? inSeason : CROP_IDS;
  world.orders = [];
  for (let i = 0; i < 3; i += 1) {
    const crop = pool[Math.floor(world.rng() * pool.length)];
    const qty = 3 + Math.floor(world.rng() * 6);
    const reward = Math.round(CROPS[crop].sell * qty * ORDER_REWARD_MULT);
    world.orders.push({ crop, qty, reward, done: false });
  }
}

// ---- the day: growth, thirst, weather, weeds, pests, prices ----

export function endDay(world) {
  if (world.over) return;
  const s = season(world);
  const weather = WEATHERS[world.weather];
  for (const plot of world.plots) {
    if (plot.crop) {
      if (plot.water > 0 && !plot.pest) {
        const rate = (1 / CROPS[plot.crop].days) * seasonFactor(plot.crop, s);
        plot.growth = Math.min(1, plot.growth + rate);
      }
      plot.water = Math.max(0, plot.water - CROPS[plot.crop].water * weather.drain);
    } else if (plot.tilled) {
      plot.water = Math.max(0, plot.water - 15 * weather.drain);
    }
    if (world.weather === 'rain') plot.water = Math.min(100, plot.water + 40);
    if (world.weather === 'drizzle') plot.water = Math.min(100, plot.water + 15);
    // Weeds creep onto empty tilled beds; aphids find growing crops.
    if (plot.tilled && !plot.crop && !plot.weed && chance(world.rng, 0.06)) plot.weed = true;
    if (plot.crop && plot.growth < 1 && !plot.pest && chance(world.rng, 0.08)) {
      plot.pest = true;
      say(world, `Aphids on a ${CROPS[plot.crop].name}! Water it to wash them off.`);
    }
  }
  world.day += 1;
  world.dayClock = 0;
  if (world.day > YEAR_DAYS) {
    world.over = true;
    world.grade = gradeFor(score(world));
    say(world, `The year is done! Final score ${score(world)} — grade ${world.grade}.`);
    return;
  }
  const newSeason = season(world);
  if (newSeason !== s) {
    makeOrders(world);
    say(world, `A new season: ${newSeason}! Fresh orders on the board.`);
  }
  rollPrices(world);
  rollWeather(world);
  say(world, `Day ${world.day} — ${WEATHERS[world.weather].label} in ${newSeason}.`);
}

// ---- autopilot: the same public actions a player uses, scripted ----
// Used by the screenshot stager (and the headless test) to play the real rules forward.

export function autopilotDay(world) {
  // Till every bare plot, plant in-season seeds in a mixed pattern, water everything
  // thirsty, harvest whatever is ripe, sell when the basket holds a good load.
  const s = season(world);
  const fav = CROP_IDS.filter((id) => CROPS[id].seasons.includes(s));
  const fallback = CROP_IDS.filter((id) => !CROPS[id].seasons.includes(s));
  let planted = 0;
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const plot = plotAt(world, col, row);
      if (!plot) continue;
      world.tool = 'hoe';
      if (plot.weed || !plot.tilled) useTool(world, col, row);
      if (plot.tilled && !plot.crop && !plot.weed) {
        // Buy the seed we are about to plant if we are out of it.
        const want = pick(world.rng, fav.length ? fav : fallback);
        if ((world.seeds[want] ?? 0) <= 0) buySeed(world, want);
        if ((world.seeds[want] ?? 0) > 0) {
          world.selectedSeed = want;
          world.tool = 'trowel';
          if (useTool(world, col, row) === 'plant') planted += 1;
        }
      }
      if (plot.crop && plot.water < 60) {
        world.tool = 'water';
        useTool(world, col, row);
      }
      if (isMature(plot)) {
        world.tool = 'basket';
        useTool(world, col, row);
      }
    }
  }
  // Deliver any order we can fill, then sell the rest of the basket.
  for (let i = 0; i < world.orders.length; i += 1) deliverOrder(world, i);
  const basketCount = CROP_IDS.reduce((n, id) => n + (world.harvest[id] ?? 0), 0);
  if (basketCount >= 6) sellAll(world);
  return planted;
}

export function playDays(world, days) {
  for (let i = 0; i < days && !world.over; i += 1) {
    autopilotDay(world);
    endDay(world);
  }
  return world;
}
