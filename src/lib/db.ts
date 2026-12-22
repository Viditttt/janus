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

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export function readDb(): AppDatabase {
  ensureDirs();
  if (!fs.existsSync(DB_PATH)) {
    const initial: AppDatabase = {
      sectors: DEFAULT_SECTORS,
      investors: DEFAULT_INVESTORS,
      deals: [],
    };
    writeDb(initial);
    return initial;
  }
  const raw = fs.readFileSync(DB_PATH, "utf-8");
  const parsed = JSON.parse(raw) as AppDatabase;

  // Ensure "Sector agnostic" is always present
  if (!parsed.sectors.some((s) => s.name.toLowerCase() === SECTOR_AGNOSTIC_NAME.toLowerCase())) {
    parsed.sectors.unshift({
      id: "sec-agnostic",
      name: SECTOR_AGNOSTIC_NAME,
      isSystem: true,
    });
  }
  return parsed;
}

export function writeDb(db: AppDatabase): void {
  ensureDirs();
  const tmpPath = DB_PATH + ".tmp";
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf-8");
  fs.renameSync(tmpPath, DB_PATH);
}

export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}
