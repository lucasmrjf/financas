-- ============================================================
--  Finanças — schema completo (PostgreSQL puro, p/ EasyPanel)
--  Rode UMA vez no seu Postgres:
--    psql "$DATABASE_URL" -f db/schema.sql
--  (ou cole no console SQL do EasyPanel). Idempotente.
-- ============================================================

create extension if not exists pgcrypto;  -- habilita gen_random_uuid()

-- ---------- Usuários (auth própria) ----------
create table if not exists users (
  id             uuid primary key default gen_random_uuid(),
  email          text unique not null,
  password_hash  text not null,
  created_at     timestamptz not null default now()
);

-- ---------- Família ----------
create table if not exists families (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Minha família',
  created_at  timestamptz not null default now()
);

create table if not exists family_members (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references families(id) on delete cascade,
  user_id     uuid not null references users(id) on delete cascade,
  role        text not null default 'member',
  created_at  timestamptz not null default now(),
  unique (family_id, user_id)
);

-- ---------- Contas / Categorias / Transações ----------
create table if not exists accounts (
  id              uuid primary key default gen_random_uuid(),
  family_id       uuid not null references families(id) on delete cascade,
  name            text not null,
  type            text not null default 'checking',
  initial_balance numeric not null default 0,
  closing_day     int,
  due_day         int,
  credit_limit    numeric,
  created_at      timestamptz not null default now()
);

create table if not exists categories (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references families(id) on delete cascade,
  name        text not null,
  kind        text not null default 'expense',  -- 'expense' | 'income'
  created_at  timestamptz not null default now()
);

create table if not exists transactions (
  id                  uuid primary key default gen_random_uuid(),
  family_id           uuid not null references families(id) on delete cascade,
  account_id          uuid not null references accounts(id) on delete cascade,
  category_id         uuid references categories(id) on delete set null,
  kind                text not null default 'expense',  -- 'expense' | 'income'
  amount              numeric not null,
  date                date not null,
  description         text,
  installment_group   uuid,
  installment_number  int,
  installment_total   int,
  created_at          timestamptz not null default now()
);

-- ---------- Telegram + Agente ----------
create table if not exists telegram_links (
  telegram_user_id  bigint primary key,
  family_id         uuid not null references families(id) on delete cascade,
  created_at        timestamptz not null default now()
);

create table if not exists telegram_link_codes (
  code        text primary key,
  family_id   uuid not null references families(id) on delete cascade,
  expires_at  timestamptz not null default (now() + interval '15 minutes'),
  created_at  timestamptz not null default now()
);

create table if not exists telegram_updates (
  update_id   bigint primary key,
  created_at  timestamptz not null default now()
);

create table if not exists agent_messages (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references families(id) on delete cascade,
  role        text not null,              -- 'user' | 'assistant'
  content     text not null,
  created_at  timestamptz not null default now()
);

-- ---------- Índices ----------
create index if not exists idx_members_user on family_members (user_id);
create index if not exists idx_tx_family_date on transactions (family_id, date);
create index if not exists idx_tx_account on transactions (account_id);
create index if not exists idx_agent_msgs_family on agent_messages (family_id, created_at);
