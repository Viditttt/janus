import fs from "fs";
import path from "path";
import crypto from "crypto";

const ANGELS_URL = "https://www.indianvcs.com/angels";
const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const CSV_OUT_PATH = path.join(process.cwd(), "indianvcs-angels.csv");

function decodeHtml(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(html) {
  return decodeHtml(html.replace(/<[^>]+>/g, " "));
}

function normalizeSector(raw) {
  const s = raw.trim();
  const lower = s.toLowerCase();
  if (!s) return "";
  if (
    lower === "sector agnostic" ||
    lower === "sector-agnostic" ||
    lower === "agnostic" ||
    lower === "generalist"
  ) {
    return "Sector agnostic";
  }
  if (lower === "deeptech" || lower === "deep tech" || lower === "deep tech / hard science")
    return "Deep Tech";
  if (lower === "consumer" || lower === "consumer tech") return "Consumer Tech";
  if (lower === "fintech") return "Fintech";
  if (lower === "healthtech" || lower === "healthcare" || lower === "healthcare/medtech")
    return "Healthcare";
  if (lower === "edtech" || lower === "education") return "EdTech";
  if (lower === "biotech" || lower === "biotech / life sciences") return "Biotech";
  if (lower === "e-commerce" || lower === "ecommerce" || lower === "b2c / ecommerce")
    return "E-commerce";
  if (lower === "cyber security" || lower === "cybersecurity") return "Cybersecurity";
  if (lower === "climate / sustainability" || lower === "climatetech" || lower === "climate tech")
    return "Climate Tech";
  if (lower === "ai / ml" || lower === "ai/ml") return "AI / ML";
  return s;
}

function normalizeStages(rawText) {
  const out = [];
  const lower = rawText.toLowerCase();
  if (lower.includes("pre-seed") || lower.includes("pre seed")) out.push("Pre-seed");
  if (/\bseed\b/.test(lower)) out.push("Seed");
  if (lower.includes("series a")) out.push("Series A");
  if (lower.includes("series b") || lower.includes("growth")) out.push("Series B+");
  return Array.from(new Set(out));
}

function extractFieldAfterHeading(textLines, label) {
  const idx = textLines.findIndex((l) => l.toLowerCase() === label.toLowerCase());
  if (idx === -1 || idx + 1 >= textLines.length) return "";
  return textLines[idx + 1];
}

function parseAngelPage(url, html) {
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const name = h1Match ? stripTags(h1Match[1]) : url.split("/").pop() || "Angel";

  const websiteMatch = html.match(
    /<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>[^<]*Visit website/i
  );
  const website = websiteMatch ? websiteMatch[1].trim() : "";

  const cleanText = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, "\n");
  const lines = cleanText
    .split("\n")
    .map((l) => decodeHtml(l))
    .filter(Boolean);

  // Extract sectors between "Sectors" and "Day job"
  const secStart = lines.findIndex((l) => l.toLowerCase() === "sectors");
  const dayJobIdx = lines.findIndex((l) => l.toLowerCase() === "day job");
  const rawSectors =
    secStart !== -1 && dayJobIdx > secStart
      ? lines.slice(secStart + 1, dayJobIdx)
      : [];
  const sectors = Array.from(
    new Set(rawSectors.map(normalizeSector).filter(Boolean))
  );

  const dayJob = extractFieldAfterHeading(lines, "Day job");
  const bestWay = extractFieldAfterHeading(lines, "Best way to pitch");
  const notable = extractFieldAfterHeading(lines, "Notable investments");
  const stageText = extractFieldAfterHeading(lines, "Stage");
  const stages = normalizeStages(stageText);

  const notesParts = [];
  if (bestWay) notesParts.push(`Best way to pitch: ${bestWay}`);
  if (notable) notesParts.push(`Notable: ${notable}`);
  if (website) notesParts.push(`Website: ${website}`);
  notesParts.push(`Source: ${url}`);

  return {
    name,
    firm: dayJob || "Angel Investor",
    email: "",
    phone: "",
    category: "Cold",
    sectors,
    stages,
    avgChequeSize: "",
    chequeCurrency: "USD",
    geography: "India",
    notes: notesParts.join(" | "),
    lastContactedDate: "",
    isSample: false,
  };
}

function csvEscape(val) {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function main() {
  const res = await fetch(ANGELS_URL, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; JanusBot/1.0)" },
  });
  const html = await res.text();
  const relLinks = Array.from(
    new Set(
      Array.from(html.matchAll(/href="(\/angel\/[^"]+)"/gi), (m) => m[1])
    )
  );
  const urls = relLinks.map((r) => `https://www.indianvcs.com${r}`);
  console.log(`Found ${urls.length} angel URLs.`);

  const scraped = [];
  for (const url of urls) {
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; JanusBot/1.0)" },
      });
      if (!r.ok) continue;
      const pageHtml = await r.text();
      scraped.push(parseAngelPage(url, pageHtml));
    } catch {
      // skip
    }
  }

  const headers = [
    "name",
    "firm",
    "email",
    "phone",
    "category",
    "sectors",
    "stages",
    "avgChequeSize",
    "chequeCurrency",
    "geography",
    "notes",
    "lastContactedDate",
  ];
  const csvLines = [headers.join(",")];
  for (const inv of scraped) {
    csvLines.push(
      [
        inv.name,
        inv.firm,
        inv.email,
        inv.phone,
        inv.category,
        inv.sectors.join("; "),
        inv.stages.join("; "),
        inv.avgChequeSize,
        inv.chequeCurrency,
        inv.geography,
        inv.notes,
        inv.lastContactedDate,
      ]
        .map(csvEscape)
        .join(",")
    );
  }
  fs.writeFileSync(CSV_OUT_PATH, csvLines.join("\n"), "utf-8");

  let db = { sectors: [], investors: [], deals: [] };
  if (fs.existsSync(DB_PATH)) {
    db = JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
  }

  const existingSec = new Set(db.sectors.map((s) => s.name.toLowerCase()));
  const existingInv = new Set(db.investors.map((i) => i.name.toLowerCase()));
  let added = 0;

  for (const inv of scraped) {
    for (const sec of inv.sectors) {
      if (!existingSec.has(sec.toLowerCase())) {
        db.sectors.push({ id: `sec-${crypto.randomUUID().slice(0, 8)}`, name: sec });
        existingSec.add(sec.toLowerCase());
      }
    }
    if (!existingInv.has(inv.name.toLowerCase())) {
      db.investors.push({ id: `inv-${crypto.randomUUID().slice(0, 8)}`, ...inv });
      existingInv.add(inv.name.toLowerCase());
      added++;
    }
  }

  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf-8");
  console.log(
    `Saved ${scraped.length} angels to indianvcs-angels.csv. Added ${added} new angels to data/db.json (total investors: ${db.investors.length}).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
