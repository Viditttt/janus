import { NextResponse } from "next/server";
import { readDb } from "@/lib/db";

export interface PendingItem {
  id: string;
  kind: "ask" | "todo";
  dealId: string;
  companyName: string;
  investorId?: string;
  investorName?: string;
  askedBy?: "founder" | "investor";
  description: string;
  dueDate: string;
  owner: string;
}

export async function GET() {
  const db = await readDb();
  const investorMap = new Map(db.investors.map((i) => [i.id, i.name]));
  const items: PendingItem[] = [];

  for (const deal of db.deals) {
    const companyName = deal.companyName || deal.deckFileName;

    for (const todo of deal.todos ?? []) {
      if (!todo.done) {
        items.push({
          id: todo.id,
          kind: "todo",
          dealId: deal.id,
          companyName,
          description: todo.description,
          dueDate: todo.dueDate,
          owner: todo.owner,
        });
      }
    }

    for (const match of deal.matches) {
      if (match.removed) continue;
      const investorName = investorMap.get(match.investorId) || "Unknown";
      for (const ask of match.asks ?? []) {
        if (!ask.provided) {
          items.push({
            id: ask.id,
            kind: "ask",
            dealId: deal.id,
            companyName,
            investorId: match.investorId,
            investorName,
            askedBy: ask.askedBy,
            description: ask.description,
            dueDate: ask.dueDate,
            owner: ask.owner,
          });
        }
      }
    }
  }

  // Sort: items with due dates first (earliest/overdue first), then items without due dates
  items.sort((a, b) => {
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return 0;
  });

  return NextResponse.json({ items });
}
