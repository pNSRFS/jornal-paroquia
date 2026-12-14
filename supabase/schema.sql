-- Schema completo do Jornal Paroquial.
-- Execute no SQL Editor do Supabase. Pode rodar de novo sem problema (usa "if not exists").
create extension if not exists pgcrypto;

-- ============ TABELAS ============
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'Avisos',
  body text not null,
  image_url text,
  external_url text,
  contact text,
  published boolean not null default true,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.posts add column if not exists contact text;

create table if not exists public.site_settings (
  id integer primary key check (id = 1),
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.site_settings(id,value) values (1,'{}'::jsonb) on conflict (id) do nothing;

create table if not exists public.cantina_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price numeric(8,2) not null default 0,
  category text not null default 'Salgados',
  note text,
  image_url text,
  created_at timestamptz not null default now()
);
alter table public.cantina_items add column if not exists note text;
alter table public.cantina_items add column if not exists popular boolean not null default false;

create table if not exists public.festa_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price numeric(8,2),
  note text,
  category text not null default 'Alimentos',
  image_url text,
  created_at timestamptz not null default now()
);

-- ============ QUEM PODE PUBLICAR ============
-- Hoje: qualquer pessoa que entrou com login no painel.
-- Por isso o cadastro público de usuários precisa ficar DESLIGADO no Supabase
-- (Authentication > Sign In / Providers > "Allow new users to sign up" desligado).
-- Para voltar a exigir a tabela "admins", troque o corpo da função por:
--   select exists(select 1 from public.admins where user_id = auth.uid());
create or replace function public.is_parish_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select auth.uid() is not null; $$;

-- ============ SEGURANÇA (RLS) ============
alter table public.admins enable row level security;
alter table public.posts enable row level security;
alter table public.site_settings enable row level security;
alter table public.cantina_items enable row level security;
alter table public.festa_items enable row level security;

drop policy if exists "admins read own row" on public.admins;
create policy "admins read own row" on public.admins for select to authenticated using (user_id=auth.uid());

drop policy if exists "public reads published posts" on public.posts;
create policy "public reads published posts" on public.posts for select to anon, authenticated using (published=true or public.is_parish_admin());
drop policy if exists "admins insert posts" on public.posts;
create policy "admins insert posts" on public.posts for insert to authenticated with check (public.is_parish_admin());
drop policy if exists "admins update posts" on public.posts;
create policy "admins update posts" on public.posts for update to authenticated using (public.is_parish_admin()) with check (public.is_parish_admin());
drop policy if exists "admins delete posts" on public.posts;
create policy "admins delete posts" on public.posts for delete to authenticated using (public.is_parish_admin());

drop policy if exists "public reads settings" on public.site_settings;
create policy "public reads settings" on public.site_settings for select to anon, authenticated using (true);
drop policy if exists "admins update settings" on public.site_settings;
create policy "admins update settings" on public.site_settings for all to authenticated using (public.is_parish_admin()) with check (public.is_parish_admin());

drop policy if exists "public reads cantina" on public.cantina_items;
create policy "public reads cantina" on public.cantina_items for select to anon, authenticated using (true);
drop policy if exists "admins insert cantina" on public.cantina_items;
create policy "admins insert cantina" on public.cantina_items for insert to authenticated with check (public.is_parish_admin());
drop policy if exists "admins update cantina" on public.cantina_items;
create policy "admins update cantina" on public.cantina_items for update to authenticated using (public.is_parish_admin()) with check (public.is_parish_admin());
drop policy if exists "admins delete cantina" on public.cantina_items;
create policy "admins delete cantina" on public.cantina_items for delete to authenticated using (public.is_parish_admin());

drop policy if exists "public reads festa" on public.festa_items;
create policy "public reads festa" on public.festa_items for select to anon, authenticated using (true);
drop policy if exists "admins insert festa" on public.festa_items;
create policy "admins insert festa" on public.festa_items for insert to authenticated with check (public.is_parish_admin());
drop policy if exists "admins update festa" on public.festa_items;
create policy "admins update festa" on public.festa_items for update to authenticated using (public.is_parish_admin()) with check (public.is_parish_admin());
drop policy if exists "admins delete festa" on public.festa_items;
create policy "admins delete festa" on public.festa_items for delete to authenticated using (public.is_parish_admin());

-- ============ PERMISSÕES DE ACESSO ============
grant usage on schema public to anon, authenticated, service_role;
grant select on public.posts, public.site_settings, public.cantina_items, public.festa_items to anon;
grant select, insert, update, delete on public.posts, public.cantina_items, public.festa_items to authenticated;
grant select, insert, update on public.site_settings to authenticated;
grant select on public.admins to authenticated;
grant all on public.admins, public.posts, public.site_settings, public.cantina_items, public.festa_items to service_role;

-- ============ FOTOS E VÍDEOS ============
-- Aceita imagem e vídeo, até 50 MB por arquivo.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('parish-images','parish-images',true,52428800,array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public read parish images" on storage.objects;
create policy "public read parish images" on storage.objects for select to anon,authenticated using (bucket_id='parish-images');
drop policy if exists "admins upload parish images" on storage.objects;
create policy "admins upload parish images" on storage.objects for insert to authenticated with check (bucket_id='parish-images' and public.is_parish_admin());
drop policy if exists "admins update parish images" on storage.objects;
create policy "admins update parish images" on storage.objects for update to authenticated using (bucket_id='parish-images' and public.is_parish_admin()) with check (bucket_id='parish-images' and public.is_parish_admin());
drop policy if exists "admins delete parish images" on storage.objects;
create policy "admins delete parish images" on storage.objects for delete to authenticated using (bucket_id='parish-images' and public.is_parish_admin());

-- ============ PRIMEIRO USUÁRIO ============
-- 1) Crie o usuário em Authentication > Users > Add user (marque "Auto Confirm User").
-- 2) Os próximos administradores são criados pela aba "Administradores" do painel
--    (função smart-task). Não precisa mais inserir na tabela admins na mão.
