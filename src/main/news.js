'use strict';
// City news for the Home page: Bing News search as RSS (an official Bing output format; no
// account, no key). Only the city name and the language are sent.
const FEED = 'https://www.bing.com/news/search';
const MARKETS = { ru: ['ru', 'RU'], uk: ['uk', 'UA'], be: ['ru', 'BY'], de: ['de', 'DE'], es: ['es', 'ES'], hi: ['hi', 'IN'], en: ['en', 'US'] };
const COUNTRY_LANG = { russia: 'ru', 'россия': 'ru', ukraine: 'uk', 'украина': 'uk', 'україна': 'uk', belarus: 'be', 'беларусь': 'be', germany: 'de', 'германия': 'de', deutschland: 'de', spain: 'es', 'испания': 'es', 'españa': 'es', india: 'hi' };

const decode = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  .replace(/<[^>]+>/g, '').trim();
const tag = (xml, t) => decode((new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(xml) || [])[1]);

/** The article's own address (Bing wraps links in a click-tracking redirect). */
function articleUrl(link) {
  try {
    const u = new URL(link);
    const real = u.searchParams.get('url');
    const out = new URL(real || link);
    if (out.protocol === 'http:') out.protocol = 'https:';
    return out.protocol === 'https:' ? out.href : null;
  } catch { return null; }
}

async function cityNews({ city, country, uiLang }) {
  const lang = COUNTRY_LANG[String(country || '').toLowerCase()] || (MARKETS[uiLang] ? uiLang : 'en');
  const [setlang, cc] = MARKETS[lang];
  const q = new URLSearchParams({ q: city, format: 'rss', setlang, cc });
  const r = await fetch(`${FEED}?${q}`, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'PurpleOS-Desktop' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const xml = await r.text();
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it = m[1];
    const link = articleUrl(tag(it, 'link'));
    if (!link) continue;
    items.push({
      title: tag(it, 'title'), link, summary: tag(it, 'description').slice(0, 220),
      source: tag(it, 'News:Source') || new URL(link).hostname.replace(/^www\./, ''),
      image: (/<News:Image>([\s\S]*?)<\/News:Image>/.exec(it) || [])[1] ? decode(/<News:Image>([\s\S]*?)<\/News:Image>/.exec(it)[1]) : null,
      date: Date.parse(tag(it, 'pubDate')) || 0,
    });
  }
  // only recent news (Bing sometimes mixes in articles that are years old)
  const fresh = items.filter((i) => !i.date || Date.now() - i.date < 14 * 24 * 3600 * 1000);
  fresh.sort((a, b) => b.date - a.date);
  return { city, items: fresh.slice(0, 20) };
}

module.exports = { cityNews };
