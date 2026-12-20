create extension if not exists pgcrypto;

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  email text not null unique,
  password_hash text not null,
  full_name text not null default 'Administrator',
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  phone_number text not null unique,
  sender_name text not null default 'Unknown',
  status text not null default 'new' check (status in ('new','ongoing','pitching','pricelist','booked','deal','completed')),
  client_category text check (client_category is null or client_category in ('Wedding','Prewedding','Engagement','Siraman','Wisuda','Maternity','Event')),
  is_pricelist_inquiry boolean not null default false,
  last_message_body text,
  last_message_timestamp timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  whatsapp_message_id text unique,
  sender_name text not null default 'Unknown',
  phone_number text not null,
  message_body text not null,
  is_pricelist_inquiry boolean not null default false,
  message_timestamp timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists conversations_last_message_idx on public.conversations (last_message_timestamp desc);
create index if not exists conversations_status_idx on public.conversations (status);
create index if not exists conversations_pitching_idx on public.conversations (updated_at desc) where status = 'pitching';
create index if not exists conversations_deal_category_idx on public.conversations (client_category, updated_at desc) where status = 'deal';
create index if not exists conversations_pricelist_idx on public.conversations (is_pricelist_inquiry) where is_pricelist_inquiry;
create index if not exists messages_timestamp_idx on public.messages (message_timestamp desc);
create index if not exists messages_conversation_timestamp_idx on public.messages (conversation_id, message_timestamp desc);
create index if not exists messages_phone_idx on public.messages (phone_number);
create index if not exists messages_pricelist_idx on public.messages (is_pricelist_inquiry) where is_pricelist_inquiry;

-- The service-role key is server-only. Do not expose it in browser code.
alter table public.users enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
