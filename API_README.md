# README — Free NFL Data (Images, Teams, Injuries) for Our UI

> **Context:** We already have **player names** in our DB. We need to add **player images (headshots), team metadata (logos/colors/IDs), and current injury statuses** with a **\$0 cost** stack.

This guide shows a pragmatic, free approach using open/unofficial endpoints plus an open data project. We’ll build a tiny fetch/cache layer so the UI can query normalized JSON without worrying about upstream quirks.

---

## TL;DR Architecture

1. **Static-ish catalogs (batch + cache):**

   * **Players & ID mapping** → Load **Sleeper players** dump and/or **nflverse rosters**.
   * **Teams & logos/colors** → Load **nflverse teams**.
   * Normalize and store to our DB (or local JSON/Parquet) and expose via `/players` & `/teams` endpoints.

2. **Dynamic data (refresh periodically):**

   * **Injury statuses** → **ESPN team-injuries JSON** per team, cached in our store with short TTL (e.g., 10–15 minutes in-season, longer off-season). Expose via `/injuries/:teamId` or `/injuries?team=KAN`.

3. **Images:**

   * Prefer `headshot_url` from **nflverse rosters**.
   * Else construct ESPN headshot URL from ESPN player ID.
   * Team logos via **nflverse teams**; optional fallback via **TheSportsDB** free API.

---

## Data Sources (Free)

* **Sleeper Players (no auth):**

  * `https://api.sleeper.app/v1/players/nfl` (large JSON). Useful for cross-IDs (sometimes includes ESPN/Yahoo/PFR IDs) and canonical name spellings.

* **nflverse (open data, on GitHub/hosted):**

  * **Rosters** table includes `headshot_url` and multiple ID keys (gsis\_id, pfr\_id, espn\_id, sleeper\_id, etc.).
  * **Teams** table includes logos, colors, abbreviations, alt names.
  * **Injuries** (historical/curated) if you want a CSV/Parquet alternative; for freshest week-to-week statuses we’ll use ESPN below.

* **ESPN (unofficial JSON):**

  * Teams index: `https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams`
  * Team injuries: `https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/teams/{TEAM_ID}/injuries`
  * Headshot CDN pattern (when you have an ESPN player ID):

    * `https://a.espncdn.com/i/headshots/nfl/players/full/{ESPN_ID}.png`

* **TheSportsDB (optional fallback images; free key):**

  * Team badges and some player cutouts (30 req/min on free plan). Use only as fallback.

> **Note:** ESPN endpoints are undocumented and can change. Use caching + error handling. Be gentle with request rates.

---

## What We Already Have

* A **players** table with **`full_name`** (or first/last). We’ll add columns for IDs and image URLs.

---

## Target Schemas (Minimal)

### `teams` (normalized)

```sql
id                TEXT PRIMARY KEY,  -- internal team UUID or ESPN numeric id as TEXT
abbr              TEXT,              -- e.g., KC, PHI
name              TEXT,              -- Kansas City Chiefs
espn_id           TEXT,              -- from ESPN teams API (numeric)
logos_primary     TEXT,              -- URL (nflverse or thesportsdb)
color_primary     TEXT,              -- hex
color_secondary   TEXT               -- hex
```

### `players` (augment existing)

```sql
player_id         TEXT PRIMARY KEY,  -- internal or existing
full_name         TEXT,
team_abbr         TEXT,
team_espn_id      TEXT,              -- join key to injuries endpoint
espn_id           TEXT,              -- for ESPN headshots
sleeper_id        TEXT,
pfr_id            TEXT,
headshot_url      TEXT               -- prefer nflverse; else ESPN CDN by espn_id
```

### `injuries` (rolling cache)

```sql
team_espn_id      TEXT,              -- e.g., "12" for KC
fetched_at        TIMESTAMP,
player_espn_id    TEXT,
player_name       TEXT,
status            TEXT,              -- e.g., Questionable, Out
practice_status   TEXT,              -- DNP/Limited/Full etc (when available)
note              TEXT               -- freeform notes
```

---

## Step-by-Step Implementation

### 1) Build the Team Directory

**Option A (recommended):** Use **nflverse teams** as the source of truth for logos/colors/abbrevs, then backfill `espn_id` by joining on `team_abbr` / `name` to the ESPN teams list.

* Fetch nflverse teams into `teams_raw`.
* Fetch ESPN teams JSON once into `espn_teams_raw`.
* Join to assign `espn_id` to each team row; persist to `teams`.

> Store `espn_id` because ESPN injuries are keyed by ESPN team IDs.

### 2) Augment Players with IDs + Headshots

* Load **nflverse rosters** → it includes `headshot_url`, `espn_id`, `sleeper_id`, `gsis_id`, etc.
* Left-join your existing `players` (by name) to nflverse rosters on a robust matcher:

  * Normalize: uppercase, strip accents, trim suffixes (Jr., Sr., III), strip punctuation.
  * Secondary join by (name + team) if ambiguous.
* If `headshot_url` missing but `espn_id` present, construct:

  * `https://a.espncdn.com/i/headshots/nfl/players/full/{espn_id}.png`
* If neither present, try a one-time lookup from **Sleeper players** dump to get `espn_id` or `sleeper_id`, then retry headshot.

> Persist `espn_id`, `sleeper_id`, and `headshot_url` to our `players` table.

### 3) Injuries Fetcher (ESPN) + Cache

* Create a job (cron/worker) that iterates through `teams` and pulls:

  * `GET https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/teams/{espn_id}/injuries`
* The top-level response contains item refs; follow `items[*]` (or \`athle
