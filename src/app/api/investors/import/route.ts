import { NextRequest, NextResponse } from "next/server";
import { newId, readDb, writeDb } from "@/lib/db";
import { Investor, InvestorCategory } from "@/lib/types";
import { computeDealMatches } from "@/lib/matching";

const TEMPLATE_CSV = [
  "name,firm,email,phone,category,sectors,stages,avgChequeSize,chequeCurrency,geography,notes,lastContactedDate",
  '"Jane Doe","Acme Ventures","jane@acme.vc","9876543210","Hot","AI / ML; SaaS","Pre-seed; Seed","250000","USD","India; USA","Met at demo day","2026-12-01"',
].join("\n");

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
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export async function GET() {
  return new NextResponse(TEMPLATE_CSV, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="investors-template.csv"',
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Please select a CSV file." }, { status: 400 });
    }

    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      return NextResponse.json(
        { error: "CSV must have a header row and at least one investor row." },
        { status: 400 }
      );
    }

    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const idx = (col: string) => headers.indexOf(col.toLowerCase());

    if (idx("name") === -1) {
      return NextResponse.json(
        { error: 'CSV must include a "name" column.' },
        { status: 400 }
      );
    }

    const db = await readDb();
    const existingLower = new Set(db.sectors.map((s) => s.name.toLowerCase()));
    let importedCount = 0;

    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const get = (col: string) => {
        const c = idx(col);
        return c >= 0 ? (cols[c] ?? "").trim() : "";
      };

      const name = get("name");
      if (!name) continue;

      const rawCat = get("category");
      const category: InvestorCategory =
        rawCat === "Hot" || rawCat === "Warm" || rawCat === "Cold"
          ? rawCat
          : "Warm";

      const sectors = get("sectors")
        .split(/[;|]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      for (const sec of sectors) {
        if (!existingLower.has(sec.toLowerCase())) {
          db.sectors.push({ id: newId("sec"), name: sec });
          existingLower.add(sec.toLowerCase());
        }
      }

      const stages = get("stages")
        .split(/[;|]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const inv: Investor = {
        id: newId("inv"),
        name,
        firm: get("firm"),
        email: get("email"),
        phone: get("phone"),
        category,
        sectors,
        stages,
        avgChequeSize: get("avgChequeSize"),
        chequeCurrency: get("chequeCurrency") || "USD",
        geography: get("geography"),
        notes: get("notes"),
        lastContactedDate: get("lastContactedDate"),
        isSample: false,
      };

      db.investors.unshift(inv);
      importedCount++;
    }

    for (const deal of db.deals) {
      const recomputed = computeDealMatches(deal.sectors, db.investors, deal.matches);
      const prevById = new Map(deal.matches.map((m) => [m.investorId, m]));
      deal.matches = recomputed.map((m) => {
        const prev = prevById.get(m.investorId);
        return { ...m, notes: prev?.notes ?? [], asks: prev?.asks ?? [] };
      });
    }

    await writeDb(db);

    return NextResponse.json({
      importedCount,
      investors: db.investors,
      sectors: db.sectors,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "CSV import failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
