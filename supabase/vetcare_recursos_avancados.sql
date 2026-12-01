-- VETCARE | MIGRAÇÃO DE RECURSOS AVANÇADOS
-- Execute no Supabase SQL Editor depois do script saep_db.sql.
-- Não apaga dados existentes.

alter table public.pets add column if not exists photo_path text;

create table if not exists public.pet_vaccinations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pet_id uuid not null references public.pets(id) on delete cascade,
  name text not null,
  dose_date date not null,
  next_dose_date date,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.pet_weights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pet_id uuid not null references public.pets(id) on delete cascade,
  weight_kg numeric(7,2) not null check (weight_kg > 0),
  measured_at date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_pet_vaccinations_pet_date
  on public.pet_vaccinations(pet_id, dose_date desc);
create index if not exists idx_pet_weights_pet_date
  on public.pet_weights(pet_id, measured_at);

alter table public.pet_vaccinations enable row level security;
alter table public.pet_weights enable row level security;

drop policy if exists "pet_vaccinations_select_own" on public.pet_vaccinations;
create policy "pet_vaccinations_select_own" on public.pet_vaccinations
for select to authenticated using (user_id = auth.uid());
drop policy if exists "pet_vaccinations_insert_own" on public.pet_vaccinations;
create policy "pet_vaccinations_insert_own" on public.pet_vaccinations
for insert to authenticated with check (
  user_id = auth.uid() and exists (
    select 1 from public.pets p where p.id = pet_id and p.user_id = auth.uid()
  )
);
drop policy if exists "pet_vaccinations_update_own" on public.pet_vaccinations;
create policy "pet_vaccinations_update_own" on public.pet_vaccinations
for update to authenticated using (user_id = auth.uid())
with check (user_id = auth.uid() and exists (
  select 1 from public.pets p where p.id = pet_id and p.user_id = auth.uid()
));
drop policy if exists "pet_vaccinations_delete_own" on public.pet_vaccinations;
create policy "pet_vaccinations_delete_own" on public.pet_vaccinations
for delete to authenticated using (user_id = auth.uid());

drop policy if exists "pet_weights_select_own" on public.pet_weights;
create policy "pet_weights_select_own" on public.pet_weights
for select to authenticated using (user_id = auth.uid());
drop policy if exists "pet_weights_insert_own" on public.pet_weights;
create policy "pet_weights_insert_own" on public.pet_weights
for insert to authenticated with check (
  user_id = auth.uid() and exists (
    select 1 from public.pets p where p.id = pet_id and p.user_id = auth.uid()
  )
);
drop policy if exists "pet_weights_update_own" on public.pet_weights;
create policy "pet_weights_update_own" on public.pet_weights
for update to authenticated using (user_id = auth.uid())
with check (user_id = auth.uid() and exists (
  select 1 from public.pets p where p.id = pet_id and p.user_id = auth.uid()
));
drop policy if exists "pet_weights_delete_own" on public.pet_weights;
create policy "pet_weights_delete_own" on public.pet_weights
for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.pet_vaccinations to authenticated;
grant select, insert, update, delete on public.pet_weights to authenticated;

-- Bucket privado: cada conta só acessa arquivos dentro da própria pasta (UUID do usuário).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pet-photos', 'pet-photos', false, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "pet_photos_read_own" on storage.objects;
create policy "pet_photos_read_own" on storage.objects
for select to authenticated using (
  bucket_id = 'pet-photos' and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists "pet_photos_insert_own" on storage.objects;
create policy "pet_photos_insert_own" on storage.objects
for insert to authenticated with check (
  bucket_id = 'pet-photos' and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists "pet_photos_update_own" on storage.objects;
create policy "pet_photos_update_own" on storage.objects
for update to authenticated using (
  bucket_id = 'pet-photos' and (storage.foldername(name))[1] = auth.uid()::text
) with check (
  bucket_id = 'pet-photos' and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists "pet_photos_delete_own" on storage.objects;
create policy "pet_photos_delete_own" on storage.objects
for delete to authenticated using (
  bucket_id = 'pet-photos' and (storage.foldername(name))[1] = auth.uid()::text
);

notify pgrst, 'reload schema';
