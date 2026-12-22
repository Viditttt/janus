import { Deal, DealMatch, Investor, InvestorCategory } from "./types";
import { SECTOR_AGNOSTIC_NAME } from "./db";

export interface EnrichedMatch {
  match: DealMatch;
  investor: Investor;
  sharedSectors: string[];
  isSectorAgnosticMatch: boolean;
  stageMismatch: boolean;
  geographyMismatch: boolean;
}

const CATEGORY_RANK: Record<InvestorCategory, number> = {
  Hot: 0,
  Warm: 1,
  Cold: 2,
};

function hasGeographyOverlap(deckGeo: string, investorGeo: string): boolean {
  const d = deckGeo.toLowerCase().trim();
  const i = investorGeo.toLowerCase().trim();
  if (!d || !i) return true;
  if (i === "global" || d === "global") return true;

  const dTokens = d.split(/[,/&]+/).map((t) => t.trim()).filter(Boolean);
  const iTokens = i.split(/[,/&]+/).map((t) => t.trim()).filter(Boolean);

  return dTokens.some((dt) =>
    iTokens.some((it) => dt.includes(it) || it.includes(dt))
  );
}

function hasStageOverlap(deckStage: string, investorStages: string[]): boolean {
  const d = deckStage.toLowerCase().trim();
  if (!d || investorStages.length === 0) return true;
  return investorStages.some((s) => s.toLowerCase().trim() === d);
}

export function computeDealMatches(
  dealSectors: string[],
  investors: Investor[],
  existingMatches: DealMatch[] = []
): DealMatch[] {
  const dealSet = new Set(dealSectors.map((s) => s.toLowerCase().trim()));
  const existingById = new Map(existingMatches.map((m) => [m.investorId, m]));

  const nextMatches: DealMatch[] = [];

  for (const inv of investors) {
    const prev = existingById.get(inv.id);
    if (prev?.removed) {
      // Keep the removed marker so re-editing deck details doesn't resurrect a dismissed investor
      nextMatches.push(prev);
      continue;
    }

    const invSectorsLower = inv.sectors.map((s) => s.toLowerCase().trim());
    const sharesSector = invSectorsLower.some(
      (s) => s !== SECTOR_AGNOSTIC_NAME.toLowerCase() && dealSet.has(s)
    );
    const isAgnostic = invSectorsLower.includes(
      SECTOR_AGNOSTIC_NAME.toLowerCase()
    );

    if (sharesSector || isAgnostic || prev?.addedManually) {
      nextMatches.push({
        investorId: inv.id,
        status: prev?.status ?? "not_contacted",
        addedManually: Boolean(prev?.addedManually),
        removed: false,
      });
    }
  }

  return nextMatches;
}

export function enrichAndSortMatches(
  deal: Pick<Deal, "sectors" | "stage" | "geography" | "matches">,
  investors: Investor[]
): EnrichedMatch[] {
  const investorById = new Map(investors.map((i) => [i.id, i]));
  const dealSet = new Set(deal.sectors.map((s) => s.toLowerCase().trim()));

  const enriched: EnrichedMatch[] = [];

  for (const match of deal.matches) {
    if (match.removed) continue;
    const investor = investorById.get(match.investorId);
    if (!investor) continue;

    const sharedSectors = investor.sectors.filter(
      (s) =>
        s.toLowerCase().trim() !== SECTOR_AGNOSTIC_NAME.toLowerCase() &&
        dealSet.has(s.toLowerCase().trim())
    );
    const isSectorAgnosticMatch = investor.sectors.some(
      (s) => s.toLowerCase().trim() === SECTOR_AGNOSTIC_NAME.toLowerCase()
    );

    enriched.push({
      match,
      investor,
      sharedSectors,
      isSectorAgnosticMatch,
      stageMismatch: !hasStageOverlap(deal.stage, investor.stages),
      geographyMismatch: !hasGeographyOverlap(
        deal.geography,
        investor.geography
      ),
    });
  }

  // Sort: Hot -> Warm -> Cold; within each group: more shared sectors first, sector-agnostic-only last
  enriched.sort((a, b) => {
    const catDiff =
      CATEGORY_RANK[a.investor.category] - CATEGORY_RANK[b.investor.category];
    if (catDiff !== 0) return catDiff;

    const aShared = a.sharedSectors.length;
    const bShared = b.sharedSectors.length;

    // Both have specific shared sectors: more shared sectors first
    if (aShared !== bShared) {
      return bShared - aShared;
    }

    // Put sector-agnostic-only before manually-added non-matching (if any)
    if (a.isSectorAgnosticMatch !== b.isSectorAgnosticMatch) {
      return a.isSectorAgnosticMatch ? -1 : 1;
    }

    return a.investor.name.localeCompare(b.investor.name);
  });

  return enriched;
}
