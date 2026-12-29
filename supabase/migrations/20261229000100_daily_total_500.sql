-- Back to 500 AI requests a day for the whole app, so a day of judging does not run out. Calls keep their own count.
alter table public.game_config alter column ai_calls_per_day_total set default 500;
update public.game_config set ai_calls_per_day_total = 500;
