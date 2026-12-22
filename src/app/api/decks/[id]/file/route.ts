import { NextRequest, NextResponse } from "next/server";
import { readDb, readDeckFile } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await readDb();
  const deal = db.deals.find((d) => d.id === id);

  if (!deal) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }

  const buffer = await readDeckFile(deal.deckFilePath);
  if (!buffer) {
    return NextResponse.json({ error: "PDF file not found." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${deal.deckFileName.replace(/"/g, "")}"`,
    },
  });
}
