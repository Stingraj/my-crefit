-- Talking with Mo: how much each person used per day. It holds counts only, never what was said.
-- The limits stop a loop or a stolen login from running up a bill. They are far above a long daily conversation.
create table private.voice_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  -- AI answers that were asked for, and letters that were spoken.
  answers integer not null default 0,
  letters integer not null default 0,
  -- What the AI answers used. Cached input costs a fraction of the rest.
  tokens_in bigint not null default 0,
  tokens_cached bigint not null default 0,
  tokens_out bigint not null default 0,
  primary key (user_id, day)
);

create function private.count_talk(more_answers integer, more_letters integer, most_answers integer, most_letters integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  used private.voice_usage;
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  insert into private.voice_usage as u (user_id, answers, letters) values ((select auth.uid()), more_answers, more_letters)
    on conflict (user_id, day) do update set answers = u.answers + excluded.answers, letters = u.letters + excluded.letters
    returning * into used;
  return used.answers <= most_answers and used.letters <= most_letters;
end;
$$;
revoke execute on function private.count_talk(integer, integer, integer, integer) from public, anon;
grant execute on function private.count_talk(integer, integer, integer, integer) to authenticated;

-- One spoken question to the AI: 150 a day.
create function public.talk_allowed() returns boolean
language sql security invoker set search_path = '' as $$ select private.count_talk(1, 0, 150, 2147483647); $$;
revoke execute on function public.talk_allowed() from public, anon;
grant execute on function public.talk_allowed() to authenticated;

-- One sentence for the voice: 60,000 letters a day, a little over an hour of speech. Nobody can count backwards.
create function public.speech_allowed(letters integer) returns boolean
language sql security invoker set search_path = '' as $$ select private.count_talk(0, least(greatest(letters, 1), 600), 2147483647, 60000); $$;
revoke execute on function public.speech_allowed(integer) from public, anon;
grant execute on function public.speech_allowed(integer) to authenticated;

-- Written by the coach function after an answer, with the server's own key. People can't call it.
create function public.add_talk_tokens(person uuid, fresh integer, cached integer, written integer) returns void
language sql security definer set search_path = '' as $$
  update private.voice_usage set tokens_in = tokens_in + greatest(fresh, 0), tokens_cached = tokens_cached + greatest(cached, 0), tokens_out = tokens_out + greatest(written, 0)
  where user_id = person and day = current_date;
$$;
revoke execute on function public.add_talk_tokens(uuid, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.add_talk_tokens(uuid, integer, integer, integer) to service_role;

-- For the owner of the app, in the SQL editor: select * from private.talk_costs;
create view private.talk_costs as
  select day, count(*) as people, sum(answers) as answers, sum(letters) as letters, round(sum(letters) / 15.0 / 60) as about_minutes_of_speech,
    sum(tokens_in) as tokens_in, sum(tokens_cached) as tokens_cached, sum(tokens_out) as tokens_out
  from private.voice_usage group by day order by day desc;
revoke all on private.talk_costs from public, anon, authenticated;
