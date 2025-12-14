import { fetchWithCache } from "@/lib/cache";

export type TeamRecord = {
  id: string; // espn id as string
  abbr: string;
  name: string;
  logo: string;
  color_primary?: string;
  color_secondary?: string;
};

export async function getEspnTeams(): Promise<TeamRecord[]> {
  const data = await fetchWithCache<any>(
    "espn_nfl_teams_index",
    "https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams",
    24 * 60 * 60 * 1000
  );
  const teams: TeamRecord[] = [];
  const items = data?.sports?.[0]?.leagues?.[0]?.teams ?? data?.teams ?? [];
  for (const t of items) {
    const team = t?.team ?? t; // handle two possible shapes
    if (!team) continue;
    const logo = team.logos?.[0]?.href || team.logo || "";
    teams.push({
      id: String(team.id ?? ""),
      abbr: String(team.abbreviation ?? "").toUpperCase(),
      name: String(team.displayName ?? team.name ?? ""),
      logo,
      color_primary: team.color,
      color_secondary: team.alternateColor,
    });
  }
  return teams;
}

export type InjuryRecord = {
  teamId: string;
  playerId?: string;
  playerName: string;
  status?: string;
  practiceStatus?: string;
  note?: string;
};

async function fetchJson<T = any>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed ${url}: ${res.status}`);
  return (await res.json()) as T;
}

export async function getEspnTeamInjuries(
  teamId: string
): Promise<InjuryRecord[]> {
  const root = await fetchWithCache<any>(
    `espn_team_${teamId}_injuries_root`,
    `https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/teams/${teamId}/injuries`,
    10 * 60 * 1000
  );
  const items: string[] = (root?.items || []).map(
    (i: any) => i.$ref || i.href || i
  );
  const results: InjuryRecord[] = [];
  for (const href of items) {
    try {
      const inj = await fetchWithCache<any>(
        `espn_injury_${encodeURIComponent(href)}`,
        href,
        10 * 60 * 1000
      );
      const athleteUrl = inj?.athlete?.$ref || inj?.athlete?.href;
      let playerName = inj?.athlete?.displayName || "";
      let playerId: string | undefined = undefined;
      if (athleteUrl) {
        const athlete = await fetchWithCache<any>(
          `espn_athlete_${encodeURIComponent(athleteUrl)}`,
          athleteUrl,
          24 * 60 * 60 * 1000
        );
        playerName = athlete?.displayName || playerName;
        playerId = String(athlete?.id ?? "");
      }
      const status = inj?.status?.description || inj?.status || inj?.type?.text;
      const practiceStatus =
        inj?.practiceStatus?.description ||
        inj?.practiceStatus?.text ||
        inj?.practiceStatus;
      const note =
        (typeof inj?.details === "string"
          ? inj?.details
          : inj?.details?.detail ||
            inj?.details?.description ||
            inj?.details?.type) ||
        inj?.description ||
        inj?.note ||
        undefined;
      if (playerName) {
        results.push({
          teamId,
          playerId,
          playerName,
          status,
          practiceStatus,
          note,
        });
      }
    } catch {
      // skip on error
    }
  }
  return results;
}

export async function getEspnAllInjuries(): Promise<InjuryRecord[]> {
  const teams = await getEspnTeams();
  const all: InjuryRecord[] = [];
  for (const t of teams) {
    try {
      const one = await getEspnTeamInjuries(t.id);
      all.push(...one);
    } catch {
      // continue
    }
  }
  return all;
}

export function normalizeName(name: string): string {
  return String(name || "")
    .toUpperCase()
    .replace(/[^A-Z\s]/g, "")
    .replace(/\b(JR|SR|III|II|IV)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export type AthleteDirectoryEntry = {
  id: string;
  displayName: string;
};

export async function getEspnAthleteDirectory(): Promise<
  Record<string, AthleteDirectoryEntry>
> {
  // Fetch a large list of athlete refs; parse IDs from URLs to avoid N requests
  const data = await fetchWithCache<any>(
    "espn_nfl_athletes_index",
    "https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/athletes?limit=20000",
    24 * 60 * 60 * 1000
  );
  const items = data?.items ?? [];
  const map: Record<string, AthleteDirectoryEntry> = {};
  for (const it of items) {
    const ref: string = it?.$ref || it?.href || "";
    if (!ref) continue;
    const m = ref.match(/\/athletes\/(\d+)/);
    const id = m?.[1];
    const displayName = it?.displayName || it?.name || "";
    if (!id || !displayName) continue;
    const key = normalizeName(displayName);
    map[key] = { id, displayName };
  }
  return map;
}

export type NewsItem = {
  id: string;
  headline: string;
  description?: string;
  published: string;
  link?: string;
  images?: { url: string }[];
  source?: string;
};

export async function getEspnNews(teamId?: string): Promise<NewsItem[]> {
  const base = teamId
    ? `https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/${teamId}/news`
    : `https://site.api.espn.com/apis/site/v2/sports/football/nfl/news`;
  const key = teamId ? `espn_news_team_${teamId}` : `espn_news_nfl`;
  const data = await fetchWithCache<any>(key, base, 10 * 60 * 1000);
  const articles = data?.articles ?? data?.items ?? [];
  return articles.map((a: any) => ({
    id: String(a?.id ?? a?.link ?? a?.headline ?? Math.random()),
    headline: a?.headline || a?.title || "",
    description: a?.description || a?.summary,
    published: a?.published || a?.lastModified || new Date().toISOString(),
    link: a?.links?.web?.href || a?.link,
    images: a?.images || [],
    source: a?.source || a?.byline,
  }));
}

export async function getEspnAthleteNews(
  athleteId: string
): Promise<NewsItem[]> {
  const ttl = 10 * 60 * 1000;
  // Primary: league news filtered by player
  const urlPlayers = `https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?players=${encodeURIComponent(
    athleteId
  )}`;
  const keyPlayers = `espn_news_players_${athleteId}`;
  let data = await fetchWithCache<any>(keyPlayers, urlPlayers, ttl);
  let articles = data?.articles ?? data?.items ?? [];
  // Fallback: entities filter
  if (!articles || articles.length === 0) {
    const urlEntities = `https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?entities=athlete:${encodeURIComponent(
      athleteId
    )}`;
    const keyEntities = `espn_news_entities_${athleteId}`;
    data = await fetchWithCache<any>(keyEntities, urlEntities, ttl);
    articles = data?.articles ?? data?.items ?? [];
  }
  const filtered = (articles || []).filter((a: any) => {
    const cats = Array.isArray(a?.categories) ? a.categories : [];
    for (const c of cats) {
      if (c?.type === "athlete") {
        const cid = String(c?.athleteId ?? c?.athlete?.id ?? "");
        if (cid && cid === String(athleteId)) return true;
        const cuid = String(c?.uid ?? "");
        if (cuid.includes(`~a:${athleteId}`)) return true;
      }
    }
    return false;
  });
  return filtered.map((a: any) => ({
    id: String(a?.id ?? a?.link ?? a?.headline ?? Math.random()),
    headline: a?.headline || a?.title || "",
    description: a?.description || a?.summary,
    published: a?.published || a?.lastModified || new Date().toISOString(),
    link: a?.links?.web?.href || a?.link,
    images: a?.images || [],
    source: a?.source || a?.byline,
  }));
}
