-- Additive migration for the managed account option only.
CREATE TABLE IF NOT EXISTS cafe_identities(
 id TEXT PRIMARY KEY,
 username TEXT NOT NULL UNIQUE,
 email TEXT NOT NULL UNIQUE,
 uid TEXT UNIQUE,
 reserved INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cafe_logins(
 digest TEXT PRIMARY KEY,
 account TEXT NOT NULL REFERENCES cafe_identities(id) ON DELETE CASCADE,
 issued INTEGER NOT NULL,
 expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cafe_login_expiry ON cafe_logins(expires);
