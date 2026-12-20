alter table public.data_progress
  add column if not exists album_done boolean not null default false,
  add column if not exists pembesaran_done boolean not null default false;
