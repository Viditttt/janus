"use client";

import { useEffect, useState } from "react";
import { Investor, Sector } from "@/lib/types";

export default function SectorsAndInvestorsPage() {
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [investors, setInvestors] = useState<Investor[]>([]);
  const [newSector, setNewSector] = useState("");
  const [error, setError] = useState("");

  async function loadAll() {
    const [secRes, invRes] = await Promise.all([
      fetch("/api/sectors"),
      fetch("/api/investors"),
    ]);
    const secData = await secRes.json();
    const invData = await invRes.json();
    setSectors(secData.sectors || []);
    setInvestors(invData.investors || []);
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleAddSector(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/sectors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newSector }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not add sector.");
      return;
    }
    setSectors(data.sectors);
    setNewSector("");
  }

  async function handleDeleteSector(id: string) {
    setError("");
    const res = await fetch("/api/sectors", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not delete sector.");
      return;
    }
    setSectors(data.sectors);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">
          Sectors &amp; Starter Investors
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Sectors come from one fixed list used by both investors and pitch
          decks.
        </p>
      </div>

      {/* Fixed Sectors List */}
      <div className="space-y-3 rounded-xl border border-stone-200/80 bg-white/95 p-5 shadow-sm">
        <h2 className="text-base font-semibold text-stone-900">
          Fixed Sectors List
        </h2>

        <form onSubmit={handleAddSector} className="flex gap-2">
          <input
            type="text"
            value={newSector}
            onChange={(e) => setNewSector(e.target.value)}
            placeholder="Add a new sector..."
            className="w-full max-w-xs rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700"
          >
            Add Sector
          </button>
        </form>
        {error && <p className="text-sm text-red-700">{error}</p>}

        <div className="flex flex-wrap gap-2 pt-1">
          {sectors.map((s) => (
            <div
              key={s.id}
              className="flex items-center gap-2 rounded border border-gray-300 bg-gray-50 px-2.5 py-1 text-sm"
            >
              <span>{s.name}</span>
              {s.isSystem ? (
                <span className="text-xs text-gray-500">(default)</span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleDeleteSector(s.id)}
                  className="text-xs text-red-700 hover:underline"
                  title="Remove sector"
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Starter Investors Table */}
      <div className="space-y-3 rounded border border-gray-200 bg-white p-4">
        <h2 className="text-base font-semibold text-gray-900">
          Current Investors ({investors.length})
        </h2>
        <p className="text-xs text-gray-500">
          Full investor management (add/edit/delete/CSV import) will be built in
          Part 1 later.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-600">
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Sectors</th>
                <th className="px-3 py-2">Phone</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {investors.map((inv) => (
                <tr key={inv.id}>
                  <td className="px-3 py-2 font-medium">{inv.name}</td>
                  <td className="px-3 py-2">{inv.category}</td>
                  <td className="px-3 py-2">{inv.sectors.join(", ")}</td>
                  <td className="px-3 py-2">{inv.phone || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
