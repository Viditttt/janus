export type InvestorCategory = "Hot" | "Warm" | "Cold";

export type DealStatus = "Active" | "On hold" | "Closed";

export type InvestorDealStatus =
  | "not_contacted"
  | "reached_out"
  | "interested"
  | "passed";

export interface Sector {
  id: string;
  name: string;
  isSystem?: boolean;
}

export interface Investor {
  id: string;
  name: string;
  firm: string;
  email: string;
  phone: string;
  category: InvestorCategory;
  sectors: string[]; // sector names from the fixed list
  stages: string[];
  avgChequeSize: string;
  chequeCurrency: string;
  geography: string;
  notes: string;
  lastContactedDate: string;
  isSample?: boolean;
}

export interface CompetitorFunding {
  company: string;
  amountRaised: string;
  investorsOrSource: string;
}

export interface InvestorNote {
  id: string;
  date: string; // YYYY-MM-DD
  content: string;
  createdAt: string;
}

export interface AskItem {
  id: string;
  askedBy: "founder" | "investor";
  description: string;
  dueDate: string; // YYYY-MM-DD or ""
  owner: string;
  provided: boolean;
  createdAt: string;
}

export interface DealTodo {
  id: string;
  description: string;
  dueDate: string; // YYYY-MM-DD or ""
  owner: string;
  done: boolean;
  createdAt: string;
}

export interface DealMatch {
  investorId: string;
  status: InvestorDealStatus;
  addedManually: boolean;
  removed?: boolean;
  notes?: InvestorNote[];
  asks?: AskItem[];
}

export interface Deal {
  id: string;
  companyName: string;
  founderName: string;
  oneLineSummary: string;
  sectors: string[];
  stage: string;
  amountRaising: string;
  geography: string;
  competitors: string[];
  competitorFunding: CompetitorFunding[];
  status: DealStatus;
  deckFileName: string;
  deckFilePath: string; // relative path inside data/uploads
  aiStatus: "success" | "failed" | "manual";
  aiError?: string;
  matches: DealMatch[];
  todos?: DealTodo[];
  createdAt: string;
  updatedAt: string;
}

export interface AppDatabase {
  sectors: Sector[];
  investors: Investor[];
  deals: Deal[];
}
