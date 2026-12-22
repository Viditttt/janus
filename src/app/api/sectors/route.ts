import { NextRequest, NextResponse } from "next/server";
import { newId, readDb, writeDb } from "@/lib/db";

export async function GET() {
  const db = await readDb();
  return NextResponse.json({ sectors: db.sectors });
}

export async function POST(req: NextRequest) {
  const { name } = await req.json();
  const trimmed = String(name ?? "").trim();

  if (!trimmed) {
    return NextResponse.json(
      { error: "Sector name cannot be empty." },
      { status: 400 }
    );
  }

  const db = await readDb();
  if (
    db.sectors.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())
  ) {
    return NextResponse.json(
      { error: "That sector already exists." },
      { status: 400 }
    );
  }

  const sector = { id: newId("sec"), name: trimmed };
  db.sectors.push(sector);
  await writeDb(db);

  return NextResponse.json({ sectors: db.sectors, sector });
}

export async function DELETE(req: NextRequest) {
  const { id } = await req.json();
  const db = await readDb();
  const target = db.sectors.find((s) => s.id === id);

  if (!target) {
    return NextResponse.json({ error: "Sector not found." }, { status: 404 });
  }
  if (target.isSystem) {
    return NextResponse.json(
      { error: `"${target.name}" cannot be deleted.` },
      { status: 400 }
    );
  }

  db.sectors = db.sectors.filter((s) => s.id !== id);
  await writeDb(db);

  return NextResponse.json({ sectors: db.sectors });
}
