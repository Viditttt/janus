import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { newId, readDb, UPLOADS_DIR, writeDb } from "@/lib/db";
import { computeDealMatches, enrichAndSortMatches } from "@/lib/matching";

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

  return NextResponse.json({
    deal,
    enrichedMatches: enrichAndSortMatches(deal, db.investors),
    investors: db.investors,
    sectors: db.sectors,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json();
  const db = readDb();
  const idx = db.deals.findIndex((d) => d.id === id);

  if (idx === -1) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }

  const deal = {
    ...db.deals[idx],
    matches: db.deals[idx].matches.map((m) => ({
      ...m,
      notes: [...(m.notes ?? [])],
      asks: [...(m.asks ?? [])],
    })),
    todos: [...(db.deals[idx].todos ?? [])],
  };

  // Remove a suggested investor
  if (body.removeInvestorId) {
    const existing = deal.matches.find(
      (m) => m.investorId === body.removeInvestorId
    );
    if (existing) {
      existing.removed = true;
    } else {
      deal.matches.push({
        investorId: body.removeInvestorId,
        status: "not_contacted",
        addedManually: false,
        removed: true,
        notes: [],
        asks: [],
      });
    }
  }

  // Manually add an investor
  if (body.addInvestorId) {
    const existing = deal.matches.find(
      (m) => m.investorId === body.addInvestorId
    );
    if (existing) {
      existing.removed = false;
      existing.addedManually = true;
    } else {
      deal.matches.push({
        investorId: body.addInvestorId,
        status: "not_contacted",
        addedManually: true,
        removed: false,
        notes: [],
        asks: [],
      });
    }
  }

  // Update investor box status (Grey/Blue/Green/Red)
  if (body.updateInvestorStatus) {
    const { investorId, status } = body.updateInvestorStatus;
    const target = deal.matches.find((m) => m.investorId === investorId);
    if (target) {
      target.status = status;
    }
  }

  // Add dated feedback note to an investor box
  if (body.addNote) {
    const { investorId, date, content } = body.addNote;
    const target = deal.matches.find((m) => m.investorId === investorId);
    if (target && String(content ?? "").trim()) {
      target.notes = target.notes ?? [];
      target.notes.unshift({
        id: newId("note"),
        date: date || new Date().toISOString().slice(0, 10),
        content: String(content).trim(),
        createdAt: new Date().toISOString(),
      });
    }
  }

  // Delete feedback note
  if (body.deleteNote) {
    const { investorId, noteId } = body.deleteNote;
    const target = deal.matches.find((m) => m.investorId === investorId);
    if (target && target.notes) {
      target.notes = target.notes.filter((n) => n.id !== noteId);
    }
  }

  // Add ask inside an investor box
  if (body.addAsk) {
    const { investorId, askedBy, description, dueDate, owner } = body.addAsk;
    const target = deal.matches.find((m) => m.investorId === investorId);
    if (target && String(description ?? "").trim()) {
      target.asks = target.asks ?? [];
      target.asks.push({
        id: newId("ask"),
        askedBy: askedBy === "founder" ? "founder" : "investor",
        description: String(description).trim(),
        dueDate: String(dueDate ?? "").trim(),
        owner: String(owner ?? "").trim(),
        provided: false,
        createdAt: new Date().toISOString(),
      });
    }
  }

  // Toggle ask Provided (yes/no)
  if (body.toggleAskProvided) {
    const { investorId, askId } = body.toggleAskProvided;
    const target = deal.matches.find((m) => m.investorId === investorId);
    const ask = target?.asks?.find((a) => a.id === askId);
    if (ask) {
      ask.provided = !ask.provided;
    }
  }

  // Delete ask
  if (body.deleteAsk) {
    const { investorId, askId } = body.deleteAsk;
    const target = deal.matches.find((m) => m.investorId === investorId);
    if (target && target.asks) {
      target.asks = target.asks.filter((a) => a.id !== askId);
    }
  }

  // Deal to-do list actions
  if (body.addTodo) {
    const { description, dueDate, owner } = body.addTodo;
    if (String(description ?? "").trim()) {
      deal.todos.push({
        id: newId("todo"),
        description: String(description).trim(),
        dueDate: String(dueDate ?? "").trim(),
        owner: String(owner ?? "").trim(),
        done: false,
        createdAt: new Date().toISOString(),
      });
    }
  }

  if (body.toggleTodo) {
    const todo = deal.todos.find((t) => t.id === body.toggleTodo.todoId);
    if (todo) {
      todo.done = !todo.done;
    }
  }

  if (body.deleteTodo) {
    deal.todos = deal.todos.filter((t) => t.id !== body.deleteTodo.todoId);
  }

  // Edit extracted deal details & status
  const detailFields = [
    "companyName",
    "founderName",
    "oneLineSummary",
    "sectors",
    "stage",
    "amountRaising",
    "geography",
    "competitors",
    "competitorFunding",
    "status",
  ] as const;

  let detailsEdited = false;
  for (const field of detailFields) {
    if (field in body) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (deal as any)[field] = body[field];
      detailsEdited = true;
    }
  }

  if (detailsEdited) {
    // Preserve notes/asks when recomputing matches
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

    if (deal.aiStatus === "failed") {
      deal.aiStatus = "manual";
    }
  }

  deal.updatedAt = new Date().toISOString();
  db.deals[idx] = deal;
  writeDb(db);

  return NextResponse.json({
    deal,
    enrichedMatches: enrichAndSortMatches(deal, db.investors),
  });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = readDb();
  const idx = db.deals.findIndex((d) => d.id === id);

  if (idx === -1) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }

  const [removed] = db.deals.splice(idx, 1);
  writeDb(db);

  const filePath = path.join(UPLOADS_DIR, removed.deckFilePath);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  return NextResponse.json({ ok: true });
}
