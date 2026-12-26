CREATE TABLE IF NOT EXISTS cafe_menu (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL,
  items TEXT
);
INSERT OR IGNORE INTO cafe_menu(id,revision,items) VALUES(1,0,NULL);
