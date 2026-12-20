alter table public.data_progress
  add column if not exists percetakan_progress text,
  add column if not exists album_output text,
  add column if not exists video_output text,
  add column if not exists percetakan_output text;
