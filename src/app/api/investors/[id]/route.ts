import { NextRequest, NextResponse } from "next/server";
import { newId, readDb, writeDb } from "@/lib/db";
import { AppDatabase, InvestorCategory } from "@/lib/types";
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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json();
  const db = await readDb();
  const idx = db.investors.findIndex((i) => i.id === id);

  if (idx === -1) {
    return NextResponse.json({ error: "Investor not found." }, { status: 404 });
  }

  const inv = { ...db.investors[idx] };

  if ("name" in body) inv.name = String(body.name ?? "").trim();
  if ("firm" in body) inv.firm = String(body.firm ?? "").trim();
  if ("email" in body) inv.email = String(body.email ?? "").trim();
  if ("phone" in body) inv.phone = String(body.phone ?? "").trim();
  if ("category" in body) {
    const c = body.category;
    if (c === "Hot" || c === "Warm" || c === "Cold") {
      inv.category = c as InvestorCategory;
    }
  }
  if ("sectors" in body && Array.isArray(body.sectors)) {
    inv.sectors = body.sectors.map((s: string) => String(s).trim()).filter(Boolean);
    const existingLower = new Set(db.sectors.map((s) => s.name.toLowerCase()));
    for (const sec of inv.sectors) {
      if (!existingLower.has(sec.toLowerCase())) {
        db.sectors.push({ id: newId("sec"), name: sec });
        existingLower.add(sec.toLowerCase());
      }
    }
  }
  if ("stages" in body && Array.isArray(body.stages)) {
    inv.stages = body.stages.map((s: string) => String(s).trim()).filter(Boolean);
  }
  if ("avgChequeSize" in body) inv.avgChequeSize = String(body.avgChequeSize ?? "").trim();
  if ("chequeCurrency" in body) inv.chequeCurrency = String(body.chequeCurrency ?? "USD").trim() || "USD";
  if ("geography" in body) inv.geography = String(body.geography ?? "").trim();
  if ("notes" in body) inv.notes = String(body.notes ?? "").trim();
  if ("lastContactedDate" in body) inv.lastContactedDate = String(body.lastContactedDate ?? "").trim();

  db.investors[idx] = inv;
  syncDealsMatches(db);
  await writeDb(db);

  return NextResponse.json({ investor: inv, investors: db.investors, sectors: db.sectors });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await readDb();
  const exists = db.investors.some((i) => i.id === id);

  if (!exists) {
    return NextResponse.json({ error: "Investor not found." }, { status: 404 });
  }

  db.investors = db.investors.filter((i) => i.id !== id);
  syncDealsMatches(db);
  await writeDb(db);

  return NextResponse.json({ investors: db.investors });
}
