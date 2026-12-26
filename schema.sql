CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, owner TEXT, token TEXT UNIQUE, data TEXT);
CREATE INDEX IF NOT EXISTS customer_orders ON orders(owner,id);
