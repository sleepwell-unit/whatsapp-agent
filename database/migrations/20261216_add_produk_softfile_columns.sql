alter table public.data_data
  add column if not exists produk_softfile_foto text,
  add column if not exists produk_softfile_video text;
