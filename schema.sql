create table profiles (user_id uuid primary key default auth.uid() references auth.users on delete cascade, data jsonb not null);
create table entries (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, date date not null, name text not null, grams numeric not null, kcal numeric, p numeric, c numeric, f numeric);
create table weights (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, date date not null, kg numeric not null, unique (user_id, date));
create table foods (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, name text not null, kcal numeric, p numeric, c numeric, f numeric);

-- Each person can only see and change their own rows
do $$ declare t text; begin
  foreach t in array array['profiles','entries','weights','foods'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own on %I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
  end loop;
end $$;
