-- Push delivery and hourly housekeeping.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- Sends each new notification to the send-push Edge Function once the two
-- settings exist (see docs/SETUP.md). Without them the app still works in-app.
create function private.push_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  select value into v_url from private.settings where key = 'push_url';
  select value into v_secret from private.settings where key = 'push_secret';
  if v_url is not null and v_secret is not null
     and exists (select 1 from public.push_tokens where user_id = new.user_id) then
    perform net.http_post(url := v_url, body := jsonb_build_object('notification_id', new.id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret));
  end if;
  return new;
exception when others then
  return new;  -- a push problem must never block a family action
end $$;
create trigger on_notification_created after insert on public.notifications
  for each row execute function private.push_notification();

select cron.schedule('kinfolk-maintenance', '17 * * * *', 'select private.run_maintenance()');
