-- =============================================================================
-- InsightLoop — 0005 Storage: brand logos (Business plan custom branding)
-- Path convention: <business_id>/logo-<timestamp>.<ext>. Public read (logos are
-- shown on public review pages); write limited to owners/admins of that business.
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-logos', 'brand-logos', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy brand_logos_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'brand-logos'
    and app.has_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin'])
    and app.has_feature(((storage.foldername(name))[1])::uuid, 'branding')
  );
create policy brand_logos_update on storage.objects for update to authenticated
  using (bucket_id = 'brand-logos' and app.has_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin']));
create policy brand_logos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'brand-logos' and app.has_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin']));
create policy brand_logos_select on storage.objects for select to authenticated
  using (bucket_id = 'brand-logos' and app.is_member(((storage.foldername(name))[1])::uuid));
