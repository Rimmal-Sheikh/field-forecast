# Field Forecast

Field Forecast turns NOAA's free space weather forecast into a plain **Go / Caution / Park** fieldwork plan for US farmers who steer by GPS. It answers two questions NOAA's Kp numbers don't: can I do this job today, and if not, how long will I be stuck? You can replay two real storms (May 2024 and November 2025) with real historical data.

It is a planning outlook. It never promises exact outage times or accuracy.

## Run it

It's a static site: no build step, keys or accounts. ES modules need a server, so opening `index.html` directly won't work.

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. `npx serve .` works too.

Run the tests (Node 22 or newer):

```bash
node --test
```

## Refresh the saved NOAA copy

```bash
node scripts/fetch-noaa.mjs
```

This needs Node 18+. It saves NOAA's four feeds to `data/cache/`, which the app uses only when NOAA can't be reached *and* the browser has no copy of its own. The forecast covers about 3 days, so **run it shortly before a demo or deploy**. Once the saved forecast is in the past, the app says so and offers the May 2024 replay.

The browser can read NOAA directly (all four feeds send `Access-Control-Allow-Origin: *`, checked December 2026), so no proxy is needed.

## How the decision works

1. Each 3-hour block has a Kp value, which maps to NOAA's G-level (`kpToG`).
2. The task sets a tier: A needs sub-inch accuracy, B is planting and row work, C is tolerant work.
3. The tier and G-level give the status:

| Tier | Go | Caution | Park |
|---|---|---|---|
| A | G0 | G1–G2 | G3+ |
| B | G0–G1 | G2–G3 | G4+ |
| C | G0–G2 | G3–G4 | G5 |

4. Northern states are one step stricter.
5. Touching Caution and Park blocks merge into one window, which gives "How long?".

**The thresholds are our own heuristic**, anchored to NOAA's scale descriptions. The app says so under **How we decide**. All cut-offs and copy are in [js/config.js](js/config.js); the logic is in [js/decide.js](js/decide.js).

## Data and licences

- **Live forecast, alerts, live Kp:** NOAA Space Weather Prediction Center, public domain.
- **Replays:** Kp index from GFZ Potsdam, https://kp.gfz.de, CC BY 4.0. Values match GFZ's published definitive Kp.

Not affiliated with NOAA, John Deere or any equipment maker.

## Deploy

- **GitHub Pages:** push to `main`, then Settings → Pages → deploy from branch, root folder.
- **Netlify:** drag this folder onto the Netlify dashboard.

## Demo script (2 minutes)

1. **Hook (20 s):** "In May 2024 a solar storm hit during corn planting. Tractors stopped mid-field and it cost US farmers an estimated $500 million. A John Deere dealer told customers to switch off RTK and said it was searching for a tool to warn them in advance. We built it."
2. **Replay (40 s):** Replay a real storm → Gannon storm. Nebraska, corn, row-crop planting, RTK. It opens on Thursday 7 pm: GO. Drag to Friday 10 am: it flips to **PARK**. Show the window: Fri 10 am → Sun 1 am, 39 hours.
3. **Task matters (20 s):** switch Task to Broadcast spraying. The window shrinks to 33 hours, 27 of them only Caution. "Same storm, different job, different answer."
4. **Is it me or the sun? (15 s):** tap it during the storm: "It's probably the sun."
5. **Live (15 s):** Exit replay to show today's NOAA forecast. Save a farm profile beforehand, or you'll land on the setup screen.
6. **Close (10 s):** "NOAA tells you Kp. We tell you whether to plant, and for how long you'll be stuck."

## Known limits

- Kp is one number for the whole planet, every 3 hours. Local conditions can differ.
- The thresholds are a heuristic and haven't been validated against field data.
- Replays use Kp as measured. A real forecast would have been less certain.
- No equipment integration. "Get alerts" is a mock-up and sends nothing.

## Choices made where the spec was open

- **Missing Kp shows "No data".** A blank value never counts as 0, which would read as Go.
- **Live Kp must be under 30 minutes old** to override the forecast, and is re-fetched after 2 minutes, not 15.
- **NOAA alerts are matched on the headline.** Other alerts can mention "Geomagnetic Latitude" in their body text.
- **NOAA's daily G-levels are matched by date.** In the live feed, key `"1"` is today, not tomorrow. NOAA's days are UTC, so the app shows when each starts in local time.
- **Go boxes are pale green with a dark letter.** Dark text on the solid green isn't readable enough.
- **Windows already under way show their real start**, plus hours left. Finished ones are hidden.
- **Task and correction can be changed on the main screen**, in live mode as well as replay.
- **During a G5 storm**, the "do this instead" list warns that even tolerant work may see large errors.
