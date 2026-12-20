alter table public.conversations
  drop constraint if exists conversations_status_check;

alter table public.conversations
  add constraint conversations_status_check
  check (status in ('new','ongoing','pitching','pricelist','booked','deal','completed'));

alter table public.conversations
  add column if not exists client_category text
    check (client_category is null or client_category in ('Wedding','Prewedding','Engagement','Siraman','Wisuda','Maternity','Event'));

create index if not exists conversations_pitching_idx
  on public.conversations (updated_at desc)
  where status = 'pitching';

create index if not exists conversations_deal_category_idx
  on public.conversations (client_category, updated_at desc)
  where status = 'deal';
