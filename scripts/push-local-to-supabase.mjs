import fs from "fs";
import path from "path";

// Load .env.local manually so user can just run `node scripts/push-local-to-supabase.mjs`
const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf-8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

const SUPABASE_URL = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const dbPath = path.join(process.cwd(), "data", "db.json");
if (!fs.existsSync(dbPath)) {
  console.error("No local data/db.json found to push.");
  process.exit(1);
}

const db = JSON.parse(fs.readFileSync(dbPath, "utf-8"));

console.log(
  `Pushing ${db.investors?.length ?? 0} investors, ${db.sectors?.length ?? 0} sectors, ${db.deals?.length ?? 0} deals to Supabase...`
);

const dbRes = await fetch(`${SUPABASE_URL}/rest/v1/janus_state?on_conflict=id`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    Prefer: "resolution=merge-duplicates",
  },
  body: JSON.stringify({
    id: "main",
    data: db,
    updated_at: new Date().toISOString(),
  }),
});

if (!dbRes.ok) {
  console.error("Failed to push database:", dbRes.status, await dbRes.text());
  process.exit(1);
}

const uploadsDir = path.join(process.cwd(), "data", "uploads");
if (fs.existsSync(uploadsDir)) {
  const files = fs.readdirSync(uploadsDir).filter((f) => f.endsWith(".pdf"));
  for (const file of files) {
    const buf = fs.readFileSync(path.join(uploadsDir, file));
    const upRes = await fetch(
      `${SUPABASE_URL}/storage/v1/object/decks/${encodeURIComponent(file)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/pdf",
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          "x-upsert": "true",
        },
        body: new Uint8Array(buf),
      }
    );
    if (!upRes.ok) {
      console.error(`Failed to upload ${file}:`, upRes.status, await upRes.text());
    } else {
      console.log(`Uploaded PDF: ${file}`);
    }
  }
}

console.log("Done! All local data is now in Supabase.");
