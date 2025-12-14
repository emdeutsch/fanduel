import { getCache, setCache } from "@/lib/cache";
import zlib from "node:zlib";

type RosterRow = {
  full_name: string;
  team: string;
  espn_id?: string;
  headshot_url?: string;
};

export type RosterMapEntry = {
  espnId?: string;
  headshot?: string;
  teamAbbr?: string;
};

function normalize(s: string): string {
  return String(s || "")
    .toUpperCase()
    .replace(/[^A-Z\s]/g, "")
    .replace(/\b(JR|SR|III|II|IV)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function getRosterMap(): Promise<Record<string, RosterMapEntry>> {
  const seasonYear = new Date().getFullYear();
  const cacheKey = `nflverse_roster_map_weekly_${seasonYear}_v3`;
  const cached = getCache<Record<string, RosterMapEntry>>(cacheKey);
  if (cached) return cached;
  // nflverse weekly roster CSV (gz) from official releases; includes headshot_url and espn_id
  const url = `https://github.com/nflverse/nflverse-data/releases/download/weekly_rosters/roster_weekly_${seasonYear}.csv.gz`;
  const res = await fetch(url);
  if (!res.ok)
    throw new Error(`Failed to fetch nflverse roster: ${res.status}`);
  const arr = Buffer.from(await res.arrayBuffer());
  const csv = zlib.gunzipSync(arr).toString("utf8");
  const lines = csv.split(/\r?\n/);
  const header = parseCsvLine(lines[0]);
  const idxFull = header.indexOf("full_name");
  const idxTeam = header.indexOf("team");
  const idxEspn = header.indexOf("espn_id");
  const idxHead = header.indexOf("headshot_url");
  const map: Record<string, RosterMapEntry> = {};
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cols = parseCsvLine(line).map(unquoteCsvField);
    const full = cols[idxFull] || "";
    const team = cols[idxTeam] || "";
    const espn = cols[idxEspn] || "";
    const head = cols[idxHead] || "";
    if (!full) continue;
    const key = normalize(full);
    const entry: RosterMapEntry = {};
    if (espn) entry.espnId = espn;
    if (head) entry.headshot = head;
    if (team) entry.teamAbbr = team;
    // Prefer specific headshot_url; fallback to ESPN CDN if espnId present
    if (!entry.headshot && entry.espnId) {
      entry.headshot = `https://a.espncdn.com/i/headshots/nfl/players/full/${entry.espnId}.png`;
    }
    map[key] = entry;
    // also index by name+team for edge cases
    if (team) map[`${key}|${normalize(team)}`] = entry;
  }
  setCache(cacheKey, map, 24 * 60 * 60 * 1000);
  return map;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function unquoteCsvField(s: string): string {
  if (s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"') {
    return s.slice(1, -1).replace(/""/g, '"');
  }
  return s;
}
