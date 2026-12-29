-- ============================================================
-- AI Factory — Supabase schema (reference design)
-- Run in the SHARED Supabase project's SQL Editor (the same project
-- one-hour uses: project ref taphfeomonjclepseerx). Safe to re-run;
-- every statement is additive and idempotent.
-- Design conventions borrowed from the one-hour project:
-- idempotent DDL, RLS owner-scoped, Realtime publication with
-- replica identity full, server-side SECURITY DEFINER helpers.
-- ============================================================

-- ── Tasks: one user goal = one row ──────────────────────────────────────────

create table if not exists public.factory_tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 2000),
  status text not null default 'draft'
    check (status in ('draft', 'running', 'review', 'done', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.factory_tasks replica identity full;
create index if not exists factory_tasks_owner_recent
  on public.factory_tasks (owner_id, created_at desc);
create index if not exists factory_tasks_status on public.factory_tasks (status);
alter table public.factory_tasks enable row level security;

drop policy if exists "owners may read their tasks" on public.factory_tasks;
create policy "owners may read their tasks"
  on public.factory_tasks for select using (auth.uid() = owner_id);
drop policy if exists "owners may create their tasks" on public.factory_tasks;
create policy "owners may create their tasks"
  on public.factory_tasks for insert with check (auth.uid() = owner_id);
drop policy if exists "owners may update their tasks" on public.factory_tasks;
create policy "owners may update their tasks"
  on public.factory_tasks for update using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
drop policy if exists "owners may delete their tasks" on public.factory_tasks;
create policy "owners may delete their tasks"
  on public.factory_tasks for delete using (auth.uid() = owner_id);

-- ── Steps: decomposed work, each routed to a production line ────────────────

create table if not exists public.factory_steps (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.factory_tasks (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  detail text not null default '',
  pipeline text not null
    check (pipeline in ('game', 'video', 'comic', 'engine', 'general')),
  status text not null default 'pending'
    check (status in ('pending', 'running', 'done', 'failed')),
  approved boolean not null default false,
  result jsonb,
  attempt int not null default 0,
  max_attempts int not null default 3,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.factory_steps replica identity full;
create index if not exists factory_steps_task on public.factory_steps (task_id, position);
create index if not exists factory_steps_status on public.factory_steps (status);
alter table public.factory_steps enable row level security;

drop policy if exists "owners may read their steps" on public.factory_steps;
create policy "owners may read their steps"
  on public.factory_steps for select using (auth.uid() = owner_id);
drop policy if exists "owners may create their steps" on public.factory_steps;
create policy "owners may create their steps"
  on public.factory_steps for insert with check (auth.uid() = owner_id);
drop policy if exists "owners may update their steps" on public.factory_steps;
create policy "owners may update their steps"
  on public.factory_steps for update using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
drop policy if exists "owners may delete their steps" on public.factory_steps;
create policy "owners may delete their steps"
  on public.factory_steps for delete using (auth.uid() = owner_id);

-- ── Workflow runs: queue + execution journal (one attempt per row) ──────────

create table if not exists public.workflow_runs (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.factory_tasks (id) on delete cascade,
  step_id uuid not null references public.factory_steps (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  workflow_id text not null check (char_length(workflow_id) between 1 and 120),
  engine text not null default 'comfyui'
    check (engine in ('comfyui', 'mcp', 'local', 'other')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  input jsonb not null default '{}'::jsonb,
  output jsonb,
  error text,
  attempt int not null default 1,
  idempotency_key text,
  queued_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  version int not null default 0,
  unique (step_id, attempt)
);
alter table public.workflow_runs replica identity full;
create index if not exists workflow_runs_queue on public.workflow_runs (status, queued_at);
create index if not exists workflow_runs_step on public.workflow_runs (step_id);
create index if not exists workflow_runs_idempotency
  on public.workflow_runs (owner_id, idempotency_key);
alter table public.workflow_runs enable row level security;

drop policy if exists "owners may read their runs" on public.workflow_runs;
create policy "owners may read their runs"
  on public.workflow_runs for select using (auth.uid() = owner_id);
drop policy if exists "owners may create their runs" on public.workflow_runs;
create policy "owners may create their runs"
  on public.workflow_runs for insert with check (auth.uid() = owner_id);
drop policy if exists "owners may cancel their queued runs" on public.workflow_runs;
create policy "owners may cancel their queued runs"
  on public.workflow_runs for update using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
revoke delete on public.workflow_runs from authenticated; -- runs are an audit log

-- Retry a failed run by appending a new queued row (never mutate history).
create or replace function public.retry_failed_run(p_run_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare src public.workflow_runs; new_id uuid;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  select * into src from public.workflow_runs where id = p_run_id and owner_id = auth.uid();
  if not found or src.status <> 'failed' then raise exception 'run not retryable'; end if;
  if src.attempt >= (select max_attempts from public.factory_steps where id = src.step_id) then
    raise exception 'max attempts reached';
  end if;
  if exists (select 1 from public.workflow_runs
             where step_id = src.step_id and attempt = src.attempt + 1) then
    return null; -- already retried (idempotent)
  end if;
  insert into public.workflow_runs
    (task_id, step_id, owner_id, workflow_id, engine, input, attempt, idempotency_key)
  values
    (src.task_id, src.step_id, src.owner_id, src.workflow_id, src.engine,
     src.input, src.attempt + 1, src.idempotency_key)
  returning id into new_id;
  return new_id;
end; $$;

revoke all on function public.retry_failed_run(uuid) from public, anon;
grant execute on function public.retry_failed_run(uuid) to authenticated;

-- ── Assets: unified library with versions and QA ────────────────────────────

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid references public.factory_tasks (id) on delete set null,
  step_id uuid references public.factory_steps (id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  kind text not null check (kind in ('image', 'sprite', 'video', 'audio', 'comic', 'other')),
  uri text not null,
  mime_type text,
  metadata jsonb not null default '{}'::jsonb,
  qa_status text not null default 'pending'
    check (qa_status in ('pending', 'approved', 'rejected')),
  version int not null default 1,
  created_at timestamptz not null default now()
);
alter table public.assets replica identity full;
create index if not exists assets_owner_recent on public.assets (owner_id, created_at desc);
create index if not exists assets_task on public.assets (task_id);
create index if not exists assets_kind on public.assets (kind);
alter table public.assets enable row level security;

drop policy if exists "owners may read their assets" on public.assets;
create policy "owners may read their assets"
  on public.assets for select using (auth.uid() = owner_id);
drop policy if exists "owners may create their assets" on public.assets;
create policy "owners may create their assets"
  on public.assets for insert with check (auth.uid() = owner_id);
drop policy if exists "owners may update their assets" on public.assets;
create policy "owners may update their assets"
  on public.assets for update using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
drop policy if exists "owners may delete their assets" on public.assets;
create policy "owners may delete their assets"
  on public.assets for delete using (auth.uid() = owner_id);

create table if not exists public.asset_versions (
  asset_id uuid not null references public.assets (id) on delete cascade,
  version int not null check (version > 0),
  uri text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (asset_id, version)
);
alter table public.asset_versions enable row level security;
drop policy if exists "owners may read their asset versions" on public.asset_versions;
create policy "owners may read their asset versions"
  on public.asset_versions for select using (
    exists (select 1 from public.assets a
            where a.id = asset_id and a.owner_id = auth.uid())
  );
revoke insert, update, delete on public.asset_versions from anon, authenticated;
-- Version writes go through a SECURITY DEFINER function (to be added with the
-- Storage adapter); no direct client writes.

-- ── Realtime: stream task/step/run/asset state to the UI ─────────────────────

do $$
begin
  alter publication supabase_realtime add table public.factory_tasks;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.factory_steps;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.workflow_runs;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.assets;
exception when duplicate_object then null; end $$;

grant select, insert, update, delete on public.factory_tasks,
  public.factory_steps, public.assets to authenticated;
grant select, insert, update on public.workflow_runs to authenticated;
revoke all on public.factory_tasks, public.factory_steps,
  public.workflow_runs, public.assets, public.asset_versions from anon;

-- ── Comic plaza: published comics on the SHARED Supabase project ────────────
-- This app shares ONE Supabase project with the sibling `one-hour` repo
-- (same auth.users pool, same `profiles` table for author faces). These
-- tables are purely additive: no name collisions with one-hour's tables,
-- and deliberately NO expires_at column, so one-hour's 1-hour pg_cron
-- purge can never delete a published comic. Drafts never reach these
-- tables; only finished plaza pages are copied here on publish.

create table if not exists public.comic_projects (
  id uuid primary key, -- reuses the client ComicProject.id (already a uuid)
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  outline text not null default '',
  style text,
  visibility text not null default 'private'
    check (visibility in ('private', 'public')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.comic_projects replica identity full;
create index if not exists comic_projects_public_recent
  on public.comic_projects (published_at desc) where visibility = 'public';
alter table public.comic_projects enable row level security;

drop policy if exists "published comics and own comics are readable"
  on public.comic_projects;
create policy "published comics and own comics are readable"
  on public.comic_projects for select
  using (auth.uid() = owner_id or visibility = 'public');
drop policy if exists "owners may create their comics" on public.comic_projects;
create policy "owners may create their comics"
  on public.comic_projects for insert with check (auth.uid() = owner_id);
drop policy if exists "owners may update their comics" on public.comic_projects;
create policy "owners may update their comics"
  on public.comic_projects for update using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
drop policy if exists "owners may delete their comics" on public.comic_projects;
create policy "owners may delete their comics"
  on public.comic_projects for delete using (auth.uid() = owner_id);

create table if not exists public.comic_pages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.comic_projects (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  page_index int not null check (page_index > 0),
  -- Null until the finished image is published: an approved story is uploaded
  -- the moment it passes review, often before any image exists for the page.
  image_path text, -- comic-pages bucket object: {owner}/{project}/{index}.jpg
  thumb_path text,
  -- Approved 本页故事 for this page; absent when the author skipped the story.
  -- The plaza's 小说 section stitches story_text across pages into one novel.
  story_text text check (story_text is null or char_length(story_text) <= 20000),
  story_source text check (story_source is null
    or story_source in ('author', 'community')),
  -- Generation provenance shown in the plaza reader: the exact prompts and
  -- workflow (model) that produced this page's image. Null on pages
  -- published before these columns existed, or adopted community pages.
  prompt_text text check (prompt_text is null or char_length(prompt_text) <= 8000),
  negative_prompt text check (negative_prompt is null or char_length(negative_prompt) <= 4000),
  workflow_name text check (workflow_name is null or char_length(workflow_name) <= 200),
  created_at timestamptz not null default now(),
  unique (project_id, page_index)
);
-- Existing deployments: add the novel column / relax the image column in place.
alter table public.comic_pages add column if not exists story_text text
  check (story_text is null or char_length(story_text) <= 20000);
alter table public.comic_pages add column if not exists story_source text
  check (story_source is null or story_source in ('author', 'community'));
alter table public.comic_pages add column if not exists prompt_text text
  check (prompt_text is null or char_length(prompt_text) <= 8000);
alter table public.comic_pages add column if not exists negative_prompt text
  check (negative_prompt is null or char_length(negative_prompt) <= 4000);
alter table public.comic_pages add column if not exists workflow_name text
  check (workflow_name is null or char_length(workflow_name) <= 200);
alter table public.comic_pages alter column image_path drop not null;
alter table public.comic_pages replica identity full;
create index if not exists comic_pages_project_order
  on public.comic_pages (project_id, page_index);
alter table public.comic_pages enable row level security;

drop policy if exists "published pages and own pages are readable"
  on public.comic_pages;
create policy "published pages and own pages are readable"
  on public.comic_pages for select using (
    auth.uid() = owner_id
    or exists (select 1 from public.comic_projects p
               where p.id = project_id and p.visibility = 'public')
  );
drop policy if exists "owners may create their pages" on public.comic_pages;
create policy "owners may create their pages"
  on public.comic_pages for insert with check (auth.uid() = owner_id);
drop policy if exists "owners may update their pages" on public.comic_pages;
create policy "owners may update their pages"
  on public.comic_pages for update using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
drop policy if exists "owners may delete their pages" on public.comic_pages;
create policy "owners may delete their pages"
  on public.comic_pages for delete using (auth.uid() = owner_id);

-- The public plaza is browsable before any sign-in; writes stay owner-only.
grant select on public.comic_projects, public.comic_pages to anon;
grant select, insert, update, delete on public.comic_projects,
  public.comic_pages to authenticated;

-- ── Community补写 (fill-ins for pages whose author skipped the story) ──────
-- A reader submits a story for a blank page; other readers vote (one vote per
-- user). At FILLIN_ADOPT_THRESHOLD votes try_adopt_fillin() promotes the text
-- into comic_pages.story_text ('community') and closes the other submissions.
create table if not exists public.comic_page_fillins (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.comic_projects (id) on delete cascade,
  page_index int not null check (page_index > 0),
  author_id uuid not null references auth.users (id) on delete cascade,
  author_name text check (author_name is null or char_length(author_name) <= 40),
  text text not null check (char_length(text) between 1 and 20000),
  status text not null default 'pending'
    check (status in ('pending', 'adopted', 'closed')),
  created_at timestamptz not null default now(),
  adopted_at timestamptz
);
create index if not exists comic_page_fillins_page_order
  on public.comic_page_fillins (project_id, page_index, created_at);
alter table public.comic_page_fillins replica identity full;
alter table public.comic_page_fillins enable row level security;

drop policy if exists "fill-ins readable on public comics and own" on public.comic_page_fillins;
create policy "fill-ins readable on public comics and own"
  on public.comic_page_fillins for select using (
    auth.uid() = author_id
    or exists (select 1 from public.comic_projects p
               where p.id = project_id and p.visibility = 'public')
  );
drop policy if exists "signed-in users may fill in public comics" on public.comic_page_fillins;
create policy "signed-in users may fill in public comics"
  on public.comic_page_fillins for insert with check (
    auth.uid() = author_id
    and exists (select 1 from public.comic_projects p
                where p.id = project_id and p.visibility = 'public')
  );
drop policy if exists "authors may edit own fill-ins" on public.comic_page_fillins;
create policy "authors may edit own fill-ins"
  on public.comic_page_fillins for update using (auth.uid() = author_id)
  with check (auth.uid() = author_id);
drop policy if exists "authors may delete own fill-ins" on public.comic_page_fillins;
create policy "authors may delete own fill-ins"
  on public.comic_page_fillins for delete using (auth.uid() = author_id);

create table if not exists public.comic_fillin_votes (
  fillin_id uuid not null references public.comic_page_fillins (id) on delete cascade,
  voter_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (fillin_id, voter_id)
);
alter table public.comic_fillin_votes replica identity full;
alter table public.comic_fillin_votes enable row level security;

drop policy if exists "votes readable on public comics and own" on public.comic_fillin_votes;
create policy "votes readable on public comics and own"
  on public.comic_fillin_votes for select using (
    auth.uid() = voter_id
    or exists (select 1 from public.comic_page_fillins f
               join public.comic_projects p on p.id = f.project_id
               where f.id = fillin_id and p.visibility = 'public')
  );
drop policy if exists "one pending vote per user, never on own fill-in" on public.comic_fillin_votes;
create policy "one pending vote per user, never on own fill-in"
  on public.comic_fillin_votes for insert with check (
    auth.uid() = voter_id
    and exists (select 1 from public.comic_page_fillins f
                join public.comic_projects p on p.id = f.project_id
                where f.id = fillin_id and f.status = 'pending'
                  and f.author_id <> auth.uid() and p.visibility = 'public')
  );
drop policy if exists "voters may withdraw pending votes" on public.comic_fillin_votes;
create policy "voters may withdraw pending votes"
  on public.comic_fillin_votes for delete using (
    auth.uid() = voter_id
    and exists (select 1 from public.comic_page_fillins f
                where f.id = fillin_id and f.status = 'pending')
  );

grant select on public.comic_page_fillins, public.comic_fillin_votes to anon;
grant select, insert, update, delete on public.comic_page_fillins to authenticated;
grant select, insert, delete on public.comic_fillin_votes to authenticated;

-- Promote a fill-in into the page's official story once it reaches the vote
-- threshold (keep in sync with FILLIN_ADOPT_THRESHOLD in lib/comicFillins.ts).
-- SECURITY DEFINER because voters are not the comic owner: only this function
-- may write a community story into comic_pages.
create or replace function public.try_adopt_fillin(p_fillin_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fillin public.comic_page_fillins%rowtype;
  v_votes int;
  v_threshold constant int := 3;
begin
  select * into v_fillin from public.comic_page_fillins where id = p_fillin_id;
  if not found or v_fillin.status <> 'pending' then return false; end if;
  select count(*) into v_votes from public.comic_fillin_votes
    where fillin_id = p_fillin_id;
  if v_votes < v_threshold then return false; end if;
  update public.comic_pages
    set story_text = v_fillin.text, story_source = 'community'
    where project_id = v_fillin.project_id and page_index = v_fillin.page_index
      and (story_text is null or story_text = '');
  if found then
    update public.comic_page_fillins
      set status = 'adopted', adopted_at = now() where id = v_fillin.id;
    update public.comic_page_fillins
      set status = 'closed'
      where project_id = v_fillin.project_id and page_index = v_fillin.page_index
        and status = 'pending';
    return true;
  end if;
  -- The page already has an official story (author or another winner).
  update public.comic_page_fillins set status = 'closed' where id = v_fillin.id;
  return false;
end $$;
revoke all on function public.try_adopt_fillin(uuid) from public;
grant execute on function public.try_adopt_fillin(uuid) to authenticated;

-- ── Community page submissions （续写新页） ───────────────────────────────────
-- A reader creates a new page for someone else's comic in the creator flow and
-- submits it here instead of publishing. It joins the comic only once BOTH
-- conditions hold (either order): PAGE_SUBMISSION_ADOPT_THRESHOLD votes and
-- the original author's approval. Adoption appends the page as the next
-- page_index; other pending submissions stay in the queue for later pages.
create table if not exists public.comic_page_submissions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.comic_projects (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  author_name text check (author_name is null or char_length(author_name) <= 40),
  image_path text not null, -- comic-pages bucket: {author}/contributions/{project}/{id}.jpg
  thumb_path text,
  story_text text check (story_text is null or char_length(story_text) <= 20000),
  status text not null default 'pending'
    check (status in ('pending', 'adopted', 'rejected')),
  author_approved_at timestamptz,
  adopted_page_index int,
  created_at timestamptz not null default now()
);
create index if not exists comic_page_submissions_project_order
  on public.comic_page_submissions (project_id, created_at);
alter table public.comic_page_submissions replica identity full;
alter table public.comic_page_submissions enable row level security;

drop policy if exists "page submissions readable on public comics and own" on public.comic_page_submissions;
create policy "page submissions readable on public comics and own"
  on public.comic_page_submissions for select using (
    auth.uid() = author_id
    or exists (select 1 from public.comic_projects p
               where p.id = project_id and p.visibility = 'public')
  );
drop policy if exists "signed-in users may contribute pages to public comics" on public.comic_page_submissions;
create policy "signed-in users may contribute pages to public comics"
  on public.comic_page_submissions for insert with check (
    auth.uid() = author_id
    and exists (select 1 from public.comic_projects p
                where p.id = project_id and p.visibility = 'public'
                  and p.owner_id <> auth.uid())
  );
drop policy if exists "authors may withdraw own pending page submissions" on public.comic_page_submissions;
create policy "authors may withdraw own pending page submissions"
  on public.comic_page_submissions for delete using (
    auth.uid() = author_id and status = 'pending'
  );
-- No direct UPDATE policy: approval / rejection / adoption go through the
-- SECURITY DEFINER RPCs below, so clients cannot forge the author's approval.

create table if not exists public.comic_page_submission_votes (
  submission_id uuid not null references public.comic_page_submissions (id) on delete cascade,
  voter_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (submission_id, voter_id)
);
alter table public.comic_page_submission_votes replica identity full;
alter table public.comic_page_submission_votes enable row level security;

drop policy if exists "page submission votes readable on public comics and own" on public.comic_page_submission_votes;
create policy "page submission votes readable on public comics and own"
  on public.comic_page_submission_votes for select using (
    auth.uid() = voter_id
    or exists (select 1 from public.comic_page_submissions s
               join public.comic_projects p on p.id = s.project_id
               where s.id = submission_id and p.visibility = 'public')
  );
drop policy if exists "one pending vote per user, never on own submission" on public.comic_page_submission_votes;
create policy "one pending vote per user, never on own submission"
  on public.comic_page_submission_votes for insert with check (
    auth.uid() = voter_id
    and exists (select 1 from public.comic_page_submissions s
                join public.comic_projects p on p.id = s.project_id
                where s.id = submission_id and s.status = 'pending'
                  and s.author_id <> auth.uid() and p.visibility = 'public')
  );
drop policy if exists "voters may withdraw pending page votes" on public.comic_page_submission_votes;
create policy "voters may withdraw pending page votes"
  on public.comic_page_submission_votes for delete using (
    auth.uid() = voter_id
    and exists (select 1 from public.comic_page_submissions s
                where s.id = submission_id and s.status = 'pending')
  );

grant select on public.comic_page_submissions, public.comic_page_submission_votes to anon;
grant select, insert, delete on public.comic_page_submissions to authenticated;
grant select, insert, delete on public.comic_page_submission_votes to authenticated;

-- 素材包任务 (page reference-pack posters) was prototyped and then removed:
-- drop the table on any deployment that already created it, along with its
-- policies, indexes and grants. Safe to re-run on fresh databases.
drop table if exists public.comic_page_tasks cascade;

-- Append the submission as the comic's next page once votes + approval hold.
-- SECURITY DEFINER because voters/contributors are not the comic owner: only
-- this function may write a community page into comic_pages.
create or replace function public.try_adopt_page_submission(p_submission_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub public.comic_page_submissions%rowtype;
  v_votes int;
  v_threshold constant int := 3; -- keep in sync with PAGE_SUBMISSION_ADOPT_THRESHOLD in lib/comicPageSubmissions.ts
  v_next int;
begin
  select * into v_sub from public.comic_page_submissions where id = p_submission_id;
  if not found or v_sub.status <> 'pending' or v_sub.author_approved_at is null then
    return false;
  end if;
  -- Serialize adoptions per comic so two pages landing together never
  -- compute the same next page_index.
  perform 1 from public.comic_projects where id = v_sub.project_id for update;
  select count(*) into v_votes from public.comic_page_submission_votes
    where submission_id = p_submission_id;
  if v_votes < v_threshold then return false; end if;
  select coalesce(max(page_index), 0) + 1 into v_next
    from public.comic_pages where project_id = v_sub.project_id;
  insert into public.comic_pages
    (project_id, owner_id, page_index, image_path, thumb_path, story_text, story_source)
  values
    (v_sub.project_id, v_sub.author_id, v_next, v_sub.image_path, v_sub.thumb_path,
     v_sub.story_text,
     case when v_sub.story_text is null or v_sub.story_text = '' then null
          else 'community' end);
  update public.comic_page_submissions
    set status = 'adopted', adopted_page_index = v_next
    where id = p_submission_id;
  return true;
end; $$;
revoke all on function public.try_adopt_page_submission(uuid) from public;
grant execute on function public.try_adopt_page_submission(uuid) to authenticated;

-- The original author approves; adoption follows immediately if votes already
-- reached the threshold (otherwise the vote that reaches it adopts later).
create or replace function public.approve_page_submission(p_submission_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_id uuid;
begin
  select s.project_id into v_project_id
    from public.comic_page_submissions s
    join public.comic_projects p on p.id = s.project_id
    where s.id = p_submission_id and p.owner_id = auth.uid() and s.status = 'pending';
  if not found then return false; end if;
  update public.comic_page_submissions
    set author_approved_at = coalesce(author_approved_at, now())
    where id = p_submission_id;
  return public.try_adopt_page_submission(p_submission_id);
end; $$;
revoke all on function public.approve_page_submission(uuid) from public;
grant execute on function public.approve_page_submission(uuid) to authenticated;

create or replace function public.reject_page_submission(p_submission_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.comic_page_submissions s
    set status = 'rejected'
    from public.comic_projects p
    where s.id = p_submission_id and p.id = s.project_id
      and p.owner_id = auth.uid() and s.status = 'pending';
  return found;
end; $$;
revoke all on function public.reject_page_submission(uuid) from public;
grant execute on function public.reject_page_submission(uuid) to authenticated;

-- ── Comic image bucket ───────────────────────────────────────────────────────
-- Separate from one-hour's `chat-images` bucket ON PURPOSE: its
-- purge-chat-images Edge Function sweeps that bucket for orphaned photos
-- and would delete comic pages. Writes land under the caller's uid folder.

insert into storage.buckets (id, name, public)
values ('comic-pages', 'comic-pages', true)
on conflict (id) do nothing;

drop policy if exists "comic pages are publicly readable" on storage.objects;
create policy "comic pages are publicly readable"
  on storage.objects for select using (bucket_id = 'comic-pages');

drop policy if exists "comic pages are writable by their owner folder"
  on storage.objects;
create policy "comic pages are writable by their owner folder"
  on storage.objects for insert with check (
    bucket_id = 'comic-pages'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "comic pages are updatable by their owner folder"
  on storage.objects;
create policy "comic pages are updatable by their owner folder"
  on storage.objects for update using (
    bucket_id = 'comic-pages'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "comic pages are deletable by their owner folder"
  on storage.objects;
create policy "comic pages are deletable by their owner folder"
  on storage.objects for delete using (
    bucket_id = 'comic-pages'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

do $$
begin
  alter publication supabase_realtime add table public.comic_projects;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.comic_pages;
exception when duplicate_object then null; end $$;

-- ── Local ComfyUI connector queue ───────────────────────────────────────────
-- The browser (also when deployed on Vercel) cannot reach a ComfyUI on the
-- user's own machine, so rendering is queued here instead: the web app
-- inserts a job carrying the final API graph (prompt already injected), a
-- connector process on the ComfyUI machine claims it, runs it locally and
-- uploads the result image to the comfy-renders bucket. The connector also
-- syncs the raw saved workflows into comfy_workflows so the web app can list
-- and convert them without ever talking to the local ComfyUI directly.
--
-- Posture: personal/self-hosted deployment. The connector holds no user
-- session, so these tables and the bucket allow the anon role full access —
-- tighten with a per-user token before any multi-user deployment. Job rows
-- carry no owner PII beyond the anonymous cloud uid that submitted them.

create table if not exists public.comfy_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid, -- anonymous cloud uid of the submitter, when signed in
  workflow_name text not null check (char_length(workflow_name) between 1 and 200),
  prompt_text text not null default '',
  graph jsonb not null, -- ComfyUI API-format graph, prompt already injected
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  progress int not null default 0 check (progress between 0 and 100),
  error text,
  result_path text, -- comfy-renders bucket object, e.g. {job-id}.png
  result_filename text, -- original filename inside ComfyUI output, for provenance
  prompt_id text, -- ComfyUI prompt id once submitted
  connector_id text,
  cancel_requested boolean not null default false,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.comfy_jobs replica identity full;
create index if not exists comfy_jobs_status_created
  on public.comfy_jobs (status, created_at);
alter table public.comfy_jobs enable row level security;

drop policy if exists "connector jobs readable" on public.comfy_jobs;
create policy "connector jobs readable"
  on public.comfy_jobs for select using (true);
drop policy if exists "connector jobs insertable" on public.comfy_jobs;
create policy "connector jobs insertable"
  on public.comfy_jobs for insert with check (true);
drop policy if exists "connector jobs updatable" on public.comfy_jobs;
create policy "connector jobs updatable"
  on public.comfy_jobs for update using (true) with check (true);
drop policy if exists "connector jobs deletable" on public.comfy_jobs;
create policy "connector jobs deletable"
  on public.comfy_jobs for delete using (true);

create table if not exists public.comfy_workflows (
  path text primary key, -- ComfyUI userdata path, e.g. image_anima_base_v1.json
  raw jsonb not null, -- saved workflow JSON as-is (UI or API format)
  updated_at timestamptz not null default now()
);
alter table public.comfy_workflows replica identity full;
alter table public.comfy_workflows enable row level security;

drop policy if exists "connector workflows readable" on public.comfy_workflows;
create policy "connector workflows readable"
  on public.comfy_workflows for select using (true);
drop policy if exists "connector workflows writable" on public.comfy_workflows;
create policy "connector workflows writable"
  on public.comfy_workflows for insert with check (true);
drop policy if exists "connector workflows updatable" on public.comfy_workflows;
create policy "connector workflows updatable"
  on public.comfy_workflows for update using (true) with check (true);
drop policy if exists "connector workflows deletable" on public.comfy_workflows;
create policy "connector workflows deletable"
  on public.comfy_workflows for delete using (true);

create table if not exists public.comfy_connectors (
  id text primary key, -- connector instance id (hostname by default)
  status jsonb not null default '{}'::jsonb,
  last_seen_at timestamptz not null default now()
);
alter table public.comfy_connectors replica identity full;
alter table public.comfy_connectors enable row level security;

drop policy if exists "connectors readable" on public.comfy_connectors;
create policy "connectors readable"
  on public.comfy_connectors for select using (true);
drop policy if exists "connectors writable" on public.comfy_connectors;
create policy "connectors writable"
  on public.comfy_connectors for insert with check (true);
drop policy if exists "connectors updatable" on public.comfy_connectors;
create policy "connectors updatable"
  on public.comfy_connectors for update using (true) with check (true);
drop policy if exists "connectors deletable" on public.comfy_connectors;
create policy "connectors deletable"
  on public.comfy_connectors for delete using (true);

grant select, insert, update, delete on public.comfy_jobs,
  public.comfy_workflows, public.comfy_connectors to anon, authenticated;

do $$
begin
  alter publication supabase_realtime add table public.comfy_jobs;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.comfy_workflows;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.comfy_connectors;
exception when duplicate_object then null; end $$;

-- Connector result images. Public reads (the web app embeds them directly);
-- writes are the connector's job uploads. Kept separate from comic-pages so
-- renders never clash with published-page objects or one-hour's buckets.
insert into storage.buckets (id, name, public)
values ('comfy-renders', 'comfy-renders', true)
on conflict (id) do nothing;

drop policy if exists "comfy renders are publicly readable" on storage.objects;
create policy "comfy renders are publicly readable"
  on storage.objects for select using (bucket_id = 'comfy-renders');

drop policy if exists "comfy renders are writable" on storage.objects;
create policy "comfy renders are writable"
  on storage.objects for insert with check (bucket_id = 'comfy-renders');

drop policy if exists "comfy renders are updatable" on storage.objects;
create policy "comfy renders are updatable"
  on storage.objects for update using (bucket_id = 'comfy-renders')
  with check (bucket_id = 'comfy-renders');

drop policy if exists "comfy renders are deletable" on storage.objects;
create policy "comfy renders are deletable"
  on storage.objects for delete using (bucket_id = 'comfy-renders');

-- ── Story books: audio storybooks uploaded for cloud & mobile playback ───────
-- Generated in the local Story Studio (card 03) and uploaded on demand. Public
-- reads let a deployed site or a phone browse storybooks without a local
-- ComfyUI / localhost audio server; writes stay owner-scoped. No expires_at,
-- so one-hour's 1-hour purge never touches uploaded storybooks.

create table if not exists public.story_books (
  id text primary key, -- reuses the local StoryProjectRecord.id (page URL)
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  url text not null default '',
  site_name text not null default '',
  narration text not null default '',
  cover_path text, -- story-books bucket: {owner}/{book}/cover.jpg
  cover_desktop_path text, -- story-books bucket: {owner}/{book}/cover-desktop.jpg
  versions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.story_books replica identity full;
create index if not exists story_books_recent on public.story_books (created_at desc);
alter table public.story_books enable row level security;

drop policy if exists "story books are publicly readable" on public.story_books;
create policy "story books are publicly readable"
  on public.story_books for select using (true);
drop policy if exists "owners may create their story books" on public.story_books;
create policy "owners may create their story books"
  on public.story_books for insert with check (auth.uid() = owner_id);
drop policy if exists "owners may update their story books" on public.story_books;
create policy "owners may update their story books"
  on public.story_books for update using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
drop policy if exists "owners may delete their story books" on public.story_books;
create policy "owners may delete their story books"
  on public.story_books for delete using (auth.uid() = owner_id);

grant select on public.story_books to anon;
grant select, insert, update, delete on public.story_books to authenticated;

insert into storage.buckets (id, name, public)
values ('story-books', 'story-books', true)
on conflict (id) do nothing;

drop policy if exists "story book files are publicly readable" on storage.objects;
create policy "story book files are publicly readable"
  on storage.objects for select using (bucket_id = 'story-books');
drop policy if exists "story book files are writable by owner folder" on storage.objects;
create policy "story book files are writable by owner folder"
  on storage.objects for insert with check (
    bucket_id = 'story-books' and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists "story book files are updatable by owner folder" on storage.objects;
create policy "story book files are updatable by owner folder"
  on storage.objects for update using (
    bucket_id = 'story-books' and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'story-books' and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists "story book files are deletable by owner folder" on storage.objects;
create policy "story book files are deletable by owner folder"
  on storage.objects for delete using (
    bucket_id = 'story-books' and (storage.foldername(name))[1] = auth.uid()::text
  );

do $$
begin
  alter publication supabase_realtime add table public.story_books;
exception when duplicate_object then null; end $$;

-- ── Voice Studio timbres: approved voices synced to the cloud ────────────────
-- Created when a voice passes audition («通过») in the Voice Studio. Public
-- reads let a future voice gallery / deployed site play timbres without a
-- local ComfyUI; writes stay owner-scoped. No expires_at, so one-hour's
-- 1-hour purge never touches approved voices.

create table if not exists public.cloud_voices (
  id text primary key, -- reuses the local StudioVoice.id
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  language text not null default 'mandarin'
    check (language in ('mandarin', 'en-us', 'en-gb', 'cantonese', 'ja', 'ko')),
  mode text not null check (mode in ('design', 'clone', 'preset')),
  engine_label text not null default '',
  workflow_name text not null default '',
  description text not null default '',
  text text not null default '',
  speaker text,
  speaker_label text,
  reference_name text,
  reference_text text,
  audio_path text not null, -- studio-voices bucket: {owner}/{id}.{ext}
  audio_filename text not null,
  reference_path text, -- optional clone reference clip in the same bucket
  reference_filename text,
  seed bigint,
  duration_ms bigint,
  created_at timestamptz not null default now()
);
alter table public.cloud_voices replica identity full;
create index if not exists cloud_voices_recent on public.cloud_voices (created_at desc);
create index if not exists cloud_voices_owner_recent
  on public.cloud_voices (owner_id, created_at desc);
create index if not exists cloud_voices_language on public.cloud_voices (language);
alter table public.cloud_voices enable row level security;

drop policy if exists "cloud voices are publicly readable" on public.cloud_voices;
create policy "cloud voices are publicly readable"
  on public.cloud_voices for select using (true);
drop policy if exists "owners may create their cloud voices" on public.cloud_voices;
create policy "owners may create their cloud voices"
  on public.cloud_voices for insert with check (auth.uid() = owner_id);
drop policy if exists "owners may update their cloud voices" on public.cloud_voices;
create policy "owners may update their cloud voices"
  on public.cloud_voices for update using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
drop policy if exists "owners may delete their cloud voices" on public.cloud_voices;
create policy "owners may delete their cloud voices"
  on public.cloud_voices for delete using (auth.uid() = owner_id);

grant select on public.cloud_voices to anon;
grant select, insert, update, delete on public.cloud_voices to authenticated;

insert into storage.buckets (id, name, public)
values ('studio-voices', 'studio-voices', true)
on conflict (id) do nothing;

drop policy if exists "studio voice files are publicly readable" on storage.objects;
create policy "studio voice files are publicly readable"
  on storage.objects for select using (bucket_id = 'studio-voices');
drop policy if exists "studio voice files are writable by owner folder" on storage.objects;
create policy "studio voice files are writable by owner folder"
  on storage.objects for insert with check (
    bucket_id = 'studio-voices' and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists "studio voice files are updatable by owner folder" on storage.objects;
create policy "studio voice files are updatable by owner folder"
  on storage.objects for update using (
    bucket_id = 'studio-voices' and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'studio-voices' and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists "studio voice files are deletable by owner folder" on storage.objects;
create policy "studio voice files are deletable by owner folder"
  on storage.objects for delete using (
    bucket_id = 'studio-voices' and (storage.foldername(name))[1] = auth.uid()::text
  );

do $$
begin
  alter publication supabase_realtime add table public.cloud_voices;
exception when duplicate_object then null; end $$;
