create table if not exists snapshots (
  kind text not null,           -- bootstrap | insider | moneyflow
  as_of timestamptz not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (kind, as_of)
);
