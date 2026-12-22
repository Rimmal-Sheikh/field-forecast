#!/usr/bin/env node
// Node 18+. Saves the four NOAA feeds to data/cache/ as the app's last-resort fallback.
import { mkdir, writeFile } from 'node:fs/promises';

const SWPC = 'https://services.swpc.noaa.gov';
const FEEDS = {
  'kp-forecast': `${SWPC}/products/noaa-planetary-k-index-forecast.json`,
  'noaa-scales': `${SWPC}/products/noaa-scales.json`,
  alerts: `${SWPC}/products/alerts.json`,
  'kp-1m': `${SWPC}/json/planetary_k_index_1m.json`,
};
const dir = new URL('../data/cache/', import.meta.url);
await mkdir(dir, { recursive: true });

for (const [name, url] of Object.entries(FEEDS)) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    JSON.parse(text); // never save a broken file
    const newest = [...text.matchAll(/"(?:time_tag|issue_datetime|DateStamp)":\s*"([^"]+)"/g)].map(m => m[1]).sort().at(-1);
    await writeFile(new URL(`${name}.json`, dir), text);
    console.log(`${name}.json  ${(text.length / 1024).toFixed(1)} KB  newest: ${newest ?? 'n/a'}`);
  } catch (err) {
    console.error(`${name}: FAILED (${err.message})`);
    if (name === 'kp-forecast') process.exitCode = 1;
  }
}
