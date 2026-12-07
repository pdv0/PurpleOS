'use strict';
// Weather for the regions the user picked (Open-Meteo: free, no account, no API key).
// Only the chosen cities' coordinates are sent; nothing about the PC or the user.
const API = 'https://api.open-meteo.com/v1/forecast';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const REFRESH_MS = 15 * 60 * 1000;

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'PurpleOS-Desktop' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

class Weather {
  constructor({ getConfig, onUpdate }) {
    this.getConfig = getConfig;
    this.onUpdate = onUpdate;
    this.state = { regions: [], updatedAt: null, error: null, loading: false };
    this.timer = null;
  }

  start() {
    this.refresh();
    this.timer = setInterval(() => this.refresh(), REFRESH_MS);
  }

  stop() { clearInterval(this.timer); }

  async refresh() {
    const cfg = this.getConfig();
    const regions = cfg.regions || [];
    if (!regions.length) { this.state = { regions: [], updatedAt: Date.now(), error: null, loading: false }; this.onUpdate(this.state); return; }
    this.state.loading = true;
    try {
      const q = new URLSearchParams({
        latitude: regions.map((r) => r.lat.toFixed(4)).join(','),
        longitude: regions.map((r) => r.lon.toFixed(4)).join(','),
        current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m',
        hourly: 'temperature_2m,weather_code,is_day',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max',
        timezone: 'auto', forecast_days: '7', forecast_hours: '25',
        temperature_unit: cfg.unit === 'F' ? 'fahrenheit' : 'celsius', wind_speed_unit: 'kmh',
      });
      let data = await getJson(`${API}?${q}`);
      if (!Array.isArray(data)) data = [data];
      this.state = {
        regions: regions.map((r, i) => ({ ...r, ...Weather.shape(data[i]) })),
        updatedAt: Date.now(), error: null, loading: false, unit: cfg.unit === 'F' ? 'F' : 'C',
      };
    } catch (e) {
      // keep the last good data, just flag the error
      this.state = { ...this.state, error: `Weather unavailable (${e.message})`, loading: false };
    }
    this.onUpdate(this.state);
  }

  static shape(d) {
    if (!d || !d.current) return { current: null };
    const c = d.current;
    const daily = (d.daily && d.daily.time || []).map((t, i) => ({
      date: t, code: d.daily.weather_code[i], max: d.daily.temperature_2m_max[i], min: d.daily.temperature_2m_min[i],
      rain: d.daily.precipitation_probability_max ? d.daily.precipitation_probability_max[i] : null,
      sunrise: d.daily.sunrise[i], sunset: d.daily.sunset[i],
    }));
    const hourly = (d.hourly && d.hourly.time || []).map((t, i) => ({ time: t, temp: d.hourly.temperature_2m[i], code: d.hourly.weather_code[i], day: d.hourly.is_day[i] === 1 }));
    return {
      tz: d.timezone, utcOffset: d.utc_offset_seconds,
      current: { temp: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m, code: c.weather_code, day: c.is_day === 1, wind: c.wind_speed_10m },
      daily, hourly,
    };
  }

  static async search(name, lang = 'ru') {
    const q = String(name || '').trim();
    if (q.length < 2) return [];
    const data = await getJson(`${GEO}?${new URLSearchParams({ name: q, count: '8', language: lang, format: 'json' })}`);
    return (data.results || []).map((r) => ({
      id: `${r.id}`, name: r.name, admin: r.admin1 || '', country: r.country || '', lat: r.latitude, lon: r.longitude,
    }));
  }
}

module.exports = { Weather };
