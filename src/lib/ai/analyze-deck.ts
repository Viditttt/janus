import { CompetitorFunding } from "../types";
import { SECTOR_AGNOSTIC_NAME } from "../db";

export interface ExtractedDeckData {
  companyName: string;
  founderName: string;
  amountRaising: string;
  oneLineSummary: string;
  geography: string;
  stage: string;
  sectors: string[];
  competitors: string[];
  competitorFunding: CompetitorFunding[];
}

const EMPTY_EXTRACTION: ExtractedDeckData = {
  companyName: "",
  founderName: "",
  amountRaising: "",
  oneLineSummary: "",
  geography: "",
  stage: "",
  sectors: [],
  competitors: [],
  competitorFunding: [],
};

function buildPrompt(allowedSectors: string[]): string {
  return `You are an investment analyst reading a startup pitch deck PDF.
Extract the following fields from the deck.
CRITICAL RULE for deck-specific facts (companyName, founderName, amountRaising, oneLineSummary, geography, stage): If not explicitly stated in the deck, leave blank (""). NEVER guess or invent company-specific numbers.

Existing sectors list:
${allowedSectors.map((s) => `- ${s}`).join("\n")}

Instructions for "sectors":
- Select EVERY sector from the existing list above that the startup genuinely belongs to based on its core product, technology, and target market.
- ALSO include any standard industry sectors (e.g. "D2C", "Robotics", "Longevity", "CleanTech", "B2B SaaS", "Developer Tools", etc.) that accurately describe this company in the venture/startup industry, even if they are not in the existing list above.
- Be thorough but sensible: do not force unrelated or tangential sectors.

Instructions for "competitors" and "competitorFunding":
- "competitors": list competitor companies mentioned in the deck AND key real-world direct competitors you know in this industry.
- "competitorFunding": for each competitor that has raised venture/institutional funding (whether stated in the deck OR from your own knowledge of the market), include { "company": "...", "amountRaised": "...", "investorsOrSource": "..." } (e.g. amountRaised: "$25M Series A", investorsOrSource: "Sequoia Capital, Y Combinator"). Only include funding details you are confident about; if unknown, leave "amountRaised" or "investorsOrSource" as "".

Return ONLY valid JSON with this exact structure:
{
  "companyName": "",
  "founderName": "",
  "amountRaising": "",
  "oneLineSummary": "",
  "geography": "",
  "stage": "",
  "sectors": [],
  "competitors": [],
  "competitorFunding": [
    { "company": "", "amountRaised": "", "investorsOrSource": "" }
  ]
}`;
}

function normalizeResult(
  raw: Partial<ExtractedDeckData>,
  allowedSectors: string[]
): ExtractedDeckData {
  const sectorMap = new Map(
    allowedSectors.map((s) => [s.toLowerCase().trim(), s])
  );

  const validSectors = Array.isArray(raw.sectors)
    ? Array.from(
        new Set(
          raw.sectors
            .map((s) => {
              const cleaned = String(s).trim();
              if (!cleaned) return "";
              // Use exact spelling from existing list if it matches, otherwise keep the industry sector name
              return sectorMap.get(cleaned.toLowerCase()) ?? cleaned;
            })
            .filter(
              (s): s is string =>
                Boolean(s) &&
                s.toLowerCase() !== SECTOR_AGNOSTIC_NAME.toLowerCase()
            )
        )
      )
    : [];

  const competitors = Array.isArray(raw.competitors)
    ? raw.competitors.map((c) => String(c).trim()).filter(Boolean)
    : [];

  const competitorFunding: CompetitorFunding[] = Array.isArray(
    raw.competitorFunding
  )
    ? raw.competitorFunding
        .map((cf) => ({
          company: String(cf?.company ?? "").trim(),
          amountRaised: String(cf?.amountRaised ?? "").trim(),
          investorsOrSource: String(cf?.investorsOrSource ?? "").trim(),
        }))
        .filter((cf) => cf.company || cf.amountRaised || cf.investorsOrSource)
    : [];

  return {
    companyName: String(raw.companyName ?? "").trim(),
    founderName: String(raw.founderName ?? "").trim(),
    amountRaising: String(raw.amountRaising ?? "").trim(),
    oneLineSummary: String(raw.oneLineSummary ?? "").trim(),
    geography: String(raw.geography ?? "").trim(),
    stage: String(raw.stage ?? "").trim(),
    sectors: validSectors,
    competitors,
    competitorFunding,
  };
}

function extractJsonObject(text: string): Record<string, unknown> {
  const cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  const slice =
    firstBrace !== -1 && lastBrace !== -1
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;
  return JSON.parse(slice);
}

async function analyzeWithGemini(
  pdfBuffer: Buffer,
  allowedSectors: string[]
): Promise<ExtractedDeckData> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not set in .env.local. Add a free key from Google AI Studio or fill details manually."
    );
  }
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              inline_data: {
                mime_type: "application/pdf",
                data: pdfBuffer.toString("base64"),
              },
            },
            { text: buildPrompt(allowedSectors) },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  const parsed = extractJsonObject(text) as Partial<ExtractedDeckData>;
  return normalizeResult(parsed, allowedSectors);
}

async function analyzeWithClaude(
  pdfBuffer: Buffer,
  allowedSectors: string[]
): Promise<ExtractedDeckData> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set in .env.local. Add your Claude API key or fill details manually."
    );
  }
  const model = process.env.CLAUDE_MODEL?.trim() || "claude-sonnet-5-6";

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      temperature: 0,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "document",
              source: {
                type: "base64",
                media_type: "application/pdf",
                data: pdfBuffer.toString("base64"),
              },
            },
            {
              type: "text",
              text: buildPrompt(allowedSectors),
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Claude API error (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = await response.json();
  const textBlock = Array.isArray(data?.content)
    ? data.content.find((b: { type: string }) => b.type === "text")
    : null;
  if (!textBlock?.text) {
    throw new Error("Claude returned an empty response.");
  }

  const parsed = extractJsonObject(textBlock.text) as Partial<ExtractedDeckData>;
  return normalizeResult(parsed, allowedSectors);
}

/**
 * Single entry point for AI pitch-deck analysis.
 * Controlled by AI_PROVIDER ("gemini" default, or "claude") in .env.local.
 */
export async function analyzePitchDeck(
  pdfBuffer: Buffer,
  allSectorNames: string[]
): Promise<{
  ok: boolean;
  data: ExtractedDeckData;
  error?: string;
}> {
  const allowedSectors = allSectorNames.filter(
    (s) => s.toLowerCase() !== SECTOR_AGNOSTIC_NAME.toLowerCase()
  );

  const provider = (process.env.AI_PROVIDER || "gemini").toLowerCase().trim();

  try {
    const data =
      provider === "claude"
        ? await analyzeWithClaude(pdfBuffer, allowedSectors)
        : await analyzeWithGemini(pdfBuffer, allowedSectors);
    return { ok: true, data };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unknown error reading pitch deck.";
    return {
      ok: false,
      data: EMPTY_EXTRACTION,
      error: message,
    };
  }
}
