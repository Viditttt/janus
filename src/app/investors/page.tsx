"use client";

import { useEffect, useState } from "react";
import { Investor, InvestorCategory, Sector } from "@/lib/types";
import { getAvatarClass, getInitials } from "@/lib/ui-helpers";

const STAGE_OPTIONS = ["Pre-seed", "Seed", "Series A", "Series B+"];
const CURRENCY_OPTIONS = ["USD", "INR", "EUR", "GBP"];

const CATEGORY_STYLES: Record<string, string> = {
  Hot: "bg-rose-50 text-rose-700 border-rose-200",
  Warm: "bg-amber-50 text-amber-700 border-amber-200",
  Cold: "bg-sky-50 text-sky-700 border-sky-200",
};

interface FormState {
  name: string;
  firm: string;
  email: string;
  phone: string;
  category: InvestorCategory;
  sectors: string[];
  stages: string[];
  avgChequeSize: string;
  chequeCurrency: string;
  geography: string;
  notes: string;
  lastContactedDate: string;
}

const EMPTY_FORM: FormState = {
  name: "",
  firm: "",
  email: "",
  phone: "",
  category: "Warm",
  sectors: [],
  stages: [],
  avgChequeSize: "",
  chequeCurrency: "USD",
  geography: "",
  notes: "",
  lastContactedDate: "",
};

export default function InvestorsPage() {
  const [investors, setInvestors] = useState<Investor[]>([]);
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");

  // Add / Edit form
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Quick add by name
  const [quickName, setQuickName] = useState("");
  const [quickCategory, setQuickCategory] = useState<InvestorCategory>("Warm");
  const [quickAdding, setQuickAdding] = useState(false);

  // CSV Import
  const [csvMessage, setCsvMessage] = useState("");

  // Public URL / Text Extractor
  const [showExtractor, setShowExtractor] = useState(false);
  const [extractUrl, setExtractUrl] = useState("");
  const [extractText, setExtractText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState("");

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch("/api/investors");
      const data = await res.json();
      setInvestors(data.investors || []);
      setSectors(data.sectors || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function openAddForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setShowForm(true);
  }

  function openEditForm(inv: Investor) {
    setEditingId(inv.id);
    setForm({
      name: inv.name,
      firm: inv.firm,
      email: inv.email,
      phone: inv.phone,
      category: inv.category,
      sectors: inv.sectors,
      stages: inv.stages,
      avgChequeSize: inv.avgChequeSize,
      chequeCurrency: inv.chequeCurrency || "USD",
      geography: inv.geography,
      notes: inv.notes,
      lastContactedDate: inv.lastContactedDate,
    });
    setFormError("");
    setShowForm(true);
  }

  function toggleArrayItem(field: "sectors" | "stages", value: string) {
    setForm((prev) => ({
      ...prev,
      [field]: prev[field].includes(value)
        ? prev[field].filter((x) => x !== value)
        : [...prev[field], value],
    }));
  }

  async function handleSaveInvestor(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError("Name is required.");
      return;
    }
    setSaving(true);
    setFormError("");

    try {
      const url = editingId ? `/api/investors/${editingId}` : "/api/investors";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Could not save investor.");
        return;
      }
      setInvestors(data.investors || []);
      if (data.sectors) setSectors(data.sectors);
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteInvestor(id: string) {
    const res = await fetch(`/api/investors/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (res.ok) {
      setInvestors(data.investors || []);
    }
  }

  async function handleDeleteSampleData() {
    const res = await fetch("/api/investors?sampleOnly=true", {
      method: "DELETE",
    });
    const data = await res.json();
    if (res.ok) {
      setInvestors(data.investors || []);
    }
  }

  async function handleQuickAddInvestor(e: React.FormEvent) {
    e.preventDefault();
    if (!quickName.trim()) return;
    setQuickAdding(true);
    try {
      const res = await fetch("/api/investors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: quickName.trim(),
          category: quickCategory,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setInvestors(data.investors || []);
        setQuickName("");
      }
    } finally {
      setQuickAdding(false);
    }
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvMessage("Importing CSV...");
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/investors/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setCsvMessage(data.error || "CSV import failed.");
      } else {
        setInvestors(data.investors || []);
        if (data.sectors) setSectors(data.sectors);
        setCsvMessage(`Imported ${data.importedCount} investor(s).`);
      }
    } catch {
      setCsvMessage("Network error during CSV import.");
    } finally {
      e.target.value = "";
    }
  }

  async function handleExtract(e: React.FormEvent) {
    e.preventDefault();
    setExtracting(true);
    setExtractError("");
    try {
      const res = await fetch("/api/investors/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: extractUrl, text: extractText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExtractError(data.error || "Extraction failed.");
        return;
      }
      const ex = data.extracted;
      setEditingId(null);
      setForm({
        name: ex.name || "",
        firm: ex.firm || "",
        email: ex.email || "",
        phone: ex.phone || "",
        category: ex.category || "Warm",
        sectors: ex.sectors || [],
        stages: ex.stages || [],
        avgChequeSize: ex.avgChequeSize || "",
        chequeCurrency: ex.chequeCurrency || "USD",
        geography: ex.geography || "",
        notes: ex.notes || "",
        lastContactedDate: "",
      });
      setShowForm(true);
      setShowExtractor(false);
      setExtractUrl("");
      setExtractText("");
    } finally {
      setExtracting(false);
    }
  }

  const hasSampleData = investors.some((i) => i.isSample);

  const filtered = investors.filter((inv) => {
    if (categoryFilter && inv.category !== categoryFilter) return false;
    if (
      sectorFilter &&
      !inv.sectors.some((s) => s.toLowerCase() === sectorFilter.toLowerCase())
    ) {
      return false;
    }
    if (
      stageFilter &&
      !inv.stages.some((s) => s.toLowerCase() === stageFilter.toLowerCase())
    ) {
      return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      const haystack = [
        inv.name,
        inv.firm,
        inv.email,
        inv.phone,
        inv.geography,
        inv.notes,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">
            Investor Database ({investors.length})
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Manage investors, import from CSV, or extract from public VC pages.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddForm}
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700"
          >
            + Add Investor
          </button>
          <button
            type="button"
            onClick={() => setShowExtractor((v) => !v)}
            className="rounded border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            Extract from URL / Text
          </button>
          <a
            href="/api/investors/import"
            className="rounded border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            Download CSV Template
          </a>
          <label className="cursor-pointer rounded border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50">
            Import CSV
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="hidden"
            />
          </label>
          {hasSampleData && (
            <button
              type="button"
              onClick={handleDeleteSampleData}
              className="rounded border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              Delete Sample Data
            </button>
          )}
        </div>
      </div>

      {/* Quick Add Investor by Name */}
      <form
        onSubmit={handleQuickAddInvestor}
        className="flex flex-col gap-2 rounded-2xl border border-indigo-200/70 bg-gradient-to-r from-indigo-50/60 via-white/95 to-rose-50/60 p-3.5 shadow-sm sm:flex-row sm:items-center"
      >
        <span className="text-xs font-semibold uppercase tracking-wide text-indigo-800">
          Quick Add:
        </span>
        <input
          type="text"
          value={quickName}
          onChange={(e) => setQuickName(e.target.value)}
          placeholder="Just type investor name (e.g. Rohan Mehta)..."
          className="flex-1 rounded-full border border-indigo-200 bg-white px-3.5 py-1.5 text-sm focus:border-indigo-400 focus:outline-none"
        />
        <select
          value={quickCategory}
          onChange={(e) => setQuickCategory(e.target.value as InvestorCategory)}
          className="rounded-full border border-indigo-200 bg-white px-3 py-1.5 text-sm"
        >
          <option value="Hot">Hot</option>
          <option value="Warm">Warm</option>
          <option value="Cold">Cold</option>
        </select>
        <button
          type="submit"
          disabled={quickAdding || !quickName.trim()}
          className="rounded-full bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white shadow-xs transition-all hover:bg-indigo-700 disabled:opacity-50"
        >
          {quickAdding ? "Adding..." : "Quick Add"}
        </button>
      </form>

      {csvMessage && (
        <div className="rounded border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900">
          {csvMessage}
        </div>
      )}

      {/* Extract from URL / Text Box */}
      {showExtractor && (
        <form
          onSubmit={handleExtract}
          className="space-y-3 rounded border border-gray-200 bg-white p-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">
              Extract Investor from Public VC Page or Text
            </h2>
            <button
              type="button"
              onClick={() => setShowExtractor(false)}
              className="text-xs text-gray-500 hover:underline"
            >
              Close
            </button>
          </div>
          <p className="text-xs text-gray-600">
            Paste a public VC firm / angel profile URL or copy-paste text from
            an investor directory. AI will pre-fill the Add Investor form for
            you to review.
          </p>
          <div>
            <label className="block text-xs font-medium text-gray-700">
              Public Website URL (optional)
            </label>
            <input
              type="url"
              value={extractUrl}
              onChange={(e) => setExtractUrl(e.target.value)}
              placeholder="https://example.vc/team/partner"
              className="mt-1 w-full rounded border border-gray-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700">
              Or Paste Bio / Directory Text
            </label>
            <textarea
              rows={3}
              value={extractText}
              onChange={(e) => setExtractText(e.target.value)}
              placeholder="Paste investor bio, thesis, cheque size, sectors..."
              className="mt-1 w-full rounded border border-gray-300 px-3 py-1.5 text-sm"
            />
          </div>
          {extractError && (
            <p className="text-sm text-red-700">{extractError}</p>
          )}
          <button
            type="submit"
            disabled={extracting || (!extractUrl.trim() && !extractText.trim())}
            className="rounded bg-gray-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {extracting ? "Extracting..." : "Extract & Review"}
          </button>
        </form>
      )}

      {/* Add / Edit Investor Form */}
      {showForm && (
        <form
          onSubmit={handleSaveInvestor}
          className="space-y-4 rounded border border-gray-300 bg-white p-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">
              {editingId ? "Edit Investor" : "Add Investor"}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-gray-500 hover:underline"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-gray-700">
                Name *
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1 w-full rounded border border-gray-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">
                Firm
              </label>
              <input
                type="text"
                value={form.firm}
                onChange={(e) => setForm({ ...form, firm: e.target.value })}
                className="mt-1 w-full rounded border border-gray-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">
                Category
              </label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({
                    ...form,
                    category: e.target.value as InvestorCategory,
                  })
                }
                className="mt-1 w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="Hot">Hot</option>
                <option value="Warm">Warm</option>
                <option value="Cold">Cold</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700">
                Email
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded border border-gray-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">
                Phone
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1 w-full rounded border border-gray-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">
                Geography
              </label>
              <input
                type="text"
                value={form.geography}
                onChange={(e) =>
                  setForm({ ...form, geography: e.target.value })
                }
                placeholder="e.g. India, USA"
                className="mt-1 w-full rounded border border-gray-300 px-2.5 py-1.5 text-sm"
              />
            </div>

            <div className="flex gap-2">
              <div className="w-24">
                <label className="block text-xs font-medium text-gray-700">
                  Currency
                </label>
                <select
                  value={form.chequeCurrency}
                  onChange={(e) =>
                    setForm({ ...form, chequeCurrency: e.target.value })
                  }
                  className="mt-1 w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-sm"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="block text-xs font-medium text-gray-700">
                  Average Cheque Size
                </label>
                <input
                  type="text"
                  value={form.avgChequeSize}
                  onChange={(e) =>
                    setForm({ ...form, avgChequeSize: e.target.value })
                  }
                  placeholder="e.g. 250k"
                  className="mt-1 w-full rounded border border-gray-300 px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700">
                Last Contacted Date
              </label>
              <input
                type="date"
                value={form.lastContactedDate}
                onChange={(e) =>
                  setForm({ ...form, lastContactedDate: e.target.value })
                }
                className="mt-1 w-full rounded border border-gray-300 px-2.5 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700">
                Notes
              </label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="mt-1 w-full rounded border border-gray-300 px-2.5 py-1.5 text-sm"
              />
            </div>
          </div>

          {/* Stages */}
          <div>
            <label className="block text-xs font-medium text-gray-700">
              Stages
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {STAGE_OPTIONS.map((st) => {
                const active = form.stages.includes(st);
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => toggleArrayItem("stages", st)}
                    className={`rounded border px-2.5 py-1 text-xs font-medium ${
                      active
                        ? "border-gray-900 bg-gray-900 text-white"
                        : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sectors */}
          <div>
            <label className="block text-xs font-medium text-gray-700">
              Sectors (from fixed list)
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {sectors.map((sec) => {
                const active = form.sectors.includes(sec.name);
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => toggleArrayItem("sectors", sec.name)}
                    className={`rounded border px-2.5 py-1 text-xs font-medium ${
                      active
                        ? "border-gray-900 bg-gray-900 text-white"
                        : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    {sec.name}
                  </button>
                );
              })}
            </div>
          </div>

          {formError && <p className="text-sm text-red-700">{formError}</p>}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-gray-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
            >
              {saving ? "Saving..." : editingId ? "Save Changes" : "Save Investor"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded border border-gray-300 bg-white px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 gap-3 rounded border border-gray-200 bg-white p-4 sm:grid-cols-4">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, firm, email, notes..."
          className="rounded border border-gray-300 px-3 py-1.5 text-sm"
        />

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
        >
          <option value="">All categories</option>
          <option value="Hot">Hot</option>
          <option value="Warm">Warm</option>
          <option value="Cold">Cold</option>
        </select>

        <select
          value={sectorFilter}
          onChange={(e) => setSectorFilter(e.target.value)}
          className="rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
        >
          <option value="">All sectors</option>
          {sectors.map((s) => (
            <option key={s.id} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
        >
          <option value="">All stages</option>
          {STAGE_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Investors Table */}
      <div className="rounded border border-gray-200 bg-white p-4">
        {loading ? (
          <p className="text-sm text-gray-500">Loading...</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-gray-500">
            No investors match your search/filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-600">
                  <th className="px-3 py-2">Name / Firm</th>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2">Sectors</th>
                  <th className="px-3 py-2">Stages</th>
                  <th className="px-3 py-2">Cheque / Geo</th>
                  <th className="px-3 py-2">Contact / Last</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filtered.map((inv) => (
                  <tr key={inv.id} className="hover:bg-stone-50/60">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${getAvatarClass(
                            inv.name
                          )}`}
                        >
                          {getInitials(inv.name)}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5 font-medium text-stone-900">
                            <span>{inv.name}</span>
                            {inv.isSample && (
                              <span className="rounded-full bg-stone-200 px-1.5 py-0.5 text-[10px] font-medium uppercase text-stone-700">
                                Sample
                              </span>
                            )}
                          </div>
                          {inv.firm && (
                            <div className="text-xs text-stone-500">
                              {inv.firm}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${
                          CATEGORY_STYLES[inv.category] ?? ""
                        }`}
                      >
                        {inv.category}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {inv.sectors.length > 0 ? inv.sectors.join(", ") : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {inv.stages.length > 0 ? inv.stages.join(", ") : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <div>
                        {inv.avgChequeSize
                          ? `${inv.chequeCurrency} ${inv.avgChequeSize}`
                          : "—"}
                      </div>
                      {inv.geography && (
                        <div className="text-gray-500">{inv.geography}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <div>
                        {[inv.email, inv.phone].filter(Boolean).join(" · ") ||
                          "—"}
                      </div>
                      {inv.lastContactedDate && (
                        <div className="text-gray-500">
                          Last: {inv.lastContactedDate}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right space-x-3">
                      <button
                        type="button"
                        onClick={() => openEditForm(inv)}
                        className="text-xs font-medium text-blue-700 hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteInvestor(inv.id)}
                        className="text-xs text-red-700 hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
