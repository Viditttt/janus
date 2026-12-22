"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { PendingItem } from "@/app/api/pending/route";

export default function PendingPage() {
  const [items, setItems] = useState<PendingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState("");

  const [companyFilter, setCompanyFilter] = useState("");
  const [investorFilter, setInvestorFilter] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");

  async function loadPending() {
    setLoading(true);
    try {
      const res = await fetch("/api/pending");
      const data = await res.json();
      setItems(data.items || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setToday(new Date().toISOString().slice(0, 10));
    loadPending();
  }, []);

  async function handleComplete(item: PendingItem) {
    const payload =
      item.kind === "todo"
        ? { toggleTodo: { todoId: item.id } }
        : {
            toggleAskProvided: {
              investorId: item.investorId,
              askId: item.id,
            },
          };

    const res = await fetch(`/api/decks/${item.dealId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      setItems((prev) => prev.filter((x) => x.id !== item.id));
    }
  }

  const companies = Array.from(new Set(items.map((i) => i.companyName))).sort();
  const investors = Array.from(
    new Set(items.map((i) => i.investorName).filter((x): x is string => Boolean(x)))
  ).sort();
  const owners = Array.from(
    new Set(items.map((i) => i.owner).filter(Boolean))
  ).sort();

  const filtered = items.filter((item) => {
    if (companyFilter && item.companyName !== companyFilter) return false;
    if (investorFilter && item.investorName !== investorFilter) return false;
    if (ownerFilter && item.owner !== ownerFilter) return false;
    return true;
  });

  const overdueTotal = filtered.filter(
    (item) => today && item.dueDate && item.dueDate < today
  ).length;
  const hasFilters = Boolean(companyFilter || investorFilter || ownerFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">
            Pending Items ({filtered.length})
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Every open ask and to-do across all deals. Overdue items are
            highlighted in red.
          </p>
        </div>
        {overdueTotal > 0 && (
          <span className="self-start rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
            {overdueTotal} overdue
          </span>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-stone-200/80 bg-white/95 p-4 shadow-sm sm:grid-cols-4">
        <div>
          <label className="block text-xs font-medium uppercase text-gray-600">
            Filter by Company
          </label>
          <select
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            className="mt-1 w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
          >
            <option value="">All companies</option>
            {companies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium uppercase text-gray-600">
            Filter by Investor
          </label>
          <select
            value={investorFilter}
            onChange={(e) => setInvestorFilter(e.target.value)}
            className="mt-1 w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
          >
            <option value="">All investors</option>
            {investors.map((inv) => (
              <option key={inv} value={inv}>
                {inv}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium uppercase text-gray-600">
            Filter by Team Member
          </label>
          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="mt-1 w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
          >
            <option value="">All team members</option>
            {owners.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end">
          <button
            type="button"
            disabled={!hasFilters}
            onClick={() => {
              setCompanyFilter("");
              setInvestorFilter("");
              setOwnerFilter("");
            }}
            className="w-full rounded border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Pending List */}
      <div className="rounded-xl border border-stone-200/80 bg-white/95 p-5 shadow-sm">
        {loading ? (
          <p className="text-sm text-gray-500">Loading...</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-gray-500">
            No pending items match your filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-600">
                  <th className="px-3 py-2">Company</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Investor</th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Owner</th>
                  <th className="px-3 py-2">Due Date</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filtered.map((item) => {
                  const overdue = Boolean(
                    today && item.dueDate && item.dueDate < today
                  );
                  return (
                    <tr
                      key={`${item.kind}-${item.id}`}
                      className={overdue ? "bg-red-50" : ""}
                    >
                      <td className="px-3 py-2.5">
                        <Link
                          href={`/decks/${item.dealId}`}
                          className="font-medium text-blue-700 hover:underline"
                        >
                          {item.companyName}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        {item.kind === "todo" ? (
                          <span className="rounded bg-gray-100 px-2 py-0.5 font-medium text-gray-800">
                            To-do
                          </span>
                        ) : (
                          <span className="rounded bg-blue-50 px-2 py-0.5 font-medium text-blue-800 capitalize">
                            {item.askedBy} ask
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {item.investorName || "—"}
                      </td>
                      <td className="px-3 py-2.5">{item.description}</td>
                      <td className="px-3 py-2.5">{item.owner || "—"}</td>
                      <td className="px-3 py-2.5">
                        {item.dueDate ? (
                          <span
                            className={
                              overdue ? "font-semibold text-red-700" : ""
                            }
                          >
                            {item.dueDate}
                            {overdue ? " (OVERDUE)" : ""}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleComplete(item)}
                          className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-800 hover:bg-gray-50"
                        >
                          {item.kind === "todo"
                            ? "Mark Done"
                            : "Mark Provided"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
