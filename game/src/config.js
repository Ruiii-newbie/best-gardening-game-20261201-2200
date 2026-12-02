// Bloomfield — A Gardener's Year. Tuning and content: crops, seasons, prices, weather.
// Every number here is the game's own balance, written for this entry.
export const COLS = 6;
export const ROWS = 4;
export const DAYS_PER_SEASON = 7;
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const YEAR_DAYS = DAYS_PER_SEASON * SEASONS.length; // 28 days, one full year
export const DAY_SECONDS = 45; // a day lasts 45 real seconds unless the player ends it early
export const START_COINS = 40;

export const SEASON_INFO = {
  spring: { label: 'Spring', sky: '#bfe8ff', ground: '#8fce6e', accent: '#ff8fb3', tint: 'rgba(255, 183, 213, 0.05)' },
  summer: { label: 'Summer', sky: '#ffe9a8', ground: '#7cc24f', accent: '#ffcf3d', tint: 'rgba(255, 207, 61, 0.06)' },
  autumn: { label: 'Autumn', sky: '#ffd9a0', ground: '#c98f4e', accent: '#e2701d', tint: 'rgba(226, 112, 29, 0.07)' },
  winter: { label: 'Winter', sky: '#dfe9f5', ground: '#a8b8c8', accent: '#7fb2e5', tint: 'rgba(127, 178, 229, 0.08)' },
};

// A crop: how long it takes, what it costs, what it sells for, which seasons it loves,
// and how thirsty it is (water drained per day while growing).
export const CROPS = {
  sunpetal: {
    name: 'Sunpetal', seed: 3, sell: 8, days: 2, water: 30,
    seasons: ['spring', 'summer'],
    blurb: 'Fast and sunny. Loves spring and summer.',
    bloom: '#ffd23d', petal: '#ffdf6b', leaf: '#3f9e4d',
  },
  moonberry: {
    name: 'Moonberry', seed: 6, sell: 16, days: 3, water: 35,
    seasons: ['spring', 'autumn'],
    blurb: 'Sweet violet berries. Best in spring and autumn.',
    bloom: '#8b5cf6', petal: '#b79bff', leaf: '#4c7a45',
  },
  starMelon: {
    name: 'Star Melon', seed: 12, sell: 34, days: 4, water: 45,
    seasons: ['summer'],
    blurb: 'The summer prize. Slow, thirsty, worth it.',
    bloom: '#22c55e', petal: '#86efac', leaf: '#2f7d32',
  },
  emberPumpkin: {
    name: 'Ember Pumpkin', seed: 10, sell: 28, days: 4, water: 40,
    seasons: ['autumn'],
    blurb: 'Autumn gold. Big, round, and proud of it.',
    bloom: '#ea580c', petal: '#fb923c', leaf: '#557b2e',
  },
  frostTurnip: {
    name: 'Frost Turnip', seed: 5, sell: 14, days: 3, water: 25,
    seasons: ['winter'],
    blurb: 'The only crop that laughs at frost.',
    bloom: '#e8e8f2', petal: '#c7c7e8', leaf: '#5b8c5a',
  },
};
export const CROP_IDS = Object.keys(CROPS);

export const WEATHERS = {
  sunny: { label: 'Sunny', drain: 1.25, icon: '☀' },
  cloudy: { label: 'Cloudy', drain: 1.0, icon: '☁' },
  rain: { label: 'Rain', drain: 0, icon: '☂' },
  drizzle: { label: 'Drizzle', drain: 0.4, icon: '🌧' },
};

export const TOOLS = {
  hoe: { name: 'Hoe', key: '1', blurb: 'Till · weed' },
  water: { name: 'Watering Can', key: '2', blurb: 'Water · wash' },
  trowel: { name: 'Trowel', key: '3', blurb: 'Plant seed' },
  basket: { name: 'Harvest Basket', key: '4', blurb: 'Pick ripe' },
};

export const ORDER_REWARD_MULT = 1.5;
export const GRADE_CUTS = { S: 3000, A: 1800, B: 900 };

export function seasonOf(day) {
  return SEASONS[Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length];
}
export function dayInSeason(day) {
  return ((day - 1) % DAYS_PER_SEASON) + 1;
}
export function seasonFactor(cropId, season) {
  return CROPS[cropId].seasons.includes(season) ? 1 : 0.5;
}
