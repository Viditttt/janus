"use client";

import { useState } from "react";
import {
  CompetitorFunding,
  Deal,
  DealStatus,
  Investor,
  InvestorCategory,
  InvestorDealStatus,
  Sector,
} from "@/lib/types";
import { EnrichedMatch } from "@/lib/matching";
import { getAvatarClass, getInitials } from "@/lib/ui-helpers";

interface Props {
  initialDeal: Deal;
  initialMatches: EnrichedMatch[];
  allInvestors: Investor[];
  allSectors: Sector[];
}

const CATEGORY_STYLES: Record<string, string> = {
  Hot: "bg-rose-50 text-rose-700 border-rose-200",
  Warm: "bg-amber-50 text-amber-700 border-amber-200",
  Cold: "bg-sky-50 text-sky-700 border-sky-200",
};

const STATUS_ORDER: InvestorDealStatus[] = [
  "not_contacted",
  "reached_out",
  "interested",
  "passed",
];

const STATUS_META: Record<
  InvestorDealStatus,
  { label: string; boxClass: string; headerClass: string; badgeClass: string }
> = {
  not_contacted: {
    label: "Not contacted",
    boxClass: "border-stone-200/90 border-l-4 border-l-stone-300 bg-white/95 shadow-sm",
    headerClass: "bg-stone-50/80 hover:bg-stone-100/80 border-stone-100",
    badgeClass: "bg-stone-200/80 text-stone-700",
  },
  reached_out: {
    label: "Reached out",
    boxClass: "border-sky-200/90 border-l-4 border-l-sky-400 bg-white/95 shadow-sm",
    headerClass: "bg-sky-50/80 hover:bg-sky-100/70 border-sky-100",
    badgeClass: "bg-sky-100 text-sky-800 border border-sky-200",
  },
  interested: {
    label: "Interested",
    boxClass: "border-emerald-200/90 border-l-4 border-l-emerald-400 bg-white/95 shadow-sm",
    headerClass: "bg-emerald-50/80 hover:bg-emerald-100/70 border-emerald-100",
    badgeClass: "bg-emerald-100 text-emerald-800 border border-emerald-200",
  },
  passed: {
    label: "Passed",
    boxClass: "border-rose-200/90 border-l-4 border-l-rose-400 bg-white/95 shadow-sm",
    headerClass: "bg-rose-50/80 hover:bg-rose-100/70 border-rose-100",
    badgeClass: "bg-rose-100 text-rose-800 border border-rose-200",
  },
};

function isOverdue(dueDate: string, isDone: boolean): boolean {
  if (!dueDate || isDone) return false;
  const today = new Date().toISOString().slice(0, 10);
  return dueDate < today;
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export default function DeckWorkspace({
  initialDeal,
  initialMatches,
  allSectors,
}: Props) {
  const [deal, setDeal] = useState<Deal>(initialDeal);
  const [matches, setMatches] = useState<EnrichedMatch[]>(initialMatches);

  // Editable company details state
  const [companyName, setCompanyName] = useState(initialDeal.companyName);
  const [founderName, setFounderName] = useState(initialDeal.founderName);
  const [amountRaising, setAmountRaising] = useState(initialDeal.amountRaising);
  const [oneLineSummary, setOneLineSummary] = useState(
    initialDeal.oneLineSummary
  );
  const [geography, setGeography] = useState(initialDeal.geography);
  const [stage, setStage] = useState(initialDeal.stage);
  const [selectedSectors, setSelectedSectors] = useState<string[]>(
    initialDeal.sectors
  );
  const [competitorsText, setCompetitorsText] = useState(
    initialDeal.competitors.join(", ")
  );
  const [competitorFunding, setCompetitorFunding] = useState<
    CompetitorFunding[]
  >(initialDeal.competitorFunding);

  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickName, setQuickName] = useState("");
  const [quickCategory, setQuickCategory] = useState<InvestorCategory>("Warm");
  const [quickAdding, setQuickAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [editingDetails, setEditingDetails] = useState(
    initialDeal.aiStatus === "failed"
  );

  // Outreach box filters & pagination
  const [statusFilter, setStatusFilter] = useState<InvestorDealStatus | "all">(
    "all"
  );
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [matchSearch, setMatchSearch] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(20);

  // Deal To-do sidebar state (filtered by selected day)
  const initialToday = new Date().toISOString().slice(0, 10);
  const [selectedTodoDate, setSelectedTodoDate] = useState(initialToday);
  const [showAddTodo, setShowAddTodo] = useState(false);
  const [todoDesc, setTodoDesc] = useState("");
  const [todoDate, setTodoDate] = useState(initialToday);
  const [todoOwner, setTodoOwner] = useState("");

  // Per-investor inline form state & open toggles
  const [openNoteForm, setOpenNoteForm] = useState<Record<string, boolean>>({});
  const [openAskForm, setOpenAskForm] = useState<Record<string, boolean>>({});
  const [noteInputs, setNoteInputs] = useState<
    Record<string, { date: string; content: string }>
  >({});
  const [askInputs, setAskInputs] = useState<
    Record<
      string,
      {
        askedBy: "investor" | "founder";
        description: string;
        dueDate: string;
        owner: string;
      }
    >
  >({});

  const selectableSectors = allSectors.filter(
    (s) => s.name.toLowerCase() !== "sector agnostic"
  );

  async function patchDeal(payload: Record<string, unknown>) {
    const res = await fetch(`/api/decks/${deal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) {
      setDeal(data.deal);
      setMatches(data.enrichedMatches);
    }
    return { ok: res.ok, data };
  }

  function toggleSector(name: string) {
    setSelectedSectors((prev) =>
      prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name]
    );
  }

  function addFundingRow() {
    setCompetitorFunding((prev) => [
      ...prev,
      { company: "", amountRaised: "", investorsOrSource: "" },
    ]);
  }

  function updateFundingRow(
    index: number,
    field: keyof CompetitorFunding,
    value: string
  ) {
    setCompetitorFunding((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  }

  function removeFundingRow(index: number) {
    setCompetitorFunding((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSaveAndRematch(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveMessage("");

    const competitors = competitorsText
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);

    const cleanedFunding = competitorFunding.filter(
      (cf) =>
        cf.company.trim() ||
        cf.amountRaised.trim() ||
        cf.investorsOrSource.trim()
    );

    try {
      const { ok, data } = await patchDeal({
        companyName,
        founderName,
        amountRaising,
        oneLineSummary,
        geography,
        stage,
        sectors: selectedSectors,
        competitors,
        competitorFunding: cleanedFunding,
      });
      if (ok) {
        setSaveMessage("Saved and re-matched.");
        setEditingDetails(false);
      } else {
        setSaveMessage(data.error || "Failed to save.");
      }
    } catch {
      setSaveMessage("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(newStatus: DealStatus) {
    await patchDeal({ status: newStatus });
  }

  async function handleCycleInvestorStatus(
    investorId: string,
    current: InvestorDealStatus
  ) {
    const nextIdx = (STATUS_ORDER.indexOf(current) + 1) % STATUS_ORDER.length;
    await patchDeal({
      updateInvestorStatus: { investorId, status: STATUS_ORDER[nextIdx] },
    });
  }

  async function handleAddNote(investorId: string, e: React.FormEvent) {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);
    const entry = noteInputs[investorId] ?? { date: today, content: "" };
    if (!entry.content.trim()) return;

    const { ok } = await patchDeal({
      addNote: {
        investorId,
        date: entry.date || today,
        content: entry.content,
      },
    });
    if (ok) {
      setNoteInputs((prev) => ({
        ...prev,
        [investorId]: { date: today, content: "" },
      }));
    }
  }

  async function handleAddAsk(investorId: string, e: React.FormEvent) {
    e.preventDefault();
    const entry = askInputs[investorId] ?? {
      askedBy: "investor",
      description: "",
      dueDate: "",
      owner: "",
    };
    if (!entry.description.trim()) return;

    const { ok } = await patchDeal({
      addAsk: {
        investorId,
        askedBy: entry.askedBy,
        description: entry.description,
        dueDate: entry.dueDate,
        owner: entry.owner,
      },
    });
    if (ok) {
      setAskInputs((prev) => ({
        ...prev,
        [investorId]: {
          askedBy: "investor",
          description: "",
          dueDate: "",
          owner: "",
        },
      }));
    }
  }

  async function handleAddTodo(e: React.FormEvent) {
    e.preventDefault();
    if (!todoDesc.trim()) return;
    const targetDate = todoDate || selectedTodoDate;
    const { ok } = await patchDeal({
      addTodo: {
        description: todoDesc,
        dueDate: targetDate,
        owner: todoOwner,
      },
    });
    if (ok) {
      setTodoDesc("");
      setTodoOwner("");
      setSelectedTodoDate(targetDate);
      setShowAddTodo(false);
    }
  }

  async function handleQuickCreateAndAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!quickName.trim()) return;
    setQuickAdding(true);
    try {
      const createRes = await fetch("/api/investors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: quickName.trim(),
          category: quickCategory,
        }),
      });
      const createData = await createRes.json();
      if (createRes.ok && createData.investor) {
        await patchDeal({ addInvestorId: createData.investor.id });
        setQuickName("");
        setShowQuickAdd(false);
      }
    } finally {
      setQuickAdding(false);
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  // Status counts for filter pills
  const statusCounts = {
    all: matches.length,
    not_contacted: matches.filter((m) => m.match.status === "not_contacted")
      .length,
    reached_out: matches.filter((m) => m.match.status === "reached_out").length,
    interested: matches.filter((m) => m.match.status === "interested").length,
    passed: matches.filter((m) => m.match.status === "passed").length,
  };

  const filteredMatches = matches.filter((m) => {
    if (statusFilter !== "all" && m.match.status !== statusFilter) return false;
    if (categoryFilter !== "all" && m.investor.category !== categoryFilter)
      return false;
    if (matchSearch.trim()) {
      const q = matchSearch.toLowerCase();
      const hay = [
        m.investor.name,
        m.investor.firm,
        ...m.sharedSectors,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const displayedMatches = filteredMatches.slice(0, visibleLimit);

  // Tasks for selectedTodoDate: manual todos for that day + 3rd-day follow-ups for unprovided asks
  const todosForDay = (deal.todos ?? []).filter((t) =>
    t.dueDate ? t.dueDate === selectedTodoDate : selectedTodoDate === today
  );

  const followUpsForDay = matches.flatMap((m) =>
    (m.match.asks ?? [])
      .filter((a) => {
        if (a.provided) return false;
        const addedDay = (a.createdAt || deal.createdAt).slice(0, 10);
        return addDays(addedDay, 3) === selectedTodoDate;
      })
      .map((a) => ({
        askId: a.id,
        investorId: m.investor.id,
        investorName: m.investor.name,
        description: a.description,
      }))
  );

  return (
    <div className="space-y-6">
      {/* Deal Header Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-stone-200/80 bg-gradient-to-r from-indigo-50/90 via-rose-50/70 to-amber-50/80 p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            {deal.companyName || deal.deckFileName}
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {deal.oneLineSummary || `Deck file: ${deal.deckFileName}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-full border border-stone-200/80 bg-white/90 px-3 py-1.5 shadow-xs">
            <label className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Status
            </label>
            <select
              value={deal.status}
              onChange={(e) => handleStatusChange(e.target.value as DealStatus)}
              className="bg-transparent text-sm font-semibold text-stone-900 focus:outline-none"
            >
              <option value="Active">Active</option>
              <option value="On hold">On hold</option>
              <option value="Closed">Closed</option>
            </select>
          </div>

          <a
            href={`/api/decks/${deal.id}/file`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center rounded-full border border-indigo-200 bg-white/90 px-4 py-1.5 text-sm font-medium text-indigo-700 shadow-xs transition-all hover:-translate-y-0.5 hover:bg-indigo-50"
          >
            Open PDF Deck
          </a>
        </div>
      </div>

      {/* AI Failure Notice */}
      {deal.aiStatus === "failed" && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <strong>AI reading failed:</strong> {deal.aiError}
          <div className="mt-1">
            Your PDF is saved. Fill in the details below manually and click{" "}
            <strong>Save Details &amp; Re-run Matching</strong>.
          </div>
        </div>
      )}

      {/* Main 2-column workspace: Left (Details + Investors) | Right (Day Tasks Sidebar) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          {/* Company Details Summary Card OR Edit Form */}
      <div className="rounded-xl border border-stone-200/80 bg-white/95 p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <h2 className="text-base font-semibold text-gray-900">
            Company Details &amp; Competitor Analysis
          </h2>
          <div className="flex items-center gap-3">
            {saveMessage && (
              <span className="text-xs font-medium text-green-700">
                {saveMessage}
              </span>
            )}
            <button
              type="button"
              onClick={() => setEditingDetails((v) => !v)}
              className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-800 hover:bg-gray-50"
            >
              {editingDetails ? "Cancel Editing" : "Edit Details"}
            </button>
          </div>
        </div>

        {!editingDetails ? (
          <div className="mt-3 space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
              <div>
                <div className="text-xs uppercase text-gray-500">Founders</div>
                <div className="mt-0.5 font-medium text-gray-900">
                  {deal.founderName || "—"}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase text-gray-500">Raising</div>
                <div className="mt-0.5 font-medium text-gray-900">
                  {deal.amountRaising || "—"}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase text-gray-500">Stage</div>
                <div className="mt-0.5 font-medium text-gray-900">
                  {deal.stage || "—"}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase text-gray-500">Geography</div>
                <div className="mt-0.5 font-medium text-gray-900">
                  {deal.geography || "—"}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <div className="text-xs uppercase text-gray-500">
                  Competitors
                </div>
                <div className="mt-0.5 font-medium text-gray-900">
                  {deal.competitors.length > 0
                    ? deal.competitors.join(", ")
                    : "—"}
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs uppercase text-gray-500">Sectors</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {deal.sectors.length > 0 ? (
                  deal.sectors.map((s) => (
                    <span
                      key={s}
                      className="rounded border border-gray-200 bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-800"
                    >
                      {s}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-gray-500">
                    No sectors selected
                  </span>
                )}
              </div>
            </div>

            {deal.competitorFunding.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs uppercase text-gray-500">
                  Competitor Funding
                </div>
                <div className="overflow-x-auto rounded border border-gray-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-gray-200 bg-gray-50 uppercase text-gray-600">
                        <th className="px-3 py-1.5">Competitor</th>
                        <th className="px-3 py-1.5">Amount Raised</th>
                        <th className="px-3 py-1.5">Investors / Source</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {deal.competitorFunding.map((cf, i) => (
                        <tr key={i}>
                          <td className="px-3 py-1.5 font-medium text-gray-900">
                            {cf.company || "—"}
                          </td>
                          <td className="px-3 py-1.5">
                            {cf.amountRaised || "—"}
                          </td>
                          <td className="px-3 py-1.5">
                            {cf.investorsOrSource || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSaveAndRematch} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Company Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="mt-1 w-full rounded border border-gray-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Founder Name(s)
                </label>
                <input
                  type="text"
                  value={founderName}
                  onChange={(e) => setFounderName(e.target.value)}
                  className="mt-1 w-full rounded border border-gray-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Amount Being Raised
                </label>
                <input
                  type="text"
                  value={amountRaising}
                  onChange={(e) => setAmountRaising(e.target.value)}
                  className="mt-1 w-full rounded border border-gray-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Stage
                </label>
                <input
                  type="text"
                  value={stage}
                  onChange={(e) => setStage(e.target.value)}
                  className="mt-1 w-full rounded border border-gray-300 px-3 py-1.5 text-sm"
                  placeholder="e.g. Pre-seed, Seed, Series A"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Geography
                </label>
                <input
                  type="text"
                  value={geography}
                  onChange={(e) => setGeography(e.target.value)}
                  className="mt-1 w-full rounded border border-gray-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Competitor Companies (comma-separated)
                </label>
                <input
                  type="text"
                  value={competitorsText}
                  onChange={(e) => setCompetitorsText(e.target.value)}
                  className="mt-1 w-full rounded border border-gray-300 px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                One-line Summary
              </label>
              <input
                type="text"
                value={oneLineSummary}
                onChange={(e) => setOneLineSummary(e.target.value)}
                className="mt-1 w-full rounded border border-gray-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Sectors
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {selectableSectors.map((sector) => {
                  const active = selectedSectors.includes(sector.name);
                  return (
                    <button
                      key={sector.id}
                      type="button"
                      onClick={() => toggleSector(sector.name)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "border-indigo-300 bg-indigo-100 text-indigo-800"
                          : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      {sector.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-gray-700">
                  Competitor Funding Details (from deck &amp; market research)
                </label>
                <button
                  type="button"
                  onClick={addFundingRow}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  + Add row
                </button>
              </div>
              {competitorFunding.length === 0 ? (
                <p className="mt-1 text-xs text-gray-500">
                  No competitor funding details recorded.
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto rounded border border-gray-200">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-600">
                        <th className="px-2 py-1.5">Competitor</th>
                        <th className="px-2 py-1.5">Amount Raised</th>
                        <th className="px-2 py-1.5">Investors / Source</th>
                        <th className="px-2 py-1.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {competitorFunding.map((row, idx) => (
                        <tr key={idx}>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.company}
                              onChange={(e) =>
                                updateFundingRow(idx, "company", e.target.value)
                              }
                              placeholder="Competitor name"
                              className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.amountRaised}
                              onChange={(e) =>
                                updateFundingRow(
                                  idx,
                                  "amountRaised",
                                  e.target.value
                                )
                              }
                              placeholder="e.g. $10M Series A"
                              className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.investorsOrSource}
                              onChange={(e) =>
                                updateFundingRow(
                                  idx,
                                  "investorsOrSource",
                                  e.target.value
                                )
                              }
                              placeholder="e.g. Sequoia, Accel"
                              className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="p-1.5 text-right">
                            <button
                              type="button"
                              onClick={() => removeFundingRow(idx)}
                              className="text-xs text-red-700 hover:underline"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Details & Re-run Matching"}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Matched Investor Boxes */}
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900">
              Investor Outreach Boxes ({matches.length})
            </h2>
            <p className="text-xs text-gray-600">
              Click any box header to cycle status: Grey (Not contacted) → Blue
              (Reached out) → Green (Interested) → Red (Passed).
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowQuickAdd((v) => !v)}
            className="self-start rounded-full bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white shadow-xs transition-all hover:-translate-y-0.5 hover:bg-indigo-700 sm:self-auto"
          >
            {showQuickAdd ? "Close" : "+ Quick Add Investor"}
          </button>
        </div>

        {showQuickAdd && (
          <form
            onSubmit={handleQuickCreateAndAdd}
            className="flex flex-col gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-3.5 sm:flex-row sm:items-center"
          >
            <input
              type="text"
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder="Investor name (e.g. Rohan Mehta)..."
              className="flex-1 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-sm focus:border-indigo-400 focus:outline-none"
              autoFocus
            />
            <select
              value={quickCategory}
              onChange={(e) =>
                setQuickCategory(e.target.value as InvestorCategory)
              }
              className="rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-sm"
            >
              <option value="Hot">Hot</option>
              <option value="Warm">Warm</option>
              <option value="Cold">Cold</option>
            </select>
            <button
              type="submit"
              disabled={quickAdding || !quickName.trim()}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
            >
              {quickAdding ? "Adding..." : "Save & Add to Deal"}
            </button>
          </form>
        )}

        {/* Outreach Filter Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-stone-200/80 bg-white/95 p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", `All (${statusCounts.all})`],
                ["not_contacted", `Not contacted (${statusCounts.not_contacted})`],
                ["reached_out", `Reached out (${statusCounts.reached_out})`],
                ["interested", `Interested (${statusCounts.interested})`],
                ["passed", `Passed (${statusCounts.passed})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setStatusFilter(key);
                  setVisibleLimit(20);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  statusFilter === key
                    ? "border-indigo-200 bg-indigo-100 text-indigo-800"
                    : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded border border-gray-300 bg-white px-2 py-1 text-xs"
            >
              <option value="all">All categories</option>
              <option value="Hot">Hot only</option>
              <option value="Warm">Warm only</option>
              <option value="Cold">Cold only</option>
            </select>
            <input
              type="text"
              value={matchSearch}
              onChange={(e) => setMatchSearch(e.target.value)}
              placeholder="Search matched..."
              className="w-40 rounded border border-gray-300 px-2.5 py-1 text-xs"
            />
          </div>
        </div>

        {displayedMatches.length === 0 ? (
          <div className="rounded border border-gray-200 bg-white p-4 text-sm text-gray-600">
            No investors match the current filter.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {displayedMatches.map((m) => {
                const meta = STATUS_META[m.match.status];
                const notes = m.match.notes ?? [];
                const asks = m.match.asks ?? [];
                const noteInput = noteInputs[m.investor.id] ?? {
                  date: today,
                  content: "",
                };
                const askInput = askInputs[m.investor.id] ?? {
                  askedBy: "investor",
                  description: "",
                  dueDate: "",
                  owner: "",
                };

                return (
                  <div
                    key={m.investor.id}
                    className={`overflow-hidden rounded-2xl border transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md ${meta.boxClass}`}
                  >
                    {/* Clickable Status Header */}
                    <button
                      type="button"
                      onClick={() =>
                        handleCycleInvestorStatus(m.investor.id, m.match.status)
                      }
                      className={`w-full border-b px-4 py-3 text-left transition-colors ${meta.headerClass}`}
                      title="Click to cycle status"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${getAvatarClass(
                              m.investor.name
                            )}`}
                          >
                            {getInitials(m.investor.name)}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-stone-900">
                                {m.investor.name}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                  CATEGORY_STYLES[m.investor.category] ?? ""
                                }`}
                              >
                                {m.investor.category}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-stone-600">
                              {[m.investor.firm, m.investor.phone]
                                .filter(Boolean)
                                .join(" · ") || "No phone/firm"}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                    </button>

                    {/* Box Body */}
                    <div className="space-y-3 p-4 text-sm">
                      {/* Match Info & Flags */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
                        <div>
                          {m.sharedSectors.length > 0 ? (
                            <span>
                              <span className="font-medium text-gray-800">
                                Matches on:
                              </span>{" "}
                              {m.sharedSectors.join(", ")}
                            </span>
                          ) : m.isSectorAgnosticMatch ? (
                            <span className="text-gray-600">Sector agnostic</span>
                          ) : (
                            <span className="text-gray-500">Added manually</span>
                          )}
                          {m.investor.avgChequeSize && (
                            <span>
                              {" · "}
                              {m.investor.chequeCurrency}{" "}
                              {m.investor.avgChequeSize}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            patchDeal({ removeInvestorId: m.investor.id })
                          }
                          className="text-gray-400 hover:text-red-700"
                        >
                          Remove
                        </button>
                      </div>

                      {(m.stageMismatch || m.geographyMismatch) && (
                        <div className="flex flex-wrap gap-1.5">
                          {m.stageMismatch && (
                            <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs text-amber-800">
                              Stage mismatch
                            </span>
                          )}
                          {m.geographyMismatch && (
                            <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs text-amber-800">
                              Geography mismatch
                            </span>
                          )}
                        </div>
                      )}

                      {/* Notes list (only shown if there are notes) */}
                      {notes.length > 0 && (
                        <ul className="space-y-1.5 border-t border-gray-100 pt-2.5">
                          {notes.map((n) => (
                            <li
                              key={n.id}
                              className="flex items-start justify-between gap-2 rounded-md bg-gray-50 px-2.5 py-1.5 text-xs"
                            >
                              <div>
                                <span className="font-medium text-gray-500">
                                  {n.date}
                                </span>{" "}
                                <span className="text-gray-900">
                                  {n.content}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  patchDeal({
                                    deleteNote: {
                                      investorId: m.investor.id,
                                      noteId: n.id,
                                    },
                                  })
                                }
                                className="text-gray-400 hover:text-red-700"
                              >
                                ×
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Asks list (only shown if there are asks) */}
                      {asks.length > 0 && (
                        <ul className="space-y-1.5 border-t border-gray-100 pt-2.5">
                          {asks.map((a) => {
                            const overdue = isOverdue(a.dueDate, a.provided);
                            return (
                              <li
                                key={a.id}
                                className={`rounded-md border p-2 text-xs ${
                                  overdue
                                    ? "border-red-300 bg-red-50"
                                    : "border-gray-200 bg-gray-50"
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <span className="font-semibold capitalize text-gray-700">
                                      {a.askedBy}:
                                    </span>{" "}
                                    <span
                                      className={
                                        a.provided
                                          ? "text-gray-400 line-through"
                                          : "text-gray-900"
                                      }
                                    >
                                      {a.description}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      patchDeal({
                                        deleteAsk: {
                                          investorId: m.investor.id,
                                          askId: a.id,
                                        },
                                      })
                                    }
                                    className="text-gray-400 hover:text-red-700"
                                  >
                                    ×
                                  </button>
                                </div>
                                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap gap-2 text-gray-500">
                                    {a.owner && <span>Owner: {a.owner}</span>}
                                    {a.dueDate && (
                                      <span
                                        className={
                                          overdue
                                            ? "font-semibold text-red-700"
                                            : ""
                                        }
                                      >
                                        Due {a.dueDate}
                                        {overdue ? " (Overdue)" : ""}
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      patchDeal({
                                        toggleAskProvided: {
                                          investorId: m.investor.id,
                                          askId: a.id,
                                        },
                                      })
                                    }
                                    className={`rounded-full px-2 py-0.5 font-medium ${
                                      a.provided
                                        ? "bg-green-100 text-green-800"
                                        : "bg-amber-100 text-amber-800"
                                    }`}
                                  >
                                    Provided: {a.provided ? "Yes" : "No"}
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {/* Compact action row to open Note / Ask form */}
                      <div className="flex items-center gap-3 border-t border-gray-100 pt-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenNoteForm((prev) => ({
                              ...prev,
                              [m.investor.id]: !prev[m.investor.id],
                            }))
                          }
                          className="font-medium text-gray-700 hover:text-gray-900 hover:underline"
                        >
                          {openNoteForm[m.investor.id] ? "Cancel note" : "+ Add note"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenAskForm((prev) => ({
                              ...prev,
                              [m.investor.id]: !prev[m.investor.id],
                            }))
                          }
                          className="font-medium text-gray-700 hover:text-gray-900 hover:underline"
                        >
                          {openAskForm[m.investor.id] ? "Cancel ask" : "+ Add ask"}
                        </button>
                      </div>

                      {openNoteForm[m.investor.id] && (
                        <form
                          onSubmit={async (e) => {
                            await handleAddNote(m.investor.id, e);
                            setOpenNoteForm((prev) => ({
                              ...prev,
                              [m.investor.id]: false,
                            }));
                          }}
                          className="flex flex-col gap-1.5 sm:flex-row"
                        >
                          <input
                            type="date"
                            value={noteInput.date}
                            onChange={(e) =>
                              setNoteInputs((prev) => ({
                                ...prev,
                                [m.investor.id]: {
                                  ...noteInput,
                                  date: e.target.value,
                                },
                              }))
                            }
                            className="rounded border border-gray-300 px-2 py-1 text-xs"
                          />
                          <input
                            type="text"
                            value={noteInput.content}
                            onChange={(e) =>
                              setNoteInputs((prev) => ({
                                ...prev,
                                [m.investor.id]: {
                                  ...noteInput,
                                  content: e.target.value,
                                },
                              }))
                            }
                            placeholder="What did they say?"
                            className="flex-1 rounded border border-gray-300 px-2 py-1 text-xs"
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="rounded bg-gray-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-gray-800"
                          >
                            Save
                          </button>
                        </form>
                      )}

                      {openAskForm[m.investor.id] && (
                        <form
                          onSubmit={async (e) => {
                            await handleAddAsk(m.investor.id, e);
                            setOpenAskForm((prev) => ({
                              ...prev,
                              [m.investor.id]: false,
                            }));
                          }}
                          className="grid grid-cols-1 gap-1.5 sm:grid-cols-2"
                        >
                          <select
                            value={askInput.askedBy}
                            onChange={(e) =>
                              setAskInputs((prev) => ({
                                ...prev,
                                [m.investor.id]: {
                                  ...askInput,
                                  askedBy: e.target.value as
                                    | "investor"
                                    | "founder",
                                },
                              }))
                            }
                            className="rounded border border-gray-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="investor">Investor asking</option>
                            <option value="founder">Founder asking</option>
                          </select>
                          <input
                            type="text"
                            value={askInput.owner}
                            onChange={(e) =>
                              setAskInputs((prev) => ({
                                ...prev,
                                [m.investor.id]: {
                                  ...askInput,
                                  owner: e.target.value,
                                },
                              }))
                            }
                            placeholder="Team owner"
                            className="rounded border border-gray-300 px-2 py-1 text-xs"
                          />
                          <input
                            type="text"
                            value={askInput.description}
                            onChange={(e) =>
                              setAskInputs((prev) => ({
                                ...prev,
                                [m.investor.id]: {
                                  ...askInput,
                                  description: e.target.value,
                                },
                              }))
                            }
                            placeholder="What do they want?"
                            className="rounded border border-gray-300 px-2 py-1 text-xs sm:col-span-2"
                            autoFocus
                          />
                          <input
                            type="date"
                            value={askInput.dueDate}
                            onChange={(e) =>
                              setAskInputs((prev) => ({
                                ...prev,
                                [m.investor.id]: {
                                  ...askInput,
                                  dueDate: e.target.value,
                                },
                              }))
                            }
                            className="rounded border border-gray-300 px-2 py-1 text-xs"
                            title="Optional due date"
                          />
                          <button
                            type="submit"
                            className="rounded bg-gray-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-gray-800"
                          >
                            Save Ask
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredMatches.length > visibleLimit && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((v) => v + 20)}
                  className="rounded-full border border-stone-200 bg-white px-4 py-1.5 text-sm font-medium text-stone-800 shadow-xs hover:bg-stone-50"
                >
                  Show 20 more ({filteredMatches.length - visibleLimit} remaining)
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleLimit(filteredMatches.length)}
                  className="text-xs font-medium text-indigo-700 hover:underline"
                >
                  Show all
                </button>
              </div>
            )}
          </>
        )}
          </div>
        </div>

        {/* Right Sticky Sidebar: Day-by-Day To-Do List + 3rd-Day Auto Follow-Ups */}
        <aside className="space-y-3 rounded-2xl border border-stone-200/80 bg-white/95 p-4 shadow-sm lg:sticky lg:top-20">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-stone-900">
                {selectedTodoDate === today ? "Today's Tasks" : "Tasks"}
              </h2>
              <p className="text-[11px] text-stone-500">{selectedTodoDate}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTodoDate(selectedTodoDate);
                setShowAddTodo((v) => !v);
              }}
              className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              {showAddTodo ? "Cancel" : "+ Add task"}
            </button>
          </div>

          {/* Date switcher */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTodoDate(addDays(selectedTodoDate, -1))}
              className="rounded-lg border border-stone-200 px-2 py-1 text-xs text-stone-600 hover:bg-stone-50"
              title="Previous day"
            >
              ←
            </button>
            <input
              type="date"
              value={selectedTodoDate}
              onChange={(e) => {
                if (e.target.value) setSelectedTodoDate(e.target.value);
              }}
              className="flex-1 rounded-lg border border-stone-200 px-2 py-1 text-xs text-stone-700"
            />
            <button
              type="button"
              onClick={() => setSelectedTodoDate(addDays(selectedTodoDate, 1))}
              className="rounded-lg border border-stone-200 px-2 py-1 text-xs text-stone-600 hover:bg-stone-50"
              title="Next day"
            >
              →
            </button>
            {selectedTodoDate !== today && (
              <button
                type="button"
                onClick={() => setSelectedTodoDate(today)}
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
              >
                Today
              </button>
            )}
          </div>

          {showAddTodo && (
            <form
              onSubmit={handleAddTodo}
              className="space-y-2 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3"
            >
              <input
                type="text"
                value={todoDesc}
                onChange={(e) => setTodoDesc(e.target.value)}
                placeholder="What needs doing?"
                className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:outline-none"
                autoFocus
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  value={todoDate}
                  onChange={(e) => setTodoDate(e.target.value)}
                  className="rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs"
                  title="Task date"
                />
                <input
                  type="text"
                  value={todoOwner}
                  onChange={(e) => setTodoOwner(e.target.value)}
                  placeholder="Owner"
                  className="rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={!todoDesc.trim()}
                className="w-full rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                Save Task
              </button>
            </form>
          )}

          {/* Tasks & Auto 3rd-day Follow-Ups for selected day */}
          {todosForDay.length === 0 && followUpsForDay.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stone-200 bg-stone-50/60 p-4 text-center text-xs text-stone-500">
              No tasks scheduled for this day.
            </p>
          ) : (
            <ul className="space-y-2">
              {followUpsForDay.map((fu) => (
                <li
                  key={`fu-${fu.investorId}-${fu.askId}`}
                  className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-medium text-stone-900">
                      Follow up with {fu.investorName} for {fu.description}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        patchDeal({
                          toggleAskProvided: {
                            investorId: fu.investorId,
                            askId: fu.askId,
                          },
                        })
                      }
                      className="shrink-0 rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
                    >
                      Done
                    </button>
                  </div>
                  <div className="mt-1 text-[10px] font-medium uppercase tracking-wide text-amber-700">
                    3rd-day follow-up
                  </div>
                </li>
              ))}

              {todosForDay.map((todo) => {
                const overdue = isOverdue(todo.dueDate, todo.done);
                return (
                  <li
                    key={todo.id}
                    className={`flex items-start justify-between gap-2 rounded-xl border p-2.5 text-xs ${
                      overdue
                        ? "border-rose-200 bg-rose-50/70"
                        : "border-stone-200/80 bg-stone-50/60"
                    }`}
                  >
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        checked={todo.done}
                        onChange={() =>
                          patchDeal({ toggleTodo: { todoId: todo.id } })
                        }
                        className="mt-0.5 h-3.5 w-3.5"
                      />
                      <div>
                        <div
                          className={
                            todo.done
                              ? "text-stone-400 line-through"
                              : "font-medium text-stone-900"
                          }
                        >
                          {todo.description}
                        </div>
                        {todo.owner && (
                          <div className="mt-0.5 text-[11px] text-stone-500">
                            {todo.owner}
                          </div>
                        )}
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        patchDeal({ deleteTodo: { todoId: todo.id } })
                      }
                      className="text-stone-400 hover:text-rose-700"
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
