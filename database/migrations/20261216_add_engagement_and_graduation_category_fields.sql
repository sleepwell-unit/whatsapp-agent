alter table public.data_category
  add column if not exists tgl_engagement date,
  add column if not exists lokasi_engagement text,
  add column if not exists lokasi_wisuda text;
