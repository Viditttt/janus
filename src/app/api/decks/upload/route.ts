import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { newId, readDb, UPLOADS_DIR, writeDb } from "@/lib/db";
import { analyzePitchDeck } from "@/lib/ai/analyze-deck";
import { computeDealMatches, enrichAndSortMatches } from "@/lib/matching";
import { Deal } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select a PDF file to upload." },
        { status: 400 }
      );
    }

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      return NextResponse.json(
        { error: "Only PDF files are supported." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const db = readDb();
    const dealId = newId("deal");
    const safeFileName = `${dealId}.pdf`;
    const fullPath = path.join(UPLOADS_DIR, safeFileName);
    fs.writeFileSync(fullPath, buffer);

    const sectorNames = db.sectors.map((s) => s.name);
    const aiResult = await analyzePitchDeck(buffer, sectorNames);

    // Add any new industry sectors discovered by AI into the shared Sectors list
    const existingLower = new Set(db.sectors.map((s) => s.name.toLowerCase()));
    for (const sec of aiResult.data.sectors) {
      if (!existingLower.has(sec.toLowerCase())) {
        db.sectors.push({ id: newId("sec"), name: sec });
        existingLower.add(sec.toLowerCase());
      }
    }

    const now = new Date().toISOString();
    const fallbackName = file.name.replace(/\.pdf$/i, "");

    const matches = computeDealMatches(aiResult.data.sectors, db.investors);

    const deal: Deal = {
      id: dealId,
      companyName: aiResult.data.companyName || fallbackName,
      founderName: aiResult.data.founderName,
      oneLineSummary: aiResult.data.oneLineSummary,
      sectors: aiResult.data.sectors,
      stage: aiResult.data.stage,
      amountRaising: aiResult.data.amountRaising,
      geography: aiResult.data.geography,
      competitors: aiResult.data.competitors,
      competitorFunding: aiResult.data.competitorFunding,
      status: "Active",
      deckFileName: file.name,
      deckFilePath: safeFileName,
      aiStatus: aiResult.ok ? "success" : "failed",
      aiError: aiResult.error,
      matches,
      createdAt: now,
      updatedAt: now,
    };

    db.deals.unshift(deal);
    writeDb(db);

    const enrichedMatches = enrichAndSortMatches(deal, db.investors);

    return NextResponse.json({
      deal,
      enrichedMatches,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to upload deck.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  const db = readDb();
  return NextResponse.json({
    deals: db.deals,
  });
}
