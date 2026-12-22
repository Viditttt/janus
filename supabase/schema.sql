-- Run this in your Supabase Dashboard -> SQL Editor

create table if not exists janus_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Create a private Storage bucket named "decks" for confidential PDFs
insert into storage.buckets (id, name, public)
values ('decks', 'decks', false)
on conflict (id) do nothing;
