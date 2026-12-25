-- A photographed shopping list is often longer than a spoken one: allow 20 items instead of 12.
do $$ declare f regprocedure; v text; begin
  select oid::regprocedure into strict f from pg_proc where proname = 'create_quest' and pronamespace = 'public'::regnamespace;
  v := replace(pg_get_functiondef(f), 'cardinality(v_objectives) > 12', 'cardinality(v_objectives) > 20');
  if v !~ 'cardinality\(v_objectives\) > 20' then raise exception 'create_quest has changed; raise its limit by hand'; end if;
  execute v; -- "create or replace" keeps its owner and grants
end $$;
