-- Eight more languages. The database still writes English or Hindi; the app translates
-- those fixed sentences on screen (src/locales).
alter table public.users drop constraint users_preferred_language_check;
alter table public.users add constraint users_preferred_language_check
  check (preferred_language in ('en', 'hi', 'bn', 'mr', 'te', 'ta', 'gu', 'kn', 'ml', 'pa'));
