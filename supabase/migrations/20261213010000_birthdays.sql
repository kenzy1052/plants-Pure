-- Birthday greetings: month and day only, never the year.
alter table public.profiles
  add column if not exists birth_month smallint check (birth_month between 1 and 12),
  add column if not exists birth_day smallint check (birth_day between 1 and 31),
  add column if not exists contact_email text;
grant update (birth_month, birth_day) on public.profiles to authenticated;
