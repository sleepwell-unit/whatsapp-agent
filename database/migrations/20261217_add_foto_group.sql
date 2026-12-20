alter table public.data_data
  add column if not exists foto_group text;

alter table public.data_data
  alter column foto_group type text using foto_group::text;

comment on column public.data_data.foto_group is 'Long text for photo group information.';

notify pgrst, 'reload schema';
