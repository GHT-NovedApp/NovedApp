-- NovedApp · Bucket privado de adjuntos. Ruta de cada objeto: <novedad_id>/<uuid>-<nombre>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('adjuntos', 'adjuntos', false, 10485760,
  array['image/jpeg','image/png','application/pdf',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Acceso a un objeto = poder ver la novedad de su primera carpeta (la subconsulta ya aplica la RLS de `novedad`)
drop policy if exists adjuntos_leer on storage.objects;
create policy adjuntos_leer on storage.objects for select to authenticated
  using (bucket_id = 'adjuntos' and exists (select 1 from public.novedad n where n.id = (storage.foldername(name))[1]));
drop policy if exists adjuntos_subir on storage.objects;
create policy adjuntos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'adjuntos' and exists (select 1 from public.novedad n where n.id = (storage.foldername(name))[1]));
drop policy if exists adjuntos_borrar on storage.objects;
create policy adjuntos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'adjuntos' and (owner = auth.uid() or public.app_perfil() = 'administrador'));
