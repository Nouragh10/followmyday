-- Storage buckets. Files live under <bucket>/<user id>/<file>; users can only
-- write inside their own folder. Avatars/covers are public-read; vision board
-- images are private (served through signed URLs).

insert into storage.buckets (id, name, public) values
  ('avatars', 'avatars', true),
  ('covers', 'covers', true),
  ('vision', 'vision', false)
on conflict (id) do nothing;

create policy "public images readable" on storage.objects for select
  using (bucket_id in ('avatars', 'covers'));

create policy "own vision images readable" on storage.objects for select
  using (bucket_id = 'vision' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars', 'covers', 'vision') and (storage.foldername(name))[1] = auth.uid()::text);

create policy "update own files" on storage.objects for update to authenticated
  using ((storage.foldername(name))[1] = auth.uid()::text)
  with check ((storage.foldername(name))[1] = auth.uid()::text);

create policy "delete own files" on storage.objects for delete to authenticated
  using ((storage.foldername(name))[1] = auth.uid()::text);
