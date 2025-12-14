import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import {
  getEspnTeams,
  getEspnAthleteDirectory,
  normalizeName,
} from "@/lib/espn";
import { getRosterMap } from "@/lib/nflverse";
import { query } from "@/lib/db";
import { fetchWithCache } from "@/lib/cache";

type RawRow = {
  name: string;
  salary: number;
  projection?: number;
  multiplier?: number;
  team?: string;
};

const FILES: Record<string, string> = {
  QB: "qb.json",
  RB: "rb.json",
  WR: "wr.json",
  TE: "te.json",
  DST: "dst.json",
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    // Prefer DB if configured
    if (process.env.DATABASE_URL) {
      try {
        const { rows } = await query<{
          name: string;
          salary: number | null;
          projection: number | null;
          multiplier: number | null;
          team: string | null;
          teamlogo: string | null;
          teamespnid: string | null;
          headshot: string | null;
          espn_id: string | null;
          position: string | null;
        }>(
          `select p.name,
                  ps.salary,
                  ps.projection,
                  ps.multiplier,
                  p.team_abbr as team,
                  p.team_logo as teamLogo,
                  p.team_espn_id as teamEspnId,
                  p.headshot,
                  p.espn_id,
                  p.position
           from players p
           left join player_state ps on ps.espn_id = p.espn_id`
        );
        const teams = await getEspnTeams();
        const abbrToTeam = new Map(teams.map((t) => [t.abbr, t]));
        const idToTeam = new Map(teams.map((t) => [t.id, t]));
        const players: Array<{
          name: string;
          salary: number;
          projection: number;
          multiplier?: number;
          team?: string;
          teamLogo?: string;
          teamEspnId?: string;
          headshot?: string;
          espnId?: string;
          position: string;
        }> = [];
        for (const r of rows) {
          const aliasMap: Record<string, string> = { WAS: "WSH" };
          const rawAbbr = String(r.team || "").toUpperCase();
          let teamAbbr = aliasMap[rawAbbr] || rawAbbr;
          let teamLogo = r.teamlogo || undefined;
          let teamEspnId = r.teamespnid || undefined;
          const espnId = r.espn_id || undefined;
          // Handle DST rows that may lack team fields in DB by mapping name → team
          if (String(r.position || "").toUpperCase() === "DST" && (!teamAbbr || !teamLogo)) {
            const byName = Array.from(abbrToTeam.values()).find(
              (t) => normalizeName(t.name) === normalizeName(r.name)
            );
            if (byName) {
              teamAbbr = byName.abbr || teamAbbr;
              teamLogo = byName.logo || teamLogo;
              teamEspnId = byName.id || teamEspnId;
            }
          }
          // Disambiguate LA and/or fill missing logo via ESPN athlete → team
          if ((teamAbbr === "LA" || !teamLogo) && espnId) {
            try {
              const athleteUrl = `https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/athletes/${espnId}`;
              const athlete = await fetchWithCache<any>(
                `espn_athlete_meta_${espnId}`,
                athleteUrl,
                24 * 60 * 60 * 1000
              );
              const teamRef = athlete?.team?.$ref || athlete?.team?.href || "";
              const m = String(teamRef).match(/teams\/(\d+)/);
              const tid = m?.[1];
              if (tid) {
                const byId = idToTeam.get(String(tid));
                if (byId) {
                  teamAbbr = byId.abbr;
                  teamLogo = byId.logo || teamLogo;
                  teamEspnId = byId.id || teamEspnId;
                }
              }
            } catch {}
          }
          // Fill logo from teams map if still missing
          if (!teamLogo && teamAbbr) {
            const t = abbrToTeam.get(teamAbbr);
            if (t) {
              teamLogo = t.logo || teamLogo;
              teamEspnId = t.id || teamEspnId;
            }
          }
          let headshot = r.headshot || undefined;
          if (!headshot && espnId) {
            headshot = `https://a.espncdn.com/i/headshots/nfl/players/full/${espnId}.png`;
          }
          players.push({
            name: r.name,
            salary: Number(r.salary ?? 0),
            projection: Number(r.projection ?? 0),
            multiplier: r.multiplier ?? 1,
            team: teamAbbr || undefined,
            teamLogo,
            teamEspnId,
            headshot,
            espnId,
            position: String(r.position || "").toUpperCase(),
          });
        }
        if (players.length > 0) {
          return NextResponse.json({ players });
        }
      } catch {}
    }
    const root = path.resolve(process.cwd(), "..");
    const [teams, rosterMap, athleteDir] = await Promise.all([
      getEspnTeams(),
      getRosterMap(),
      getEspnAthleteDirectory(),
    ]);
    const abbrToTeam = new Map(teams.map((t) => [t.abbr, t]));
    const idToTeam = new Map(teams.map((t) => [t.id, t]));
    const rows: Array<{
      name: string;
      salary: number;
      projection: number;
      multiplier?: number;
      team?: string;
      teamLogo?: string;
      teamEspnId?: string;
      headshot?: string;
      espnId?: string;
      position: string;
    }> = [];
    for (const [pos, file] of Object.entries(FILES)) {
      const p = path.join(root, file);
      if (!fs.existsSync(p)) continue;
      const content = fs.readFileSync(p, "utf8");
      const arr = JSON.parse(content) as RawRow[];
      for (const r of arr) {
        const rosterEntry =
          rosterMap[normalizeName(r.name)] ||
          (r.team
            ? rosterMap[`${normalizeName(r.name)}|${normalizeName(r.team)}`]
            : undefined);
        // Special-case DST: map team by display name → team metadata
        if (pos === "DST") {
          const teamByName = teams.find((t) => normalizeName(t.name) === normalizeName(r.name));
          if (teamByName) {
            rows.push({
              name: r.name,
              salary: Number(r.salary ?? 0),
              projection: Number(r.projection ?? 0),
              multiplier: typeof r.multiplier === "number" ? r.multiplier : 1,
              team: teamByName.abbr,
              teamLogo: teamByName.logo,
              teamEspnId: teamByName.id,
              headshot: undefined,
              espnId: undefined,
              position: pos,
            });
            continue;
          }
        }
        const teamAbbrRaw = (
          r.team ||
          rosterEntry?.teamAbbr ||
          ""
        ).toUpperCase();
        const rosterTeamAbbr = (rosterEntry?.teamAbbr || "").toUpperCase();
        // If slate says LA, prefer precise roster team (LAR/LAC) when available
        const teamAbbr =
          teamAbbrRaw === "LA" && rosterTeamAbbr && rosterTeamAbbr !== "LA"
            ? rosterTeamAbbr
            : teamAbbrRaw;
        const aliasMap: Record<string, string> = { WAS: "WSH" };
        let canonAbbr = aliasMap[teamAbbr] || teamAbbr;
        let t = abbrToTeam.get(canonAbbr);
        let espnId = rosterEntry?.espnId;
        const nameKey = normalizeName(r.name);
        if (!espnId) espnId = athleteDir[nameKey]?.id;
        let headshot = rosterEntry?.headshot;
        if (!headshot && espnId) {
          headshot = `https://a.espncdn.com/i/headshots/nfl/players/full/${espnId}.png`;
        }
        if ((!t || teamAbbr === "LA") && espnId) {
          try {
            const athleteUrl = `https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/athletes/${espnId}`;
            const athlete = await fetchWithCache<any>(
              `espn_athlete_meta_${espnId}`,
              athleteUrl,
              24 * 60 * 60 * 1000
            );
            const teamRef = athlete?.team?.$ref || athlete?.team?.href || "";
            const m = String(teamRef).match(/teams\/(\d+)/);
            const teamId = m?.[1];
            if (teamId) {
              const byId = idToTeam.get(String(teamId));
              if (byId) {
                t = byId;
                canonAbbr = byId.abbr;
              }
            }
          } catch {}
        }
        rows.push({
          name: r.name,
          salary: Number(r.salary ?? 0),
          projection: Number(r.projection ?? 0),
          multiplier: typeof r.multiplier === "number" ? r.multiplier : 1,
          team: canonAbbr || teamAbbr,
          teamLogo: t?.logo,
          teamEspnId: t?.id,
          headshot,
          espnId,
          position: pos,
        });
      }
    }
    return NextResponse.json({ players: rows });
  } catch (e: any) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
