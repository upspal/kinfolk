-- At most 200 AI requests a day for the whole app. Sentences on calls keep their own count (call_lines_per_day_total).
alter table public.game_config alter column ai_calls_per_day_total set default 200;
update public.game_config set ai_calls_per_day_total = 200;
