// US states: primary time zone and a 'northern' flag (our heuristic for higher
// geomagnetic exposure). States spanning two zones use the one covering most farmland.
export const STATES = [
  { code:'AL', name:'Alabama',        tz:'America/Chicago',     northern:false },
  { code:'AK', name:'Alaska',         tz:'America/Anchorage',   northern:true  },
  { code:'AZ', name:'Arizona',        tz:'America/Phoenix',     northern:false },
  { code:'AR', name:'Arkansas',       tz:'America/Chicago',     northern:false },
  { code:'CA', name:'California',     tz:'America/Los_Angeles', northern:false },
  { code:'CO', name:'Colorado',       tz:'America/Denver',      northern:false },
  { code:'CT', name:'Connecticut',    tz:'America/New_York',    northern:false },
  { code:'DE', name:'Delaware',       tz:'America/New_York',    northern:false },
  { code:'FL', name:'Florida',        tz:'America/New_York',    northern:false },
  { code:'GA', name:'Georgia',        tz:'America/New_York',    northern:false },
  { code:'HI', name:'Hawaii',         tz:'Pacific/Honolulu',    northern:false },
  { code:'ID', name:'Idaho',          tz:'America/Boise',       northern:true  },
  { code:'IL', name:'Illinois',       tz:'America/Chicago',     northern:false },
  { code:'IN', name:'Indiana',        tz:'America/Indiana/Indianapolis', northern:false },
  { code:'IA', name:'Iowa',           tz:'America/Chicago',     northern:false },
  { code:'KS', name:'Kansas',         tz:'America/Chicago',     northern:false },
  { code:'KY', name:'Kentucky',       tz:'America/New_York',    northern:false },
  { code:'LA', name:'Louisiana',      tz:'America/Chicago',     northern:false },
  { code:'ME', name:'Maine',          tz:'America/New_York',    northern:true  },
  { code:'MD', name:'Maryland',       tz:'America/New_York',    northern:false },
  { code:'MA', name:'Massachusetts',  tz:'America/New_York',    northern:false },
  { code:'MI', name:'Michigan',       tz:'America/Detroit',     northern:true  },
  { code:'MN', name:'Minnesota',      tz:'America/Chicago',     northern:true  },
  { code:'MS', name:'Mississippi',    tz:'America/Chicago',     northern:false },
  { code:'MO', name:'Missouri',       tz:'America/Chicago',     northern:false },
  { code:'MT', name:'Montana',        tz:'America/Denver',      northern:true  },
  { code:'NE', name:'Nebraska',       tz:'America/Chicago',     northern:false },
  { code:'NV', name:'Nevada',         tz:'America/Los_Angeles', northern:false },
  { code:'NH', name:'New Hampshire',  tz:'America/New_York',    northern:true  },
  { code:'NJ', name:'New Jersey',     tz:'America/New_York',    northern:false },
  { code:'NM', name:'New Mexico',     tz:'America/Denver',      northern:false },
  { code:'NY', name:'New York',       tz:'America/New_York',    northern:false },
  { code:'NC', name:'North Carolina', tz:'America/New_York',    northern:false },
  { code:'ND', name:'North Dakota',   tz:'America/Chicago',     northern:true  },
  { code:'OH', name:'Ohio',           tz:'America/New_York',    northern:false },
  { code:'OK', name:'Oklahoma',       tz:'America/Chicago',     northern:false },
  { code:'OR', name:'Oregon',         tz:'America/Los_Angeles', northern:false },
  { code:'PA', name:'Pennsylvania',   tz:'America/New_York',    northern:false },
  { code:'RI', name:'Rhode Island',   tz:'America/New_York',    northern:false },
  { code:'SC', name:'South Carolina', tz:'America/New_York',    northern:false },
  { code:'SD', name:'South Dakota',   tz:'America/Chicago',     northern:true  },
  { code:'TN', name:'Tennessee',      tz:'America/Chicago',     northern:false },
  { code:'TX', name:'Texas',          tz:'America/Chicago',     northern:false },
  { code:'UT', name:'Utah',           tz:'America/Denver',      northern:false },
  { code:'VT', name:'Vermont',        tz:'America/New_York',    northern:true  },
  { code:'VA', name:'Virginia',       tz:'America/New_York',    northern:false },
  { code:'WA', name:'Washington',     tz:'America/Los_Angeles', northern:true  },
  { code:'WV', name:'West Virginia',  tz:'America/New_York',    northern:false },
  { code:'WI', name:'Wisconsin',      tz:'America/Chicago',     northern:true  },
  { code:'WY', name:'Wyoming',        tz:'America/Denver',      northern:false },
];

export const stateByCode = code => STATES.find(s => s.code === code);

// Offered as an override for farms near a time zone boundary.
export const TIME_ZONES = [
  ['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'],
  ['America/Phoenix', 'Mountain, no daylight saving'], ['America/Los_Angeles', 'Pacific'],
  ['America/Anchorage', 'Alaska'], ['Pacific/Honolulu', 'Hawaii'],
];

/* ---------- time formatting (every time on screen goes through here) ---------- */
const formatters = new Map();
export function timeParts(t, tz) {
  if (!formatters.has(tz)) {
    formatters.set(tz, new Intl.DateTimeFormat('en-US', {
      timeZone: tz, weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
      hour: 'numeric', minute: '2-digit', hour12: true, timeZoneName: 'short',
    }));
  }
  const p = Object.fromEntries(formatters.get(tz).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  const h12 = Number(p.hour) % 12;
  const pm = p.dayPeriod.toUpperCase() === 'PM';
  return { ...p, ap: pm ? 'pm' : 'am', hour24: h12 + (pm ? 12 : 0) };
}
/** "10 am" */
export const fmtHour = (t, tz) => { const p = timeParts(t, tz); return `${p.hour} ${p.ap}`; };
/** "Fri 10 am" */
export const fmtTime = (t, tz) => `${timeParts(t, tz).weekday} ${fmtHour(t, tz)}`;
/** "6:40 pm", with the date added when it is not the same local day as `now` */
export function fmtClock(t, tz, now = Date.now()) {
  const p = timeParts(t, tz), n = timeParts(now, tz);
  const clock = `${p.hour}:${p.minute} ${p.ap}`;
  return p.day === n.day && p.month === n.month && p.year === n.year ? clock : `${clock}, ${p.weekday} ${p.month} ${p.day}`;
}
/** "CDT" */
export const zoneAbbr = (t, tz) => timeParts(t, tz).timeZoneName;
