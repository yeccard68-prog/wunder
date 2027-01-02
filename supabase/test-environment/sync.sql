-- TEST ENVIRONMENT ONLY. Never run this on the live database (the first block refuses to).
--
-- The test database keeps itself up to date with the branch `test`: every five minutes it asks GitHub for the newest commit.
-- When there is one, it runs new migrations, loads the contents again and imports new generated cards, then checks the rules for
-- access and points. So nobody needs access to a database to try something out: what is merged into `test` arrives here.
-- Everything sits in the schema `sync`, out of reach for the app; only sync_status() can be read from outside (npm run test-db).

do $$ begin
  -- the live database got its migrations by hand, with other version numbers than the files have
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261011173124') then
    raise exception 'This is the live database. The sync belongs into the test environment only.';
  end if;
end $$;

create extension if not exists http with schema extensions;
create extension if not exists pg_cron;

create schema if not exists sync;
revoke all on schema sync from public, anon, authenticated;

create table if not exists sync.state (
  only_row boolean primary key default true check (only_row),
  commit text,                          -- the commit this database is up to date with
  files jsonb not null default '{}',    -- path → checksum of the files loaded last
  checked_at timestamptz,
  changed_at timestamptz
);
insert into sync.state default values on conflict do nothing;

create table if not exists sync.log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  commit text,
  what text not null,
  ok boolean not null,
  message text
);

create or replace function sync.fetch(p_url text, p_accept text default '*/*') returns text
language plpgsql set search_path = extensions as $$
declare
  r extensions.http_response;
begin
  perform http_set_curlopt('CURLOPT_TIMEOUT_MS', '60000');
  r := http(('GET', p_url, array[http_header('Accept', p_accept), http_header('User-Agent', 'test-db-sync/1.0')], null, null)::http_request);
  if r.status <> 200 then raise exception 'HTTP % for %', r.status, p_url; end if;
  return r.content;
end $$;

-- the same failure again and again fills the list only once
create or replace function sync.note(p_commit text, p_what text, p_ok boolean, p_message text default null) returns void
language sql set search_path = '' as $$
  insert into sync.log (commit, what, ok, message)
  select p_commit, p_what, p_ok, left(p_message, 600)
  where not exists (select 1 from (select * from sync.log order by id desc limit 1) l where (l.commit, l.what, l.ok, l.message) is not distinct from (p_commit, p_what, p_ok, left(p_message, 600)));
$$;

create or replace function sync.run() returns text
language plpgsql set search_path = public, extensions as $$
declare
  repo constant text := 'yeccard68-prog/wunder';
  st sync.state;
  head text;
  raw text;
  tree jsonb;  -- path → checksum of the files that concern this database
  path text;
  step text;
  report text;
  migrated int := 0;
  cards int := 0;
begin
  select * into st from sync.state for update skip locked;
  if not found then return 'a run is still going on'; end if;
  update sync.state set checked_at = now();

  step := 'GitHub';
  head := trim(sync.fetch('https://api.github.com/repos/' || repo || '/commits/test', 'application/vnd.github.sha'));
  if head !~ '^[0-9a-f]{40}$' then raise exception 'not a commit: %', left(head, 80); end if;
  if head = st.commit then return 'nothing new'; end if;
  select jsonb_object_agg(f->>'path', f->>'sha') into tree
  from jsonb_array_elements(sync.fetch('https://api.github.com/repos/' || repo || '/git/trees/' || head || '?recursive=1', 'application/vnd.github+json')::jsonb->'tree') f
  where f->>'path' ~ '^(supabase/migrations/[0-9]{14}_[a-z0-9_]+\.sql|supabase/seed/content\.sql|supabase/tests/security_and_scoring\.sql|content/gen/[a-z0-9-]+\.json)$';
  raw := 'https://raw.githubusercontent.com/' || repo || '/' || head || '/';

  -- each migration on its own: what has worked stays, the first failure stops the run and is tried again next time
  for path in select k from jsonb_object_keys(tree) k where k like 'supabase/migrations/%' order by k loop
    continue when exists (select 1 from supabase_migrations.schema_migrations m where m.version = substr(path, 21, 14));
    step := path;
    begin
      execute sync.fetch(raw || path);
      insert into supabase_migrations.schema_migrations (version, name) values (substr(path, 21, 14), regexp_replace(substr(path, 36), '\.sql$', ''));
      perform sync.note(head, 'Migration ' || substr(path, 21), true);
      migrated := migrated + 1;
    exception when others then
      perform sync.note(head, 'Migration ' || substr(path, 21), false, sqlerrm);
      return 'failed: ' || path || ' – ' || sqlerrm;
    end;
  end loop;

  begin
    step := 'Inhalte';
    if tree->>'supabase/seed/content.sql' is distinct from st.files->>'supabase/seed/content.sql' then
      execute regexp_replace(sync.fetch(raw || 'supabase/seed/content.sql'), '^(begin|commit);\s*$', '', 'gn');
      perform sync.note(head, 'Inhalte geladen', true, (select count(*) from public.questions where origin = 'editorial') || ' Fragen, ' || (select count(*) from public.videos) || ' Clips');
    end if;
    step := 'Erzeugte Karten';
    for path in select k from jsonb_object_keys(tree) k where k like 'content/gen/%' and tree->>k is distinct from st.files->>k order by k loop
      step := path;
      cards := cards + public.import_generated(raw || path);
    end loop;
    if cards > 0 then perform sync.note(head, 'Erzeugte Karten geladen', true, cards || ' neu'); end if;
  exception when others then
    perform sync.note(head, step, false, sqlerrm);
    return 'failed: ' || step || ' – ' || sqlerrm;
  end;

  -- the checks end in an error on purpose: that takes back everything they have done; its text is the report
  if migrated > 0 or tree->>'supabase/tests/security_and_scoring.sql' is distinct from st.files->>'supabase/tests/security_and_scoring.sql' then
    begin
      execute sync.fetch(raw || 'supabase/tests/security_and_scoring.sql');
    exception when others then
      report := sqlerrm;
    end;
    perform sync.note(head, 'Prüfung der Zugriffs- und Punkteregeln', report ~ '(^|\n)ok ' and report !~ '(^|\n)FAIL', coalesce(
      (select count(*) filter (where l like 'ok %') || ' bestanden, ' || count(*) filter (where l like 'FAIL%') || ' nicht bestanden' || coalesce(': ' || string_agg(l, ' | ') filter (where l like 'FAIL%'), '') from regexp_split_to_table(report, '\n') l), 'kein Ergebnis'));
  end if;

  step := 'Abschluss';
  update sync.state set commit = head, files = tree, changed_at = now();
  perform sync.note(head, 'Auf dem Stand von test', true);
  return 'up to date with ' || head;
exception when others then
  perform sync.note(head, step, false, sqlerrm);
  return 'failed: ' || step || ' – ' || sqlerrm;
end $$;

-- what anyone may know about it: the repository is public, and so is this
create or replace function public.sync_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'commit', s.commit, 'checked_at', s.checked_at, 'changed_at', s.changed_at,
    'questions', (select count(*) from public.questions where status = 'published'),
    'migrations', (select count(*) from supabase_migrations.schema_migrations where name <> 'http_for_setup'),
    'log', (select jsonb_agg(jsonb_build_object('at', l.at, 'commit', l.commit, 'what', l.what, 'ok', l.ok, 'message', l.message) order by l.id desc) from (select * from sync.log order by id desc limit 12) l))
  from sync.state s;
$$;
revoke execute on function public.sync_status() from public;
grant execute on function public.sync_status() to anon, authenticated;

select cron.schedule('sync with test', '*/5 * * * *', 'select sync.run()');
select cron.schedule('tidy up the cron log', '17 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
