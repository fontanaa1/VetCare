-- VETCARE | SAEP - Clínica Veterinária
-- Execute este arquivo no SQL Editor do Supabase.
-- Requisito: Supabase com extensões pgcrypto e supabase_vault disponíveis.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists supabase_vault with schema vault;

create table if not exists public.tutors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  cpf_encrypted bytea not null,
  phone text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tutor_id uuid not null references public.tutors(id) on delete restrict,
  name text not null,
  species text not null,
  breed text,
  sex text,
  birth_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tutor_id uuid not null references public.tutors(id) on delete restrict,
  pet_id uuid not null references public.pets(id) on delete restrict,
  title text not null,
  appointment_date date not null,
  appointment_time time not null,
  status text not null default 'Agendado' check (status in ('Agendado','Concluído','Cancelado')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tutors_user on public.tutors(user_id);
create index if not exists idx_pets_user on public.pets(user_id);
create index if not exists idx_pets_tutor on public.pets(tutor_id);
create index if not exists idx_appointments_user_date on public.appointments(user_id, appointment_date, appointment_time);
create index if not exists idx_appointments_pet on public.appointments(pet_id);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists tutors_updated_at on public.tutors;
create trigger tutors_updated_at before update on public.tutors for each row execute function public.set_updated_at();
drop trigger if exists pets_updated_at on public.pets;
create trigger pets_updated_at before update on public.pets for each row execute function public.set_updated_at();
drop trigger if exists appointments_updated_at on public.appointments;
create trigger appointments_updated_at before update on public.appointments for each row execute function public.set_updated_at();

alter table public.tutors enable row level security;
alter table public.pets enable row level security;
alter table public.appointments enable row level security;

drop policy if exists "tutors_select_own" on public.tutors;
create policy "tutors_select_own" on public.tutors for select to authenticated using (user_id = auth.uid());
drop policy if exists "tutors_update_own" on public.tutors;
create policy "tutors_update_own" on public.tutors for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "tutors_delete_own" on public.tutors;
create policy "tutors_delete_own" on public.tutors for delete to authenticated using (user_id = auth.uid());

drop policy if exists "pets_select_own" on public.pets;
create policy "pets_select_own" on public.pets for select to authenticated using (user_id = auth.uid());
drop policy if exists "pets_insert_own" on public.pets;
create policy "pets_insert_own" on public.pets for insert to authenticated with check (user_id = auth.uid() and exists (select 1 from public.tutors t where t.id = tutor_id and t.user_id = auth.uid()));
drop policy if exists "pets_update_own" on public.pets;
create policy "pets_update_own" on public.pets for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and exists (select 1 from public.tutors t where t.id = tutor_id and t.user_id = auth.uid()));
drop policy if exists "pets_delete_own" on public.pets;
create policy "pets_delete_own" on public.pets for delete to authenticated using (user_id = auth.uid());

drop policy if exists "appointments_select_own" on public.appointments;
create policy "appointments_select_own" on public.appointments for select to authenticated using (user_id = auth.uid());
drop policy if exists "appointments_insert_own" on public.appointments;
create policy "appointments_insert_own" on public.appointments for insert to authenticated with check (
  user_id = auth.uid()
  and exists (select 1 from public.tutors t where t.id = tutor_id and t.user_id = auth.uid())
  and exists (select 1 from public.pets p where p.id = pet_id and p.user_id = auth.uid() and p.tutor_id = tutor_id)
);
drop policy if exists "appointments_update_own" on public.appointments;
create policy "appointments_update_own" on public.appointments for update to authenticated using (user_id = auth.uid()) with check (
  user_id = auth.uid()
  and exists (select 1 from public.tutors t where t.id = tutor_id and t.user_id = auth.uid())
  and exists (select 1 from public.pets p where p.id = pet_id and p.user_id = auth.uid() and p.tutor_id = tutor_id)
);
drop policy if exists "appointments_delete_own" on public.appointments;
create policy "appointments_delete_own" on public.appointments for delete to authenticated using (user_id = auth.uid());

-- A chave de criptografia fica no Supabase Vault, nunca no JavaScript.
-- Execute UMA VEZ no SQL Editor, substituindo o texto por uma chave longa e aleatória:
-- select vault.create_secret('SUBSTITUA_POR_UMA_CHAVE_FORTE_E_ALEATORIA', 'vetcare_cpf_key', 'Chave de criptografia do CPF VetCare');

create or replace function public._vetcare_cpf_key()
returns text language plpgsql security definer stable
set search_path = public, vault
as $$
declare v_key text;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'vetcare_cpf_key' limit 1;
  if v_key is null or length(v_key) < 32 then
    raise exception 'CPF_KEY_NOT_CONFIGURED';
  end if;
  return v_key;
end;
$$;
revoke all on function public._vetcare_cpf_key() from public, anon, authenticated;

create or replace function public.list_tutors()
returns table(id uuid, name text, cpf text, phone text, email text, created_at timestamptz)
language plpgsql security definer stable
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  return query
    select t.id, t.name, extensions.pgp_sym_decrypt(t.cpf_encrypted, public._vetcare_cpf_key()) as cpf,
           t.phone, t.email, t.created_at
    from public.tutors t where t.user_id = auth.uid() order by t.name;
end;
$$;
grant execute on function public.list_tutors() to authenticated;

create or replace function public.create_tutor(p_name text, p_cpf text, p_phone text default null, p_email text default null)
returns uuid language plpgsql security definer
set search_path = public, extensions
as $$
declare new_id uuid; clean_cpf text;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  clean_cpf := regexp_replace(coalesce(p_cpf,''), '\D', '', 'g');
  if length(clean_cpf) <> 11 then raise exception 'CPF_INVALID'; end if;
  insert into public.tutors(user_id,name,cpf_encrypted,phone,email)
  values(auth.uid(), trim(p_name), extensions.pgp_sym_encrypt(clean_cpf, public._vetcare_cpf_key()), nullif(trim(p_phone),''), nullif(trim(p_email),''))
  returning id into new_id;
  return new_id;
end;
$$;
grant execute on function public.create_tutor(text,text,text,text) to authenticated;

create or replace function public.update_tutor(p_id uuid, p_name text, p_cpf text, p_phone text default null, p_email text default null)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
declare clean_cpf text;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  clean_cpf := regexp_replace(coalesce(p_cpf,''), '\D', '', 'g');
  if length(clean_cpf) <> 11 then raise exception 'CPF_INVALID'; end if;
  update public.tutors set name=trim(p_name),
    cpf_encrypted=extensions.pgp_sym_encrypt(clean_cpf, public._vetcare_cpf_key()),
    phone=nullif(trim(p_phone),''), email=nullif(trim(p_email),'')
  where id=p_id and user_id=auth.uid();
  if not found then raise exception 'TUTOR_NOT_FOUND'; end if;
end;
$$;
grant execute on function public.update_tutor(uuid,text,text,text,text) to authenticated;

-- VIEW: não exponha cpf_encrypted diretamente ao cliente. O app usa somente list_tutors().
revoke all on public.tutors from anon;
-- O navegador pode ler apenas os campos não sensíveis da tabela tutor.
-- O CPF só é disponibilizado pela função list_tutors().
revoke select, update on public.tutors from authenticated;
grant select (id, name) on public.tutors to authenticated;
grant update (name, phone, email) on public.tutors to authenticated;
grant delete on public.tutors to authenticated;
grant select, insert, update, delete on public.pets to authenticated;
grant select, insert, update, delete on public.appointments to authenticated;

-- DADOS DE TESTE: depois de criar a conta no VetCare, substitua o UUID abaixo
-- pelo ID do usuário em Authentication > Users. Execute este bloco uma vez.
-- Os CPFs abaixo são fictícios e destinados exclusivamente a testes.
/*
do $seed$
declare
  v_user uuid := 'COLE_AQUI_O_UUID_DO_USUARIO'::uuid;
  t1 uuid; t2 uuid; t3 uuid;
  p1 uuid; p2 uuid; p3 uuid;
  k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name='vetcare_cpf_key' limit 1;
  if k is null then raise exception 'Configure a chave vetcare_cpf_key antes de inserir dados.'; end if;

  insert into public.tutors(user_id,name,cpf_encrypted,phone,email)
  values
    (v_user,'Mariana Oliveira',extensions.pgp_sym_encrypt('11111111111',k),'(11) 98888-1111','mariana@email.com'),
    (v_user,'Rafael Santos',extensions.pgp_sym_encrypt('22222222222',k),'(11) 97777-2222','rafael@email.com'),
    (v_user,'Camila Ferreira',extensions.pgp_sym_encrypt('33333333333',k),'(11) 96666-3333','camila@email.com')
  ;

  select id into t1 from public.tutors where user_id=v_user and name='Mariana Oliveira' order by created_at desc limit 1;
  select id into t2 from public.tutors where user_id=v_user and name='Rafael Santos' order by created_at desc limit 1;
  select id into t3 from public.tutors where user_id=v_user and name='Camila Ferreira' order by created_at desc limit 1;

  insert into public.pets(user_id,tutor_id,name,species,breed,sex,birth_date)
  values
    (v_user,t1,'Luna','Cão','Golden Retriever','Fêmea','2021-03-12'),
    (v_user,t2,'Mingau','Gato','SRD','Macho','2022-07-08'),
    (v_user,t3,'Thor','Cão','Shih-tzu','Macho','2020-11-20')
  returning id into p1;

  select id into p1 from public.pets where user_id=v_user and name='Luna' order by created_at desc limit 1;
  select id into p2 from public.pets where user_id=v_user and name='Mingau' order by created_at desc limit 1;
  select id into p3 from public.pets where user_id=v_user and name='Thor' order by created_at desc limit 1;

  insert into public.appointments(user_id,tutor_id,pet_id,title,appointment_date,appointment_time,status,notes)
  values
    (v_user,t1,p1,'Consulta de rotina',current_date + 1,'09:00','Agendado','Avaliação geral'),
    (v_user,t2,p2,'Vacinação',current_date + 2,'10:30','Agendado','Reforço vacinal'),
    (v_user,t3,p3,'Retorno',current_date + 3,'14:00','Agendado','Acompanhamento');
end;
$seed$;
*/
