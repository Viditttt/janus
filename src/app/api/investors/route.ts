import { NextRequest, NextResponse } from "next/server";
import { newId, readDb, writeDb } from "@/lib/db";
import { AppDatabase, Investor, InvestorCategory } from "@/lib/types";
import { computeDealMatches } from "@/lib/matching";

function syncDealsMatches(db: AppDatabase) {
  for (const deal of db.deals) {
    const recomputed = computeDealMatches(
      deal.sectors,
      db.investors,
      deal.matches
    );
    const prevById = new Map(deal.matches.map((m) => [m.investorId, m]));
    deal.matches = recomputed.map((m) => {
      const prev = prevById.get(m.investorId);
      return {
        ...m,
        notes: prev?.notes ?? [],
        asks: prev?.asks ?? [],
      };
    });
  }
}

export async function GET() {
  const db = await readDb();
  return NextResponse.json({
    investors: db.investors,
    sectors: db.sectors,
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const name = String(body.name ?? "").trim();

  if (!name) {
    return NextResponse.json(
      { error: "Investor name is required." },
      { status: 400 }
    );
  }

  const db = await readDb();

  const category: InvestorCategory =
    body.category === "Hot" ||
    body.category === "Warm" ||
    body.category === "Cold"
      ? body.category
      : "Warm";

  const sectors: string[] = Array.isArray(body.sectors)
    ? body.sectors.map((s: string) => String(s).trim()).filter(Boolean)
    : [];

  // Ensure any new sectors are added to shared Sectors list
  const existingLower = new Set(db.sectors.map((s) => s.name.toLowerCase()));
  for (const sec of sectors) {
    if (!existingLower.has(sec.toLowerCase())) {
      db.sectors.push({ id: newId("sec"), name: sec });
      existingLower.add(sec.toLowerCase());
    }
  }

  const stages: string[] = Array.isArray(body.stages)
    ? body.stages.map((s: string) => String(s).trim()).filter(Boolean)
    : [];

  const investor: Investor = {
    id: newId("inv"),
    name,
    firm: String(body.firm ?? "").trim(),
    email: String(body.email ?? "").trim(),
    phone: String(body.phone ?? "").trim(),
    category,
    sectors,
    stages,
    avgChequeSize: String(body.avgChequeSize ?? "").trim(),
    chequeCurrency: String(body.chequeCurrency ?? "USD").trim() || "USD",
    geography: String(body.geography ?? "").trim(),
    notes: String(body.notes ?? "").trim(),
    lastContactedDate: String(body.lastContactedDate ?? "").trim(),
    isSample: false,
  };

  db.investors.unshift(investor);
  syncDealsMatches(db);
  await writeDb(db);

  return NextResponse.json({ investor, investors: db.investors, sectors: db.sectors });
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  if (searchParams.get("sampleOnly") === "true") {
    const db = await readDb();
    db.investors = db.investors.filter((i) => !i.isSample);
    syncDealsMatches(db);
    await writeDb(db);
    return NextResponse.json({ investors: db.investors });
  }
  return NextResponse.json({ error: "Invalid delete action." }, { status: 400 });
}
