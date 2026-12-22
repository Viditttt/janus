import fs from "fs";
import path from "path";
import crypto from "crypto";

const SITEMAP_URL = "https://www.indianvcs.com/sitemap.xml";
const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const CSV_OUT_PATH = path.join(process.cwd(), "indianvcs.csv");

const CONCURRENCY = 5;
const BATCH_DELAY_MS = 150;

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
  if (lower === "deeptech" || lower === "deep tech") return "Deep Tech";
  if (lower === "consumer" || lower === "consumer tech") return "Consumer Tech";
  if (lower === "fintech") return "Fintech";
  if (lower === "healthtech" || lower === "healthcare") return "Healthcare";
  if (lower === "edtech") return "EdTech";
  if (lower === "biotech") return "Biotech";
  if (lower === "e-commerce" || lower === "ecommerce") return "E-commerce";
  if (lower === "climatetech" || lower === "climate tech" || lower === "climate")
    return "Climate Tech";
  if (lower === "ai" || lower === "ai/ml" || lower === "ai / ml")
    return "AI / ML";
  return s;
}

function normalizeStage(raw) {
  const s = raw.trim();
  const lower = s.toLowerCase();
  if (lower === "pre-seed" || lower === "pre seed") return "Pre-seed";
  if (lower === "seed") return "Seed";
  if (lower === "series a") return "Series A";
  if (lower === "series b" || lower === "series c" || lower === "growth")
    return "Series B+";
  return s;
}

function extractBlocks(html) {
  // Split on vc_info_block (without matching vc_info_block_heading)
  const blocks = new Map();
  const parts = html.split(/class="vc_info_block(?:\s+[^"]*)?"/g);
  for (let i = 1; i < parts.length; i++) {
    const chunk = parts[i].slice(0, 6000);
    const headingMatch = chunk.match(
      /class="vc_info_block_heading[^"]*"[^>]*>([\s\S]*?)<\/div>/i
    );
    if (!headingMatch) continue;
    const heading = stripTags(headingMatch[1]).toLowerCase();

    const tags = Array.from(
      chunk.matchAll(/class="tag_text[^"]*"[^>]*>([\s\S]*?)<\/div>/gi)
    ).map((m) => stripTags(m[1]));

    // Also grab plain text values for non-tag blocks like Ticket Size, Best way to get in touch
    const bodyWithoutHeading = chunk.replace(headingMatch[0], "");
    const cleanText = stripTags(
      bodyWithoutHeading
        .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
        .replace(/KNOW MORE/gi, " ")
    );

    blocks.set(heading, { tags, cleanText });
  }
  return blocks;
}

function parseInvestorPage(url, html) {
  // Firm name from <h1> or <title>
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let name = h1Match ? stripTags(h1Match[1]) : "";
  if (!name && titleMatch) {
    name = stripTags(titleMatch[1]).split(":")[0].split("|")[0].trim();
  }
  if (!name) {
    name = url.split("/").pop() || "Unknown VC";
  }

  // Visit Website link
  const websiteMatch = html.match(
    /<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>[^<]*Visit Website/i
  );
  const website = websiteMatch ? websiteMatch[1].trim() : "";

  const blocks = extractBlocks(html);

  // Sectors
  const rawSectors = [
    ...(blocks.get("top sector focus")?.tags ?? []),
    ...(blocks.get("sector focus")?.tags ?? []),
  ];
  const sectors = Array.from(
    new Set(rawSectors.map(normalizeSector).filter(Boolean))
  );

  // Stages
  const rawStages = [
    ...(blocks.get("lead investment in stages")?.tags ?? []),
    ...(blocks.get("also invest in stages")?.tags ?? []),
  ];
  const stages = Array.from(
    new Set(rawStages.map(normalizeStage).filter(Boolean))
  );

  // Ticket Size
  let avgChequeSize = "";
  let chequeCurrency = "USD";
  const ticketMatch = html.match(
    /Ticket Size[\s\S]{0,400}?<div[^>]*class="[^"]*(?:text|value|amount|u-text)[^"]*"[^>]*>([\s\S]*?)<\/div>/i
  );
  if (ticketMatch) {
    const rawTicket = stripTags(ticketMatch[1]);
    if (rawTicket && rawTicket.length < 60) {
      if (rawTicket.includes("₹") || /inr/i.test(rawTicket)) {
        chequeCurrency = "INR";
      } else if (rawTicket.includes("€") || /eur/i.test(rawTicket)) {
        chequeCurrency = "EUR";
      }
      avgChequeSize = rawTicket.replace(/[$₹€]/g, "").replace(/\s+/g, " ").trim();
    }
  }

  // Best way to get in touch
  let contactWay = "";
  const touchMatch = html.match(
    /Best way to get in touch[\s\S]{0,400}?<div[^>]*class="[^"]*(?:text|value|u-text)[^"]*"[^>]*>([\s\S]*?)<\/div>/i
  );
  if (touchMatch) {
    const t = stripTags(touchMatch[1]);
    if (t && t.length < 120 && !t.toLowerCase().includes("know more")) {
      contactWay = t;
    }
  }

  const notesParts = [];
  if (website) notesParts.push(`Website: ${website}`);
  if (contactWay) notesParts.push(`Contact via: ${contactWay}`);
  notesParts.push(`Source: ${url}`);

  return {
    name,
    firm: name,
    email: "",
    phone: "",
    category: "Cold",
    sectors,
    stages,
    avgChequeSize,
    chequeCurrency,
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  console.log("Fetching sitemap...");
  const smRes = await fetch(SITEMAP_URL);
  if (!smRes.ok) throw new Error(`Sitemap failed: ${smRes.status}`);
  const smXml = await smRes.text();

  const urls = Array.from(
    smXml.matchAll(/<loc>([^<]+)<\/loc>/g),
    (m) => m[1].trim()
  ).filter((u) => u.includes("/investor/"));

  console.log(`Found ${urls.length} investor URLs. Scraping...`);

  const scraped = [];
  for (let i = 0; i < urls.length; i += CONCURRENCY) {
    const batch = urls.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (url) => {
        try {
          const res = await fetch(url, {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; JanusBot/1.0)" },
          });
          if (!res.ok) return null;
          const html = await res.text();
          return parseInvestorPage(url, html);
        } catch {
          return null;
        }
      })
    );
    for (const r of results) {
      if (r) scraped.push(r);
    }
    if ((i + CONCURRENCY) % 50 === 0 || i + CONCURRENCY >= urls.length) {
      console.log(`Progress: ${Math.min(i + CONCURRENCY, urls.length)} / ${urls.length}`);
    }
    await sleep(BATCH_DELAY_MS);
  }

  // Write indianvcs.csv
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
  console.log(`Saved ${scraped.length} funds to ${CSV_OUT_PATH}`);

  // Import into data/db.json
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  let db = {
    sectors: [{ id: "sec-agnostic", name: "Sector agnostic", isSystem: true }],
    investors: [],
    deals: [],
  };
  if (fs.existsSync(DB_PATH)) {
    db = JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
  }

  const existingSectorLower = new Set(db.sectors.map((s) => s.name.toLowerCase()));
  const existingInvByName = new Map(
    db.investors.map((i) => [i.name.toLowerCase(), i])
  );

  let addedCount = 0;
  let updatedCount = 0;
  let agnosticCount = 0;

  for (const inv of scraped) {
    if (inv.sectors.includes("Sector agnostic")) agnosticCount++;

    for (const sec of inv.sectors) {
      if (!existingSectorLower.has(sec.toLowerCase())) {
        db.sectors.push({
          id: `sec-${crypto.randomUUID().slice(0, 8)}`,
          name: sec,
        });
        existingSectorLower.add(sec.toLowerCase());
      }
    }

    const existing = existingInvByName.get(inv.name.toLowerCase());
    if (!existing) {
      const created = {
        id: `inv-${crypto.randomUUID().slice(0, 8)}`,
        ...inv,
      };
      db.investors.push(created);
      existingInvByName.set(inv.name.toLowerCase(), created);
      addedCount++;
    } else if (!existing.isSample) {
      existing.sectors = inv.sectors;
      existing.stages = inv.stages;
      if (inv.avgChequeSize) existing.avgChequeSize = inv.avgChequeSize;
      if (inv.chequeCurrency) existing.chequeCurrency = inv.chequeCurrency;
      if (inv.notes) existing.notes = inv.notes;
      updatedCount++;
    }
  }

  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf-8");
  console.log(
    `Added ${addedCount}, updated ${updatedCount} investors in data/db.json (${agnosticCount} Sector agnostic). Total investors: ${db.investors.length}, Total sectors: ${db.sectors.length}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
