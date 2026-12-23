alter table public.artist_preferences add column if not exists instagram_url text;
alter table public.platform_snapshots drop constraint if exists platform_snapshots_platform_check;
alter table public.platform_snapshots add constraint platform_snapshots_platform_check
  check (platform in ('spotify', 'soundcloud', 'youtube', 'apple_music', 'tiktok', 'instagram'));
