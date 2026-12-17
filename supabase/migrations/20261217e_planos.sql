-- Hojas del arquitecto. Los archivos van cifrados en planos/*.bin; la clave solo la lee quien tiene acceso a la app.
create table if not exists public.planos (
  id text primary key, orden int not null, grupo text not null, titulo text not null, nota text, ver text references public.planos(id),
  inicial boolean not null default false, version int not null default 1, clave text not null);
alter table public.planos enable row level security;
drop policy if exists "miembros ven" on public.planos;
create policy "miembros ven" on public.planos for select to authenticated using ((select es_miembro()));
revoke all on public.planos from anon;
grant select on public.planos to authenticated;
