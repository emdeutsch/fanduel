import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const espnId = searchParams.get("espnId");
    if (!espnId)
      return NextResponse.json({ error: "espnId required" }, { status: 400 });
    const seasonsParam = searchParams.get("seasons");
    const seasons = seasonsParam
      ? seasonsParam
          .split(",")
          .map((s) => Number(s.trim()))
          .filter(Boolean)
      : [];

    const seasonRows = await query<{
      season: number;
      games: number | null;
      team_abbr: string | null;
      position: string | null;
      passing_yards: string | null;
      passing_tds: string | null;
      interceptions: string | null;
      rushing_yards: string | null;
      rushing_tds: string | null;
      receiving_yards: string | null;
      receiving_tds: string | null;
      receptions: string | null;
      targets: string | null;
      fantasy_points: string | null;
    }>(
      seasons.length > 0
        ? `select * from player_season_stats where espn_id = $1 and season = any($2::int[]) order by season desc`
        : `select * from player_season_stats where espn_id = $1 order by season desc limit 2`,
      seasons.length > 0 ? [espnId, seasons] : [espnId]
    );

    const gameRows = await query<{
      season: number;
      week: number;
      team_abbr: string | null;
      position: string | null;
      opponent: string | null;
      passing_yards: string | null;
      passing_tds: string | null;
      interceptions: string | null;
      rushing_yards: string | null;
      rushing_tds: string | null;
      receiving_yards: string | null;
      receiving_tds: string | null;
      receptions: string | null;
      targets: string | null;
      fantasy_points: string | null;
    }>(
      seasons.length > 0
        ? `select * from player_game_logs where espn_id = $1 and season = any($2::int[]) order by season desc, week desc`
        : `select * from player_game_logs where espn_id = $1 and season in (select season from player_season_stats where espn_id = $1 order by season desc limit 2) order by season desc, week desc`,
      seasons.length > 0 ? [espnId, seasons] : [espnId]
    );

    return NextResponse.json({
      seasons: seasonRows.rows,
      games: gameRows.rows,
    });
  } catch (e: any) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
