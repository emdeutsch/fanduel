import { NextResponse } from "next/server";
import { getEspnTeams } from "@/lib/espn";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const teams = await getEspnTeams();
    return NextResponse.json({ teams });
  } catch (e: any) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
