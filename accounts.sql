CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS customer_sessions (
  digest TEXT PRIMARY KEY,
  customer TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS customer_expiry ON customer_sessions(expires);
CREATE TABLE IF NOT EXISTS mobile_customers (
  subject TEXT PRIMARY KEY,
  customer TEXT NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE
);
