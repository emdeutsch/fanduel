import { NextResponse } from "next/server";
import { getEspnNews } from "@/lib/espn";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const teamId = searchParams.get("teamId") || undefined;
    const name = searchParams.get("name") || undefined;
    // If a player name is provided, fetch Google News RSS for player-specific results
    if (name) {
      const q = encodeURIComponent(`"${name}" (nfl OR football)`);
      const url = `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed ${url}: ${res.status}`);
      const xml = await res.text();
      const extract = (tag: string, block: string): string | undefined => {
        const m = block.match(
          new RegExp(`<${tag}>([\\s\\S]*?)<\/${tag}>`, "i")
        );
        return m ? m[1].trim() : undefined;
      };
      const cleanCdata = (s?: string): string | undefined =>
        s ? s.replace(/<!\\[CDATA\\[(.*?)\\]\\]>/gs, "$1").trim() : s;
      const items: Array<{
        id: string;
        headline: string;
        description?: string;
        published: string;
        link?: string;
        images?: { url: string }[];
        source?: string;
      }> = [];
      const re = /<item>([\s\S]*?)<\/item>/gi;
      let m: RegExpExecArray | null;
      while ((m = re.exec(xml))) {
        const block = m[1];
        const title = cleanCdata(extract("title", block)) || "";
        const link = cleanCdata(extract("link", block)) || undefined;
        const pubDate =
          cleanCdata(extract("pubDate", block)) || new Date().toISOString();
        const description =
          cleanCdata(extract("description", block)) || undefined;
        items.push({
          id: String(link || title || Math.random()),
          headline: title,
          description,
          published: new Date(pubDate).toISOString(),
          link,
          images: [],
        });
      }
      const needle = name.toLowerCase();
      const filtered = items.filter(
        (it) =>
          (it.headline || "").toLowerCase().includes(needle) ||
          (it.description || "").toLowerCase().includes(needle)
      );
      return NextResponse.json({ news: filtered });
    }
    // Otherwise, fallback to ESPN team/league news for non-player contexts (e.g., home page)
    const news = await getEspnNews(teamId || undefined);
    return NextResponse.json({ news });
  } catch (e: any) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
