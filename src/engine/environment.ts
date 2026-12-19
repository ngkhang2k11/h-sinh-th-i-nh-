import { DAYS_PER_SEASON, HOURS_PER_DAY, Season, WeatherType, WorldTimeState } from './types';
import { SeededRandom } from './prng';

const SEASON_ORDER: Season[] = [Season.Spring, Season.Summer, Season.Autumn, Season.Winter];

export const SEASON_BASE_TEMP_OFFSET: Record<Season, number> = {
  [Season.Spring]: 0,
  [Season.Summer]: 9,
  [Season.Autumn]: -2,
  [Season.Winter]: -13,
};

export const SEASON_DAY_LENGTH: Record<Season, { sunrise: number; sunset: number }> = {
  [Season.Spring]: { sunrise: 6.0, sunset: 18.5 },
  [Season.Summer]: { sunrise: 5.2, sunset: 19.6 },
  [Season.Autumn]: { sunrise: 6.4, sunset: 17.8 },
  [Season.Winter]: { sunrise: 7.4, sunset: 16.6 },
};

export const SEASON_GROWTH_MULT: Record<Season, number> = {
  [Season.Spring]: 1.25,
  [Season.Summer]: 1.0,
  [Season.Autumn]: 0.72,
  [Season.Winter]: 0.25,
};

export const SEASON_RAIN_CHANCE: Record<Season, number> = {
  [Season.Spring]: 0.36,
  [Season.Summer]: 0.2,
  [Season.Autumn]: 0.28,
  [Season.Winter]: 0.3,
};

export function createInitialTimeState(): WorldTimeState {
  const state: WorldTimeState = {
    tick: 0,
    totalHours: 8.5, // Start at pleasant morning 08:30
    day: 1,
    hourOfDay: 8.5,
    season: Season.Spring,
    dayInSeason: 0,
    year: 1,
    sunlight: 0.78,
    ambientTemp: 21,
    weather: WeatherType.Clear,
    weatherTimer: 10,
  };
  updateSolarAndTemp(state);
  return state;
}

export function computeSunlight(hourOfDay: number, season: Season, weather: WeatherType): number {
  const { sunrise, sunset } = SEASON_DAY_LENGTH[season];
  let sun = 0;

  if (hourOfDay > sunrise && hourOfDay < sunset) {
    const phase = (hourOfDay - sunrise) / (sunset - sunrise);
    // Smooth bell curve peaking at solar noon
    sun = Math.sin(phase * Math.PI);
    sun = Math.pow(sun, 0.72);
  } else {
    // Soft moonlight baseline
    sun = 0.06;
  }

  if (weather === WeatherType.Cloudy) sun *= 0.68;
  else if (weather === WeatherType.Rain || weather === WeatherType.Snow) sun *= 0.48;
  else if (weather === WeatherType.Heatwave) sun = Math.min(1, sun * 1.12);

  return Math.max(0.04, Math.min(1, sun));
}

export function updateSolarAndTemp(time: WorldTimeState): void {
  const dayIndex = Math.floor(time.totalHours / HOURS_PER_DAY);
  time.day = dayIndex + 1;
  time.hourOfDay = time.totalHours - dayIndex * HOURS_PER_DAY;

  const seasonTotalDays = DAYS_PER_SEASON * 4;
  time.year = Math.floor(dayIndex / seasonTotalDays) + 1;
  const dayInYear = dayIndex % seasonTotalDays;
  const seasonIdx = Math.floor(dayInYear / DAYS_PER_SEASON);
  time.season = SEASON_ORDER[seasonIdx];
  time.dayInSeason = dayInYear % DAYS_PER_SEASON;

  time.sunlight = computeSunlight(time.hourOfDay, time.season, time.weather);

  // Diurnal temperature peaks around 14:30, coolest around 04:30
  const diurnal = Math.sin(((time.hourOfDay - 8.5) / 24) * Math.PI * 2);
  let temp = 21 + SEASON_BASE_TEMP_OFFSET[time.season] + diurnal * 5.5;
  if (time.weather === WeatherType.Rain) temp -= 3;
  else if (time.weather === WeatherType.Snow) temp -= 4;
  else if (time.weather === WeatherType.Heatwave) temp += 6;
  else if (time.weather === WeatherType.Cloudy) temp -= 1.2;

  time.ambientTemp = Math.round(temp * 10) / 10;
}

export function advanceWeather(time: WorldTimeState, deltaHours: number, rng: SeededRandom): void {
  time.weatherTimer -= deltaHours;
  if (time.weatherTimer > 0) return;

  const r = rng.next();
  const rainProb = SEASON_RAIN_CHANCE[time.season];

  if (time.season === Season.Winter) {
    if (r < rainProb) time.weather = WeatherType.Snow;
    else if (r < 0.68) time.weather = WeatherType.Cloudy;
    else time.weather = WeatherType.Clear;
  } else if (time.season === Season.Summer) {
    if (r < rainProb) time.weather = WeatherType.Rain;
    else if (r < 0.36) time.weather = WeatherType.Heatwave;
    else if (r < 0.56) time.weather = WeatherType.Cloudy;
    else time.weather = WeatherType.Clear;
  } else {
    if (r < rainProb) time.weather = WeatherType.Rain;
    else if (r < 0.62) time.weather = WeatherType.Cloudy;
    else time.weather = WeatherType.Clear;
  }

  time.weatherTimer = rng.range(7, 16);
}

/**
 * Returns RGBA ambient overlay tint for day/night & dawn/dusk transitions.
 */
export function getDayNightTint(hourOfDay: number, season: Season): {
  r: number;
  g: number;
  b: number;
  a: number;
  nightFactor: number;
} {
  const { sunrise, sunset } = SEASON_DAY_LENGTH[season];

  // Dawn window
  if (hourOfDay >= sunrise - 1.2 && hourOfDay <= sunrise + 1.2) {
    const t = 1 - Math.abs(hourOfDay - sunrise) / 1.2;
    const nightFactor = Math.max(0, (sunrise - hourOfDay + 0.5) / 1.7);
    return { r: 230, g: 138, b: 82, a: 0.16 * t + 0.16 * nightFactor, nightFactor: Math.min(1, nightFactor * 0.7) };
  }

  // Dusk window
  if (hourOfDay >= sunset - 1.2 && hourOfDay <= sunset + 1.4) {
    const t = 1 - Math.abs(hourOfDay - sunset) / 1.3;
    const nightFactor = Math.max(0, (hourOfDay - (sunset - 0.3)) / 1.7);
    return { r: 205, g: 98, b: 68, a: 0.18 * t + 0.22 * nightFactor, nightFactor: Math.min(1, nightFactor * 0.85) };
  }

  // Full daytime
  if (hourOfDay > sunrise + 1.2 && hourOfDay < sunset - 1.2) {
    return { r: 255, g: 248, b: 220, a: 0, nightFactor: 0 };
  }

  // Deep night — readable cozy indigo moonlight (not pitch black!)
  return { r: 16, g: 24, b: 56, a: 0.44, nightFactor: 1 };
}

export function formatClock(hourOfDay: number): string {
  const totalMins = Math.floor(((hourOfDay % 24) + 24) % 24 * 60);
  const hh = Math.floor(totalMins / 60);
  const mm = totalMins % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
