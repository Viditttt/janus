import { NextRequest, NextResponse } from "next/server";
import { readDb } from "@/lib/db";
import { extractInvestorFromText } from "@/lib/ai/extract-investor";

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const url = String(body.url ?? "").trim();
    let text = String(body.text ?? "").trim();

    if (!url && !text) {
      return NextResponse.json(
        { error: "Provide a public website URL or paste investor bio text." },
        { status: 400 }
      );
    }

    if (url) {
      const parsedUrl = new URL(url);
      if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        return NextResponse.json({ error: "Invalid URL." }, { status: 400 });
      }

      const res = await fetch(parsedUrl.toString(), {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; JanusBot/1.0)",
        },
      });
      if (!res.ok) {
        return NextResponse.json(
          {
            error: `Could not fetch that URL (status ${res.status}). That site may block automated requests—copy and paste the page text instead.`,
          },
          { status: 400 }
        );
      }
      const html = await res.text();
      text = stripHtml(html);
      if (!text) {
        return NextResponse.json(
          { error: "No readable text found on that page. Paste the text directly instead." },
          { status: 400 }
        );
      }
    }

    const db = await readDb();
    const sectorNames = db.sectors.map((s) => s.name);
    const extracted = await extractInvestorFromText(text, sectorNames);

    return NextResponse.json({ extracted });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to extract investor info.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
