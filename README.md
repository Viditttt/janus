# Janus — Deal & Investor Tracker

Plain, direct app for managing investors, analyzing startup pitch decks with AI, matching investors by sector, and tracking deals & follow-ups.

## Run on Your Laptop

1. **Install dependencies** (requires [Node.js](https://nodejs.org/) 20+):
   ```bash
   npm install
   ```
2. **Set up environment variables:**
   - Copy `.env.example` to `.env.local`.
   - Get a free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) and paste it into `GEMINI_API_KEY=` in `.env.local`.
3. **Start the app:**
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Optional: Load Starter Indian VC & Angel Lists
- Go to **Investors** (`/investors`) → **Import CSV** and upload `indianvcs.csv` (219 Indian VCs) and/or `indianvcs-angels.csv` (12 angels), or run:
  ```bash
  node scripts/scrape-indianvcs.mjs
  node scripts/scrape-indianvcs-angels.mjs
  ```
