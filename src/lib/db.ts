import fs from "fs";
import path from "path";
import crypto from "crypto";
import { AppDatabase, Sector, Investor } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

export const SECTOR_AGNOSTIC_NAME = "Sector agnostic";

const DEFAULT_SECTORS: Sector[] = [
  { id: "sec-agnostic", name: SECTOR_AGNOSTIC_NAME, isSystem: true },
  { id: "sec-deep-tech", name: "Deep Tech" },
  { id: "sec-consumer-tech", name: "Consumer Tech" },
  { id: "sec-cybersecurity", name: "Cybersecurity" },
  { id: "sec-skin-tech", name: "Skin Tech" },
  { id: "sec-beauty", name: "Beauty" },
  { id: "sec-ai-ml", name: "AI / ML" },
  { id: "sec-saas", name: "SaaS" },
  { id: "sec-fintech", name: "Fintech" },
  { id: "sec-healthcare", name: "Healthcare" },
  { id: "sec-ecommerce", name: "E-commerce" },
  { id: "sec-climate", name: "Climate Tech" },
  { id: "sec-edtech", name: "EdTech" },
  { id: "sec-hardware", name: "Hardware" },
  { id: "sec-biotech", name: "Biotech" },
];

const DEFAULT_INVESTORS: Investor[] = [
  {
    id: "inv-vidit-jain",
    name: "Vidit Jain",
    firm: "",
    email: "",
    phone: "999999999",
    category: "Hot",
    sectors: ["Deep Tech", "Consumer Tech"],
    stages: [],
    avgChequeSize: "",
    chequeCurrency: "USD",
    geography: "",
    notes: "Starter investor record",
    lastContactedDate: "",
    isSample: true,
  },
  {
    id: "inv-cherry",
    name: "Cherry",
    firm: "",
    email: "",
    phone: "888888888",
    category: "Warm",
    sectors: ["Cybersecurity"],
    stages: [],
    avgChequeSize: "",
    chequeCurrency: "USD",
    geography: "",
    notes: "Starter investor record",
    lastContactedDate: "",
    isSample: true,
  },
  {
    id: "inv-jheel",
    name: "Jheel",
    firm: "",
    email: "",
    phone: "777777777",
    category: "Cold",
    sectors: ["Skin Tech", "Beauty"],
    stages: [],
    avgChequeSize: "",
    chequeCurrency: "USD",
    geography: "",
    notes: "Starter investor record",
    lastContactedDate: "",
    isSample: true,
  },
];

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return { url, key };
}

function ensureLocalDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function normalizeDb(parsed: AppDatabase): AppDatabase {
  if (
    !parsed.sectors.some(
      (s) => s.name.toLowerCase() === SECTOR_AGNOSTIC_NAME.toLowerCase()
    )
  ) {
    parsed.sectors.unshift({
      id: "sec-agnostic",
      name: SECTOR_AGNOSTIC_NAME,
      isSystem: true,
    });
  }
  return parsed;
}

export async function readDb(): Promise<AppDatabase> {
  const supa = getSupabaseConfig();
  if (supa) {
    const res = await fetch(
      `${supa.url}/rest/v1/janus_state?id=eq.main&select=data`,
      {
        headers: {
          apikey: supa.key,
          Authorization: `Bearer ${supa.key}`,
        },
        cache: "no-store",
      }
    );
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Supabase read failed (${res.status}): ${txt}`);
    }
    const rows = (await res.json()) as Array<{ data: AppDatabase }>;
    if (!rows || rows.length === 0) {
      const initial: AppDatabase = {
        sectors: DEFAULT_SECTORS,
        investors: DEFAULT_INVESTORS,
        deals: [],
      };
      await writeDb(initial);
      return initial;
    }
    return normalizeDb(rows[0].data);
  }

  ensureLocalDirs();
  if (!fs.existsSync(DB_PATH)) {
    const initial: AppDatabase = {
      sectors: DEFAULT_SECTORS,
      investors: DEFAULT_INVESTORS,
      deals: [],
    };
    await writeDb(initial);
    return initial;
  }
  const raw = fs.readFileSync(DB_PATH, "utf-8");
  return normalizeDb(JSON.parse(raw) as AppDatabase);
}

export async function writeDb(db: AppDatabase): Promise<void> {
  const supa = getSupabaseConfig();
  if (supa) {
    const res = await fetch(
      `${supa.url}/rest/v1/janus_state?on_conflict=id`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: supa.key,
          Authorization: `Bearer ${supa.key}`,
          Prefer: "resolution=merge-duplicates",
        },
        body: JSON.stringify({
          id: "main",
          data: db,
          updated_at: new Date().toISOString(),
        }),
      }
    );
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Supabase write failed (${res.status}): ${txt}`);
    }
    return;
  }

  ensureLocalDirs();
  const tmpPath = DB_PATH + ".tmp";
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf-8");
  fs.renameSync(tmpPath, DB_PATH);
}

export async function saveDeckFile(
  fileName: string,
  buffer: Buffer
): Promise<void> {
  const safeName = path.basename(fileName);
  const supa = getSupabaseConfig();
  if (supa) {
    const res = await fetch(
      `${supa.url}/storage/v1/object/decks/${encodeURIComponent(safeName)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/pdf",
          apikey: supa.key,
          Authorization: `Bearer ${supa.key}`,
          "x-upsert": "true",
        },
        body: new Uint8Array(buffer),
      }
    );
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Supabase storage upload failed (${res.status}): ${txt}`);
    }
    return;
  }

  ensureLocalDirs();
  fs.writeFileSync(path.join(UPLOADS_DIR, safeName), buffer);
}

export async function readDeckFile(fileName: string): Promise<Buffer | null> {
  const safeName = path.basename(fileName);
  const supa = getSupabaseConfig();
  if (supa) {
    const res = await fetch(
      `${supa.url}/storage/v1/object/decks/${encodeURIComponent(safeName)}`,
      {
        headers: {
          apikey: supa.key,
          Authorization: `Bearer ${supa.key}`,
        },
        cache: "no-store",
      }
    );
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Supabase storage read failed (${res.status}): ${txt}`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  const fullPath = path.join(UPLOADS_DIR, safeName);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

export async function deleteDeckFile(fileName: string): Promise<void> {
  const safeName = path.basename(fileName);
  const supa = getSupabaseConfig();
  if (supa) {
    await fetch(
      `${supa.url}/storage/v1/object/decks/${encodeURIComponent(safeName)}`,
      {
        method: "DELETE",
        headers: {
          apikey: supa.key,
          Authorization: `Bearer ${supa.key}`,
        },
      }
    );
    return;
  }

  const fullPath = path.join(UPLOADS_DIR, safeName);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}
