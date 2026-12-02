// Screenshot scenes: each one plays the real rules forward from a fresh world for a
// fixed number of days, steered by the same autopilot a player could follow, so the
// frame is what a real game looks like — and the same seed always grows the same frame.
//   start   — title screen over a fresh spring morning, a few beds tilled
//   play    — mid-summer: beds with crops at several stages, can in hand, full HUD
//   harvest — a ripe morning: baskets full, orders ready, coins climbing
//   season  — autumn: pumpkins, falling leaves, the calendar on Autumn
import { createWorld, playDays, autopilotDay, useTool, buySeed, endDay, plotAt, isMature } from './world.js';
import { COLS, ROWS, CROPS, CROP_IDS, seasonOf } from './config.js';

// Tend a day without harvesting: till, plant, water — but leave ripe crops standing,
// so a staged frame shows mature crops beside sprouts and mid-growth plants.
function tendOnly(world) {
  const s = seasonOf(world.day);
  const inSeason = CROP_IDS.filter((id) => CROPS[id].seasons.includes(s));
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const plot = plotAt(world, col, row);
      if (!plot) continue;
      world.tool = 'hoe';
      if (plot.weed || !plot.tilled) useTool(world, col, row);
      if (plot.tilled && !plot.crop && !plot.weed) {
        const want = inSeason[(row * COLS + col) % inSeason.length];
        if ((world.seeds[want] ?? 0) <= 0) buySeed(world, want);
        if ((world.seeds[want] ?? 0) > 0) {
          world.selectedSeed = want;
          world.tool = 'trowel';
          useTool(world, col, row);
        }
      }
      if (plot.crop && plot.water < 60) {
        world.tool = 'water';
        useTool(world, col, row);
      }
    }
  }
  endDay(world);
}

function tillSome(world, n) {
  let done = 0;
  world.tool = 'hoe';
  for (let row = 0; row < ROWS && done < n; row += 1) {
    for (let col = 0; col < COLS && done < n; col += 1) {
      const plot = plotAt(world, col, row);
      if (plot && !plot.tilled) {
        useTool(world, col, row);
        done += 1;
      }
    }
  }
}

function plantPattern(world) {
  // A deliberate mixed bed: every crop the season allows, so one frame shows
  // sprouts, growing plants and mature crops side by side.
  const plan = [
    ['sunpetal', 'sunpetal', 'moonberry', 'moonberry', 'sunpetal', 'moonberry'],
    ['sunpetal', 'moonberry', 'sunpetal', 'moonberry', 'sunpetal', 'sunpetal'],
    ['moonberry', 'sunpetal', 'moonberry', 'sunpetal', 'moonberry', 'sunpetal'],
    ['sunpetal', 'sunpetal', 'sunpetal', 'moonberry', 'sunpetal', 'moonberry'],
  ];
  world.tool = 'hoe';
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const plot = plotAt(world, col, row);
      if (!plot) continue;
      if (!plot.tilled) useTool(world, col, row);
      const want = plan[row][col];
      if (!plot.crop && !plot.weed) {
        if ((world.seeds[want] ?? 0) <= 0) buySeed(world, want);
        world.selectedSeed = want;
        world.tool = 'trowel';
        useTool(world, col, row);
        world.tool = 'water';
        useTool(world, col, row);
      }
    }
  }
  // Leave the watering can in hand: the cover shot must show it.
  world.tool = 'water';
}

// Stock the seed box the honest way — buy a few seeds with the year's coins —
// so the seed inventory reads stocked in the frame, as a player who just
// shopped would see it.
function stockSeeds(world) {
  const shopping = [['sunpetal', 3], ['moonberry', 2], ['starMelon', 1]];
  for (const [crop, n] of shopping) {
    for (let i = 0; i < n; i += 1) buySeed(world, crop);
  }
}

export function stageShot(name, seed = 1) {
  const world = createWorld(seed);
  if (name === 'start') {
    tillSome(world, 8);
    world.tool = 'water';
    return { world, screen: 'title' };
  }
  if (name === 'play') {
    // Nine days of real play: spring into summer, beds at every stage.
    playDays(world, 8);
    plantPattern(world);
    tendOnly(world);
    tendOnly(world);
    stockSeeds(world);
    world.tool = 'water';
    return { world, screen: 'play' };
  }
  if (name === 'harvest') {
    playDays(world, 10);
    plantPattern(world);
    tendOnly(world);
    tendOnly(world);
    stockSeeds(world);
    // Pick a few ripe crops so the basket reads full, but leave most standing.
    let picked = 0;
    for (let row = 0; row < ROWS && picked < 6; row += 1) {
      for (let col = 0; col < COLS && picked < 6; col += 1) {
        const plot = plotAt(world, col, row);
        if (plot && isMature(plot)) {
          world.tool = 'basket';
          useTool(world, col, row);
          picked += 1;
        }
      }
    }
    world.tool = 'basket';
    return { world, screen: 'play' };
  }
  if (name === 'season') {
    // Into autumn: pumpkins in season, leaves falling, calendar on Autumn.
    playDays(world, 14);
    plantPattern(world);
    tendOnly(world);
    tendOnly(world);
    stockSeeds(world);
    world.tool = 'water';
    return { world, screen: 'play' };
  }
  // Any other name is the title.
  tillSome(world, 8);
  world.tool = 'water';
  return { world, screen: 'title' };
}
