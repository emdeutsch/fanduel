import { NextResponse } from "next/server";
import { getEspnAllInjuries, getEspnTeamInjuries } from "@/lib/espn";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const teamId = searchParams.get("teamId");
    if (teamId) {
      // DB path is per-player; for team-level, fall back to ESPN to avoid complex joins for now
      const injuries = await getEspnTeamInjuries(teamId);
      return NextResponse.json({ injuries });
    }
    // Prefer DB if available
    if (process.env.DATABASE_URL) {
      try {
        const { rows } = await query<{
          espn_id: string;
          status: string | null;
          practice_status: string | null;
          note: string | null;
        }>(`select espn_id, status, practice_status, note from injuries`);
        const injuries = rows.map((r) => ({
          teamId: "",
          playerId: r.espn_id,
          playerName: "",
          status: r.status || undefined,
          practiceStatus: r.practice_status || undefined,
          note: r.note || undefined,
        }));
        return NextResponse.json({ injuries });
      } catch {}
    }
    const injuries = await getEspnAllInjuries();
    return NextResponse.json({ injuries });
  } catch (e: any) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
