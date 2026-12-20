CREATE TABLE IF NOT EXISTS telegram_slots (
  slot TEXT PRIMARY KEY NOT NULL CHECK(slot IN ('owner','father')),
  invite_hash TEXT UNIQUE,
  expires_at INTEGER NOT NULL,
  chat_id TEXT UNIQUE,
  CHECK ((chat_id IS NULL) <> (invite_hash IS NULL))
);

CREATE TABLE IF NOT EXISTS crm_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created INTEGER NOT NULL DEFAULT (unixepoch()),
  owner_message INTEGER,
  father_message INTEGER,
  stage TEXT NOT NULL DEFAULT 'new' CHECK(stage IN ('new','active','later','booked','done','lost')),
  paid INTEGER NOT NULL DEFAULT 0 CHECK(paid IN (0,1)),
  revision INTEGER NOT NULL DEFAULT 0,
  changed_by TEXT CHECK(changed_by IN ('owner','father'))
);
CREATE TABLE IF NOT EXISTS crm_counts (
  day TEXT NOT NULL,
  event TEXT NOT NULL CHECK(event IN ('visit','start','finish','pdf','contact')),
  hits INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(day,event)
);

CREATE TABLE IF NOT EXISTS crm_packages (
  request_id INTEGER PRIMARY KEY REFERENCES crm_requests(id),
  event_key TEXT NOT NULL UNIQUE,
  package_code TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  retry_at INTEGER NOT NULL
);
