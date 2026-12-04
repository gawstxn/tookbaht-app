-- Newfeat 2.0.0 removes the logging streak. The evening reminder no longer
-- reports where a streak stands, and "spent nothing today" (settings.noSpend)
-- is gone, so only an entry made today stops the reminder.

drop function public.pending_log_reminders();

create function public.pending_log_reminders()
returns table (user_id uuid, date date)
language sql
stable
security definer
set search_path = ''
as $$
  select x.id, x.today
  from (
    select p.id, public.user_today(p.timezone) as today, p.timezone
    from public.profiles p
    where p.settings ->> 'dailyReminder' = 'true'
      and p.deletion_requested_at is null
  ) x
  where
    -- Entries the user made today (charges logged automatically don't count).
    not exists (
      select 1 from public.transactions t
      where t.user_id = x.id and t.subscription_id is null
        and (t.created_at at time zone x.timezone)::date = x.today
    )
    and not exists (select 1 from public.log_reminders_sent s where s.user_id = x.id and s.date = x.today)
$$;
revoke execute on function public.pending_log_reminders() from public, anon, authenticated;
grant execute on function public.pending_log_reminders() to service_role;

-- Settings that belonged to removed features (streak, foreign-currency trips).
update public.profiles
   set settings = settings - 'streak' - 'noSpend' - 'streakMilestone' - 'perfectWeek' - 'tripCurrencies'
 where settings ?| array['streak', 'noSpend', 'streakMilestone', 'perfectWeek', 'tripCurrencies'];
