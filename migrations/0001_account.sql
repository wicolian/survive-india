-- Accounts, progress and developer keys. The crate is crates/account; its README says what each table is for.
-- Times are milliseconds since 1970. A day is a day in India, counted from 1970. Money is micros: millionths of a rupee.

CREATE TABLE players (
  id TEXT PRIMARY KEY,           -- 16 random bytes, base64url. It is the user handle of the passkeys too.
  name TEXT,
  made_at INTEGER NOT NULL,
  saved_at INTEGER,              -- NULL: a guest, with no passkey yet
  seen_at INTEGER NOT NULL
) STRICT;
CREATE INDEX players_guests ON players (seen_at) WHERE saved_at IS NULL;

CREATE TABLE passkeys (
  id TEXT PRIMARY KEY,           -- the credential id, base64url
  player TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  public_key TEXT NOT NULL,      -- COSE, base64url
  uses INTEGER NOT NULL,         -- the signature counter of the authenticator
  can_sync INTEGER NOT NULL,
  synced INTEGER NOT NULL,
  transports TEXT NOT NULL,      -- a JSON list
  made_at INTEGER NOT NULL,
  used_at INTEGER NOT NULL
) STRICT;
CREATE INDEX passkeys_player ON passkeys (player);

CREATE TABLE sessions (
  hash TEXT PRIMARY KEY,         -- SHA-256 of the cookie
  player TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  made_at INTEGER NOT NULL,
  seen_at INTEGER NOT NULL,
  proved_at INTEGER              -- when a passkey was used last in this session
) STRICT;
CREATE INDEX sessions_player ON sessions (player);
CREATE INDEX sessions_seen ON sessions (seen_at);

CREATE TABLE challenges (
  hash TEXT PRIMARY KEY,         -- SHA-256 of the challenge
  asker TEXT NOT NULL,           -- SHA-256 of the cookie of the browser that asked
  kind TEXT NOT NULL CHECK (kind IN ('create', 'get')),
  player TEXT REFERENCES players (id) ON DELETE CASCADE,
  ends_at INTEGER NOT NULL
) STRICT;
CREATE INDEX challenges_ends ON challenges (ends_at);
CREATE INDEX challenges_player ON challenges (player);

CREATE TABLE plays (
  player TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  id TEXT NOT NULL,              -- made by the app, so that a retry counts once
  at INTEGER NOT NULL,
  day INTEGER NOT NULL,
  city TEXT NOT NULL,
  scene TEXT NOT NULL,
  won INTEGER NOT NULL,
  paid INTEGER,
  fair INTEGER,
  outsider INTEGER,
  local INTEGER,
  PRIMARY KEY (player, id)
) STRICT, WITHOUT ROWID;

CREATE TABLE slips (
  player TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  meant TEXT NOT NULL,
  heard TEXT NOT NULL,
  kind TEXT,
  meant_roman TEXT,
  heard_roman TEXT,
  meant_meaning TEXT,
  heard_meaning TEXT,
  times INTEGER NOT NULL,
  right_since INTEGER NOT NULL,  -- times said right after the last slip
  last_at INTEGER NOT NULL,
  PRIMARY KEY (player, lang, meant, heard)
) STRICT, WITHOUT ROWID;

CREATE TABLE api_keys (
  id TEXT PRIMARY KEY,
  player TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  hash TEXT NOT NULL UNIQUE,     -- SHA-256 of the key
  name TEXT NOT NULL,
  hint TEXT NOT NULL,            -- the first characters, to tell keys apart
  cap INTEGER NOT NULL,          -- micros for one day
  made_at INTEGER NOT NULL,
  used_at INTEGER,
  revoked_at INTEGER
) STRICT;
CREATE INDEX api_keys_player ON api_keys (player);

CREATE TABLE key_days (
  api_key TEXT NOT NULL REFERENCES api_keys (id) ON DELETE CASCADE,
  day INTEGER NOT NULL,
  player TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0,
  audio_ms INTEGER NOT NULL DEFAULT 0,
  spent INTEGER NOT NULL DEFAULT 0,
  held INTEGER NOT NULL DEFAULT 0, -- taken before a call that is still running
  PRIMARY KEY (api_key, day)
) STRICT, WITHOUT ROWID;
CREATE INDEX key_days_day ON key_days (day, player);

-- What deleted accounts spent on a day, with no name and no id, so that a delete does not give the money back.
CREATE TABLE key_totals (
  day INTEGER PRIMARY KEY,
  micros INTEGER NOT NULL
) STRICT;

CREATE TABLE limits (
  name TEXT PRIMARY KEY,         -- what is counted, for whom (a keyed hash of the address), and in which window
  hits INTEGER NOT NULL,
  ends_at INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX limits_ends ON limits (ends_at);
