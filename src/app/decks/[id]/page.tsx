import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { readDb } from "@/lib/db";
import { enrichAndSortMatches } from "@/lib/matching";
import DeckWorkspace from "@/components/DeckWorkspace";

async function DeckContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const db = await readDb();
  const deal = db.deals.find((d) => d.id === id);

  if (!deal) {
    notFound();
  }

  const enrichedMatches = enrichAndSortMatches(deal, db.investors);

  return (
    <DeckWorkspace
      initialDeal={deal}
      initialMatches={enrichedMatches}
      allInvestors={db.investors}
      allSectors={db.sectors}
    />
  );
}

export default function DeckPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="space-y-4">
      <div>
        <Link href="/" className="text-sm text-gray-600 hover:underline">
          ← Back to Upload &amp; Decks
        </Link>
      </div>
      <Suspense
        fallback={<p className="text-sm text-gray-500">Loading deck...</p>}
      >
        <DeckContent params={params} />
      </Suspense>
    </div>
  );
}
