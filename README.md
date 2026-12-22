# Field Forecast

Solar storms can throw off the GPS that steers tractors. Field Forecast reads NOAA's space weather forecast and tells US farmers whether to go, use caution or park, for the job they have planned and the GPS signal they use.

**Live site:** https://rimmal-sheikh.github.io/field-forecast/

You can also replay two real storms, May 2024 and November 2025, using the readings measured at the time.

## Run it locally

There is nothing to install or build. Start any web server in this folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Tests need Node 22 or newer:

```bash
node --test
```

## How it decides

NOAA forecasts a number called Kp for every 3 hours. It measures how disturbed Earth's magnetic field is, and it maps to NOAA's storm levels, G1 to G5. How much storm is too much depends on the job:

| Job | Go | Caution | Park |
|---|---|---|---|
| Sub-inch work, such as strip-till | G0 | G1–G2 | G3+ |
| Planting and harvest | G0–G1 | G2–G3 | G4+ |
| Spraying, spreading, tillage | G0–G2 | G3–G4 | G5 |

Northern states are one step stricter. Caution and Park blocks in a row are joined to show how long the trouble lasts.

These cut-offs are our own rule of thumb, based on NOAA's storm descriptions. They haven't been tested against field data. They live in [js/config.js](js/config.js), along with the jobs listed for each crop. The logic is in [js/decide.js](js/decide.js).

## Limits

- Kp is one number for the whole planet, so conditions at your farm may differ.
- The forecast covers about 3 days and can change. Check it again before you head out.
- Replays use measured readings. A forecast at the time would have been less certain.
- "Get alerts" is a preview and doesn't send anything yet.

## Data

- Forecasts, alerts and live Kp come from [NOAA's Space Weather Prediction Center](https://www.swpc.noaa.gov) (public domain).
- Storm replays use the Kp index from [GFZ Potsdam](https://kp.gfz.de), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The browser fetches NOAA's data directly. If NOAA can't be reached, the site uses the last copy it saved, then the one in `data/cache/`. To update that copy:

```bash
node scripts/fetch-noaa.mjs
```

Field Forecast is independent of NOAA, GFZ Potsdam and equipment makers.
