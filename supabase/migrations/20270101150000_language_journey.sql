-- "Sprachreise" (app/languages/page.tsx, lib/languages.ts): the finished lessons of each language and when each word comes back,
-- so that someone can go on learning on any device. One small JSON per person, written by the app and readable only by its owner,
-- like book_states. The words and sentences are part of the app (content/languages/*.json); nothing anyone types is stored.
-- Purely additive: a new table and a new function, nothing existing is changed.

create table public.language_states (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 60000),
  updated_at timestamptz not null default now(),
  -- what language_done() has counted on this day; the app has no right to write these three
  day date,
  day_count int not null default 0,
  day_xp int not null default 0
);
alter table public.language_states enable row level security;
create policy "own language state can be read" on public.language_states for select to authenticated using (user_id = (select auth.uid()));
create policy "own language state can be created" on public.language_states for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own language state can be changed" on public.language_states for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.language_states from anon, authenticated;
grant select, insert (user_id, data, updated_at), update (user_id, data, updated_at) on public.language_states to authenticated;

-- A finished lesson or round of repetition counts for the daily goal, the streak and XP. The words are on the device, so the server
-- cannot check the answers; instead it limits what one day can bring: 60 XP, and after 30 lessons and rounds nothing counts any more.
create function public.language_done(p_kind text, p_local_date date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_date date := private.local_date(p_local_date);
  v_state public.language_states%rowtype;
  v_xp int;
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_kind is null or p_kind not in ('lesson', 'review') then raise exception 'invalid kind'; end if;

  insert into public.language_states (user_id) values (v_user) on conflict (user_id) do nothing;
  select * into v_state from public.language_states l where l.user_id = v_user for update;
  if v_state.day is null or v_state.day < v_date then -- stepping back a day does not start a new count
    v_state.day := v_date; v_state.day_count := 0; v_state.day_xp := 0;
  end if;
  if v_state.day_count >= 30 then return jsonb_build_object('xp_earned', 0, 'stats', private.stats(v_user, v_date)); end if;

  v_xp := least(case p_kind when 'lesson' then 10 else 5 end, 60 - v_state.day_xp);
  update public.language_states l set day = v_state.day, day_count = v_state.day_count + 1, day_xp = v_state.day_xp + v_xp where l.user_id = v_user;
  perform private.record_activity(v_user, v_date, v_xp, case p_kind when 'lesson' then 5 else 3 end);
  return jsonb_build_object('xp_earned', v_xp, 'stats', private.stats(v_user, v_date));
end $$;
revoke all on function public.language_done(text, date) from public, anon;
grant execute on function public.language_done(text, date) to authenticated;
