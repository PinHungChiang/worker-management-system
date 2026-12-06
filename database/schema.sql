-- WMS Phase 2 schema. Run once in a dedicated Supabase project.
-- Team WMS | 2026-12-03. Stores employee directory and confidential HR details separately.
-- Identity comes from Supabase Auth; membership is provisioned by the database owner.
-- Policies restrict workers by team and prevent managers from reading pay/contact data.
-- The transactional function writes both tables together; inactive records remain retained.
begin;
create table public.wms_memberships (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null check (role in ('hr','manager')),
 team text not null check (length(trim(team)) > 0)
);
create table public.wms_workers (
 id uuid primary key default gen_random_uuid(),
 full_name text not null check (length(trim(full_name)) between 1 and 100),
 job_title text not null check (length(trim(job_title)) between 1 and 100),
 work_email text not null unique check (length(work_email) <= 254 and position('@' in work_email)>1),
 team text not null check (length(trim(team)) between 1 and 100),
 active boolean not null default true
);
create table public.wms_private (
 worker_id uuid primary key references public.wms_workers(id) on delete cascade,
 phone text not null default '' check (length(phone)<=40),
 hourly_pay numeric(10,2) not null check (hourly_pay>=0 and hourly_pay<=10000)
);
create index wms_workers_team_active on public.wms_workers(team,active,full_name,id);
create index wms_workers_name on public.wms_workers(full_name,id);
alter table public.wms_memberships enable row level security;
alter table public.wms_workers enable row level security;
alter table public.wms_private enable row level security;
revoke all on public.wms_memberships,public.wms_workers,public.wms_private from anon,authenticated;
grant select on public.wms_memberships to authenticated;
grant select,insert,update on public.wms_workers,public.wms_private to authenticated;
create policy wms_own_membership on public.wms_memberships for select to authenticated using (user_id=(select auth.uid()));
create policy wms_directory_read on public.wms_workers for select to authenticated using (exists(select 1 from public.wms_memberships m where m.user_id=(select auth.uid()) and (m.role='hr' or (m.role='manager' and m.team=wms_workers.team and wms_workers.active))));
create policy wms_worker_insert on public.wms_workers for insert to authenticated with check (exists(select 1 from public.wms_memberships m where m.user_id=(select auth.uid()) and m.role='hr'));
create policy wms_worker_update on public.wms_workers for update to authenticated using (exists(select 1 from public.wms_memberships m where m.user_id=(select auth.uid()) and m.role='hr')) with check (exists(select 1 from public.wms_memberships m where m.user_id=(select auth.uid()) and m.role='hr'));
create policy wms_private_read on public.wms_private for select to authenticated using (exists(select 1 from public.wms_memberships m where m.user_id=(select auth.uid()) and m.role='hr'));
create policy wms_private_insert on public.wms_private for insert to authenticated with check (exists(select 1 from public.wms_memberships m where m.user_id=(select auth.uid()) and m.role='hr'));
create policy wms_private_update on public.wms_private for update to authenticated using (exists(select 1 from public.wms_memberships m where m.user_id=(select auth.uid()) and m.role='hr')) with check (exists(select 1 from public.wms_memberships m where m.user_id=(select auth.uid()) and m.role='hr'));
create function public.wms_save_worker(p_id uuid,p_name text,p_title text,p_email text,p_team text,p_phone text,p_pay numeric)
returns uuid language plpgsql security invoker set search_path='' as $$
declare result_id uuid;
begin
 if not exists(select 1 from public.wms_memberships where user_id=(select auth.uid()) and role='hr') then raise exception 'HR access required' using errcode='42501'; end if;
 if p_id is null then
  insert into public.wms_workers(full_name,job_title,work_email,team) values(p_name,p_title,lower(p_email),p_team) returning id into result_id;
 else
  update public.wms_workers set full_name=p_name,job_title=p_title,work_email=lower(p_email),team=p_team where id=p_id returning id into result_id;
  if result_id is null then raise exception 'Worker not found'; end if;
 end if;
 insert into public.wms_private(worker_id,phone,hourly_pay) values(result_id,p_phone,p_pay) on conflict(worker_id) do update set phone=excluded.phone,hourly_pay=excluded.hourly_pay;
 return result_id;
end; $$;
revoke all on function public.wms_save_worker(uuid,text,text,text,text,text,numeric) from public,anon;
grant execute on function public.wms_save_worker(uuid,text,text,text,text,text,numeric) to authenticated;
commit;
-- After real team users sign up and confirm email, a database owner provisions access:
-- insert into public.wms_memberships(user_id,role,team) select id,'hr','HR' from auth.users where email='ACTUAL_HR_EMAIL';
-- insert into public.wms_memberships(user_id,role,team) select id,'manager','Sales' from auth.users where email='ACTUAL_MANAGER_EMAIL';
-- Do not grant public registration a role automatically. No real employee data in testing.
