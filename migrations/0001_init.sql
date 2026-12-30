CREATE TABLE IF NOT EXISTS operations (
  id TEXT PRIMARY KEY,
  owner_email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  edited_at TEXT,
  flow TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  headline TEXT NOT NULL,
  subline TEXT NOT NULL,
  profit_usd REAL NOT NULL,
  profit_cop REAL,
  profit_percent REAL NOT NULL,
  verdict TEXT NOT NULL,
  cop_amount REAL,
  ves_amount REAL,
  usdt_amount REAL,
  usd_cash_amount REAL,
  street_rate REAL,
  delivery_rate REAL,
  ref_rate REAL,
  ref_label TEXT,
  binance_rate REAL,
  previous_snapshot_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_operations_owner_created
  ON operations (owner_email, created_at DESC);

CREATE TABLE IF NOT EXISTS user_settings (
  owner_email TEXT PRIMARY KEY,
  street_cop_per_ves REAL NOT NULL DEFAULT 2.9,
  p2p_fee_json TEXT NOT NULL,
  bank_fee_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
