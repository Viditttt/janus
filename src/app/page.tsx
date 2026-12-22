"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Deal } from "@/lib/types";
import { getAvatarClass, getInitials } from "@/lib/ui-helpers";

const DEAL_STATUS_STYLES: Record<string, string> = {
  Active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "On hold": "bg-amber-50 text-amber-700 border-amber-200",
  Closed: "bg-stone-100 text-stone-600 border-stone-200",
};

function getDealStats(deal: Deal, today: string) {
  const activeMatches = deal.matches.filter((m) => !m.removed);
  const reachedOutCount = activeMatches.filter(
    (m) => m.status !== "not_contacted"
  ).length;

  let pendingCount = 0;
  let overdueCount = 0;

  for (const todo of deal.todos ?? []) {
    if (!todo.done) {
      pendingCount++;
      if (today && todo.dueDate && todo.dueDate < today) {
        overdueCount++;
      }
    }
  }

  for (const m of activeMatches) {
    for (const ask of m.asks ?? []) {
      if (!ask.provided) {
        pendingCount++;
        if (today && ask.dueDate && ask.dueDate < today) {
          overdueCount++;
        }
      }
    }
  }

  return {
    totalInvestors: activeMatches.length,
    reachedOutCount,
    pendingCount,
    overdueCount,
  };
}

export default function HomePage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loadingDeals, setLoadingDeals] = useState(true);
  const [today, setToday] = useState("");

  const [dealSearch, setDealSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  async function loadDeals() {
    try {
      const res = await fetch("/api/decks/upload");
      const data = await res.json();
      setDeals(data.deals || []);
    } finally {
      setLoadingDeals(false);
    }
  }

  useEffect(() => {
    setToday(new Date().toISOString().slice(0, 10));
    loadDeals();
  }, []);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Please select a PDF pitch deck first.");
      return;
    }
    setUploading(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/decks/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Upload failed.");
        setUploading(false);
        return;
      }
      router.push(`/decks/${data.deal.id}`);
    } catch {
      setError("Network error while uploading.");
      setUploading(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/decks/${id}`, { method: "DELETE" });
    if (res.ok) {
      setDeals((prev) => prev.filter((d) => d.id !== id));
    }
  }

  const filteredDeals = deals.filter((d) => {
    if (statusFilter !== "All" && d.status !== statusFilter) return false;
    if (dealSearch.trim()) {
      const q = dealSearch.toLowerCase();
      const hay = [d.companyName, d.oneLineSummary, d.deckFileName]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">
          Your Deals
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Drop in a pitch deck to spin up a new deal and match investors
          automatically.
        </p>
      </div>

      {/* Upload Box */}
      <form
        onSubmit={handleUpload}
        className="space-y-3 rounded-2xl border border-indigo-200/70 bg-gradient-to-r from-indigo-50/70 via-white/95 to-rose-50/70 p-5 shadow-sm"
      >
        <label className="block text-sm font-semibold text-stone-800">
          New Deal — Upload Pitch Deck (PDF)
        </label>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="text-sm text-stone-700 file:mr-3 file:rounded-full file:border file:border-indigo-200 file:bg-white file:px-4 file:py-1.5 file:text-sm file:font-medium file:text-indigo-700 file:shadow-xs hover:file:bg-indigo-50"
          />
          <button
            type="submit"
            disabled={uploading || !file}
            className="rounded-full bg-indigo-600 px-5 py-2 text-sm font-medium text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-indigo-700 disabled:opacity-50"
          >
            {uploading ? "Reading deck with AI..." : "Upload & Create Deal"}
          </button>
        </div>
        {error && <p className="text-sm text-rose-700">{error}</p>}
      </form>

      {/* Deals Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-semibold text-stone-900">
          All Deals ({filteredDeals.length})
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={dealSearch}
            onChange={(e) => setDealSearch(e.target.value)}
            placeholder="Search company..."
            className="rounded-full border border-stone-200 bg-white px-3.5 py-1.5 text-sm shadow-xs focus:border-indigo-300 focus:outline-none"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-full border border-stone-200 bg-white px-3.5 py-1.5 text-sm shadow-xs"
          >
            <option value="All">All statuses</option>
            <option value="Active">Active</option>
            <option value="On hold">On hold</option>
            <option value="Closed">Closed</option>
          </select>
        </div>
      </div>

      {/* Deal Cards */}
      {loadingDeals ? (
        <p className="text-sm text-stone-500">Loading deals...</p>
      ) : filteredDeals.length === 0 ? (
        <div className="rounded-2xl border border-stone-200/80 bg-white/90 p-8 text-center text-sm text-stone-500 shadow-sm">
          {deals.length === 0
            ? "No deals yet. Upload a PDF pitch deck above to create your first deal!"
            : "No deals match your search or status filter."}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredDeals.map((d) => {
            const stats = getDealStats(d, today);
            const name = d.companyName || d.deckFileName;
            const pct =
              stats.totalInvestors > 0
                ? Math.round(
                    (stats.reachedOutCount / stats.totalInvestors) * 100
                  )
                : 0;

            return (
              <div
                key={d.id}
                className={`rounded-2xl border bg-white/95 p-4 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md ${
                  stats.overdueCount > 0
                    ? "border-rose-200 bg-rose-50/20"
                    : "border-stone-200/80"
                }`}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xs font-bold ${getAvatarClass(
                        name
                      )}`}
                    >
                      {getInitials(name)}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/decks/${d.id}`}
                          className="text-base font-semibold text-stone-900 hover:text-indigo-700 hover:underline"
                        >
                          {name}
                        </Link>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                            DEAL_STATUS_STYLES[d.status] ?? ""
                          }`}
                        >
                          {d.status}
                        </span>
                      </div>
                      {d.oneLineSummary && (
                        <p className="mt-0.5 text-xs text-stone-500">
                          {d.oneLineSummary}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 sm:justify-end">
                    {/* Outreach progress */}
                    <div className="min-w-[130px]">
                      <div className="flex items-center justify-between text-xs text-stone-600">
                        <span>Outreach</span>
                        <span className="font-semibold text-stone-900">
                          {stats.reachedOutCount} / {stats.totalInvestors}
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-sky-400 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {/* Pending & Overdue */}
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="rounded-full bg-stone-100 px-2.5 py-1 font-medium text-stone-700">
                        {stats.pendingCount} pending
                      </span>
                      {stats.overdueCount > 0 && (
                        <span className="rounded-full border border-rose-200 bg-rose-100 px-2.5 py-1 font-semibold text-rose-800">
                          {stats.overdueCount} overdue
                        </span>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-3 text-xs">
                      <Link
                        href={`/decks/${d.id}`}
                        className="rounded-full bg-indigo-50 px-3 py-1 font-medium text-indigo-700 hover:bg-indigo-100"
                      >
                        Open
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDelete(d.id)}
                        className="text-stone-400 hover:text-rose-700"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
