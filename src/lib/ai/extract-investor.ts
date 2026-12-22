import { SECTOR_AGNOSTIC_NAME } from "../db";
import { InvestorCategory } from "../types";

export interface ExtractedInvestorData {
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
}

function buildInvestorPrompt(allowedSectors: string[]): string {
  return `Extract investor / VC firm details from the following public webpage text or bio.
If a field is not mentioned, leave it blank ("" for strings, [] for arrays). Never guess.

Existing sectors list:
${allowedSectors.map((s) => `- ${s}`).join("\n")}

For "sectors": choose matching sectors from the list above (including "${SECTOR_AGNOSTIC_NAME}" if they invest across all sectors), or standard industry sector names if clearly stated.
For "stages": e.g. ["Pre-seed", "Seed", "Series A"].
For "category": default to "Warm" unless clearly stated.

Return ONLY valid JSON:
{
  "name": "",
  "firm": "",
  "email": "",
  "phone": "",
  "category": "Warm",
  "sectors": [],
  "stages": [],
  "avgChequeSize": "",
  "chequeCurrency": "USD",
  "geography": "",
  "notes": ""
}`;
}

function extractJsonObject(text: string): Record<string, unknown> {
  const cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  const slice = first !== -1 && last !== -1 ? cleaned.slice(first, last + 1) : cleaned;
  return JSON.parse(slice);
}

export async function extractInvestorFromText(
  rawText: string,
  allSectorNames: string[]
): Promise<ExtractedInvestorData> {
  const provider = (process.env.AI_PROVIDER || "gemini").toLowerCase().trim();
  const prompt = `${buildInvestorPrompt(allSectorNames)}\n\nTEXT:\n${rawText.slice(0, 15000)}`;

  let responseText = "";

  if (provider === "claude") {
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set in .env.local.");
    const model = process.env.CLAUDE_MODEL?.trim() || "claude-sonnet-5-6";
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        temperature: 0,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`Claude API error (${res.status})`);
    const data = await res.json();
    responseText = data?.content?.find((b: { type: string }) => b.type === "text")?.text ?? "";
  } else {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) throw new Error("GEMINI_API_KEY is not set in .env.local.");
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
      }),
    });
    if (!res.ok) throw new Error(`Gemini API error (${res.status})`);
    const data = await res.json();
    responseText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  }

  const parsed = extractJsonObject(responseText) as Partial<ExtractedInvestorData>;
  const sectorMap = new Map(allSectorNames.map((s) => [s.toLowerCase().trim(), s]));

  const sectors = Array.isArray(parsed.sectors)
    ? Array.from(
        new Set(
          parsed.sectors
            .map((s) => {
              const c = String(s).trim();
              return sectorMap.get(c.toLowerCase()) ?? c;
            })
            .filter(Boolean)
        )
      )
    : [];

  const stages = Array.isArray(parsed.stages)
    ? parsed.stages.map((s) => String(s).trim()).filter(Boolean)
    : [];

  const cat = String(parsed.category ?? "Warm").trim();
  const category: InvestorCategory =
    cat === "Hot" || cat === "Warm" || cat === "Cold" ? cat : "Warm";

  return {
    name: String(parsed.name ?? "").trim(),
    firm: String(parsed.firm ?? "").trim(),
    email: String(parsed.email ?? "").trim(),
    phone: String(parsed.phone ?? "").trim(),
    category,
    sectors,
    stages,
    avgChequeSize: String(parsed.avgChequeSize ?? "").trim(),
    chequeCurrency: String(parsed.chequeCurrency ?? "USD").trim() || "USD",
    geography: String(parsed.geography ?? "").trim(),
    notes: String(parsed.notes ?? "").trim(),
  };
}
