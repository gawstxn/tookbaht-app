-- Newfeat 2.0.0 removes the wishlist. The admin views and the full-table
-- alert stop counting it, then the table goes (its policy, indexes and row-cap
-- trigger go with it).

drop function public.admin_user_detail(uuid);

create function public.admin_user_detail(p_user uuid)
returns table (accounts bigint, subscriptions bigint, ious bigint, savings_goals bigint, entries bigint,
               entries_day bigint, entries_week bigint, feedback bigint, feedback_day bigint, push_devices bigint,
               data_bytes bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select
      (select count(*) from public.accounts a where a.user_id = p.id),
      (select count(*) from public.subscriptions s where s.user_id = p.id),
      (select count(*) from public.ious i where i.user_id = p.id),
      (select count(*) from public.savings_goals g where g.user_id = p.id),
      (select count(*) from public.transactions t where t.user_id = p.id),
      (select count(*) from public.transactions t where t.user_id = p.id and t.created_at > now() - interval '1 day'),
      (select count(*) from public.transactions t where t.user_id = p.id and t.created_at > now() - interval '7 days'),
      (select count(*) from public.feedback f where f.user_id = p.id),
      (select count(*) from public.feedback f where f.user_id = p.id and f.created_at > now() - interval '1 day'),
      (select count(*) from public.push_subscriptions d where d.user_id = p.id),
      -- Row data only (indexes come on top: a transaction is about 330 bytes with them).
      (
        coalesce((select sum(pg_column_size(t.*)) from public.transactions t where t.user_id = p.id), 0)
        + coalesce((select sum(pg_column_size(a.*)) from public.accounts a where a.user_id = p.id), 0)
        + coalesce((select sum(pg_column_size(s.*)) from public.subscriptions s where s.user_id = p.id), 0)
        + coalesce((select sum(pg_column_size(i.*)) from public.ious i where i.user_id = p.id), 0)
        + coalesce((select sum(pg_column_size(g.*)) from public.savings_goals g where g.user_id = p.id), 0)
        + coalesce((select sum(pg_column_size(f.*)) from public.feedback f where f.user_id = p.id), 0)
        + pg_column_size(p.*)
      )::bigint
    from public.profiles p
    where p.id = p_user;
end;
$$;
revoke execute on function public.admin_user_detail(uuid) from public, anon, authenticated;
grant execute on function public.admin_user_detail(uuid) to authenticated;

create or replace function public.collect_alerts(p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day text := to_char(p_now at time zone 'Asia/Bangkok', 'YYYY-MM-DD');
begin
  -- More entries in a day than a person types: a script writing in a loop.
  insert into public.admin_alerts (key, kind, data)
  select 'writes:' || t.user_id || ':' || v_day, 'writes', jsonb_build_object('name', p.name, 'count', count(*))
    from public.transactions t
    join public.profiles p on p.id = t.user_id
   where t.created_at > p_now - interval '1 day'
   group by t.user_id, p.name
  having count(*) > 2000
  on conflict (key) do nothing;

  -- An account that filled a table to its cap (the enforce_row_cap triggers).
  insert into public.admin_alerts (key, kind, data)
  select 'cap:' || c.user_id || ':' || c.tbl, 'cap', jsonb_build_object('name', p.name, 'table', c.tbl, 'count', c.n)
    from (
      select user_id, 'transactions' as tbl, count(*) as n from public.transactions group by user_id having count(*) >= 30000
      union all
      select user_id, 'accounts', count(*) from public.accounts group by user_id having count(*) >= 100
      union all
      select user_id, 'subscriptions', count(*) from public.subscriptions group by user_id having count(*) >= 300
      union all
      select user_id, 'ious', count(*) from public.ious group by user_id having count(*) >= 5000
      union all
      select user_id, 'savings_goals', count(*) from public.savings_goals group by user_id having count(*) >= 100
      union all
      select user_id, 'feedback', count(*) from public.feedback group by user_id having count(*) >= 100
    ) c
    join public.profiles p on p.id = c.user_id
  on conflict (key) do nothing;

  -- An account that used up its 20 problem reports for the day.
  insert into public.admin_alerts (key, kind, data)
  select 'fbspam:' || f.user_id || ':' || v_day, 'fbspam', jsonb_build_object('name', p.name, 'count', count(*))
    from public.feedback f
    join public.profiles p on p.id = f.user_id
   where f.created_at > p_now - interval '1 day'
   group by f.user_id, p.name
  having count(*) >= 20
  on conflict (key) do nothing;

  -- More than 20 new accounts within one hour: sign-ups by a bot.
  insert into public.admin_alerts (key, kind, data)
  select 'signups:' || to_char(h.hour at time zone 'Asia/Bangkok', 'YYYY-MM-DD"T"HH24'), 'signups',
         jsonb_build_object('count', h.n, 'hour', to_char(h.hour at time zone 'Asia/Bangkok', 'HH24:00'))
    from (
      select date_trunc('hour', p.created_at) as hour, count(*) as n
        from public.profiles p
       where p.created_at > p_now - interval '1 day'
       group by 1
      having count(*) > 20
    ) h
  on conflict (key) do nothing;

  -- The morning summary, once a day from 08:00 Bangkok.
  if extract(hour from p_now at time zone 'Asia/Bangkok') >= 8 then
    insert into public.admin_alerts (key, kind, data)
    select 'summary:' || v_day, 'summary', jsonb_build_object(
        'users', count(*),
        'newDay', count(*) filter (where p.created_at > p_now - interval '1 day'),
        'activeDay', count(*) filter (where p.last_active_at > p_now - interval '1 day'),
        'suspended', count(*) filter (where p.suspended_at is not null),
        'feedbackOpen', (select count(*) from public.feedback f where f.resolved_at is null),
        'entriesDay', (select count(*) from public.transactions t where t.created_at > p_now - interval '1 day'),
        'dbBytes', pg_database_size(current_database()))
      from public.profiles p
    on conflict (key) do nothing;
  end if;
end;
$$;

drop table public.wishes;
