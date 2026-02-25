# KPI Tracker

Internal KPI Benchmarking & Tracking app. Connects to Supabase.

## Setup

1. Copy `.env.local.example` to `.env.local` and add your Supabase credentials:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```

2. Deploy `schema.sql` to your Supabase project (SQL Editor).

3. Install and run:
   ```bash
   npm install
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).

## Add clients (for BizOps)

To use the Cash Collected vs Plan (client KPI), add clients in Supabase:

```sql
INSERT INTO clients (name) VALUES ('Client A'), ('Client B');
```
