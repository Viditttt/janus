import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { readDb, UPLOADS_DIR } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = readDb();
  const deal = db.deals.find((d) => d.id === id);

  if (!deal) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }

  const fullPath = path.join(UPLOADS_DIR, path.basename(deal.deckFilePath));
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "PDF file not found." }, { status: 404 });
  }

  const buffer = fs.readFileSync(fullPath);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${deal.deckFileName.replace(/"/g, "")}"`,
    },
  });
}
