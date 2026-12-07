# roasted.

Turn any X account into a dating profile built from its **real** public data: swipe through its prompts, red flags and green flags, get its dating type and a verdict, and share the card.

A ZARV PRODUCTION.

## What is real, and where it comes from

Everything on screen comes from X data read when someone opens the door. Nothing is made up, and nothing is estimated without saying so.

| Room | What it shows | Source |
|---|---|---|
| The Nursery | join date, nights since, "based in" country, name changes, bio | X profile + X's "About this account" |
| The Library | total posts, posts per day since joining, likes given, media count | X profile counters |
| The Clock Room | which hour and weekday it posts most, posts between midnight and 5 AM | timestamps of its recent posts, shown in the **viewer's** time zone |
| The Mirror | followers, following, ratio, checkmark type | X profile |
| The Basement | accounts it replies to most, accounts it reposts most | its recent posts |
| The Confession | its most-liked post of its own, with likes, reposts, replies, views | its recent posts |
| The Walls | words it uses most (common words removed) | its recent posts |
| The Silence | longest gap between posts, when it was last seen | its recent posts |
| The Diagnosis | one possession, with the exact number that triggered it | the numbers above |

"Recent posts" means the timeline X will show publicly: by default up to 8 pages (about 160 items, replies and reposts included). Every room that uses them says exactly how many posts and which dates.

### The possessions (rules in `lib/compute.js`)
Checked in this order:
- **The Sealed Room**: account is protected.
- **The Sleeper**: fewer than 5 recent posts could be read.
- **The Poltergeist**: 15 or more posts a day.
- **The Whisperer**: half or more of its posts are replies to others.
- **The Echo**: 45% or more are reposts.
- **The Preacher**: its posts average likes of at least 1% of its followers (and it has 100+ followers).
- **The Ghost**: fewer than 0.3 posts a day.
- **The Haunted**: everyone else.

## Data source: free by default

- **FxTwitter API** (`api.fxtwitter.com`, open source, no key, no cost). Rate limit: 1000 requests per minute per IP. Its timeline sometimes fails for a moment, so every call is retried 3 times.
- Results are cached at Vercel's edge for 1 hour per handle, so a viral day doesn't hammer the API.
- **Optional official X API** as backup: set `X_BEARER_TOKEN` and it is used automatically whenever FxTwitter's timeline fails. Set `DATA_SOURCE=x` to use only the official API. X's pay-per-use price is about $0.01 per profile + $0.005 per post read (~$0.51 per user at 100 posts).

## Deploy (Vercel + GitHub, about 5 minutes)

1. Create a new **empty** repository on GitHub (e.g. `possessed`).
2. Upload every file in this folder to it (GitHub → *Add file → Upload files*, drag the folder contents in, commit).
3. Go to vercel.com → *Add New → Project* → import that repository. Framework preset: **Other**. Leave build settings empty. Click **Deploy**.
4. Done. Open `https://<your-project>.vercel.app`. Share links look like `/u/elonmusk` and show that account's poster as the preview on X.
5. (Optional) Add your own domain in Vercel → Settings → Domains.

Environment variables (Vercel → Settings → Environment Variables), all optional:

| Name | What it does |
|---|---|
| `X_BEARER_TOKEN` | official X API key, used as backup |
| `DATA_SOURCE` | `x` to use only the official API |
| `TIMELINE_PAGES` | how many timeline pages to read (default 8, about 20 posts each) |
| `FX_BASE` | your own self-hosted FxEmbed instance, if you outgrow the public one |

## Files

- `index.html`: the whole film (scenes, animation, synthesised sound, poster drawing)
- `api/dossier.js`: reads X data and returns the dossier JSON
- `api/img.js`: same-origin proxy for profile pictures (needed to draw the downloadable poster)
- `api/og.js`: the 1200×630 link-preview image
- `api/page.js`: serves `/u/<handle>` with that preview attached
- `lib/compute.js`: every number and rule, in one file
- `lib/fx.js`, `lib/xofficial.js`: the two data sources
- `test/compute.test.js`: run `npm test` to check the maths against hand-counted examples
- `preview/`: builds a single-file preview from a recorded real dossier

Not affiliated with X Corp.
